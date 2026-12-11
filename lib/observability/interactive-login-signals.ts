import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import {
  type LoginObservation,
  lastLoginObservationLoss,
  loginOutcomes,
} from './interactive-login'
import { getOpenTelemetryEnvironment } from './otel-config'

const stageFields = {
  loginMs: 'login_request',
  providerMs: 'provider_round_trip',
  callbackMs: 'callback_request',
  exchangeMs: 'code_exchange',
  sessionSaveMs: 'session_save',
  accessMs: 'access_check',
  durationMs: 'first_access_decision',
} as const

function validDuration(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value >= 0
}

interface InteractiveLoginSignals {
  markSweep(): void
  record: (observation: LoginObservation) => void
}

export function createInteractiveLoginSignals(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): InteractiveLoginSignals {
  const environment = getOpenTelemetryEnvironment()
  const dimensions = { environment, operation: 'interactive_login' }
  const attempts = meter.createCounter('kravhantering.login.attempts', {
    description: 'Terminal observations for interactive sign-ins.',
    unit: '{attempt}',
  })
  for (const outcome of loginOutcomes)
    attempts.add(0, { ...dimensions, outcome })

  const mfa = meter.createCounter('kravhantering.login.mfa.attempts', {
    description:
      'Coverage of authenticated MFA information after session save.',
    unit: '{attempt}',
  })
  for (const coverage of ['unknown', 'no_challenge']) {
    mfa.add(0, { ...dimensions, coverage })
  }

  const duration = meter.createHistogram('kravhantering.login.duration', {
    description: 'Elapsed time in interactive sign-in stages.',
    unit: 'ms',
    advice: {
      explicitBucketBoundaries: [
        0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 20000, 30000,
        45000, 60000, 120000, 300000,
      ],
    },
  })
  const startedAt = Date.now() / 1000
  meter
    .createObservableGauge('kravhantering.login.started', { unit: 's' })
    .addCallback(result => result.observe(startedAt, dimensions))

  const stageStarts = new Map<
    string,
    { at: number; stage: string; outcome: LoginObservation['outcome'] }
  >()
  meter
    .createObservableGauge('kravhantering.login.stage_started', { unit: 's' })
    .addCallback(result => {
      for (const { at, outcome, stage } of stageStarts.values())
        result.observe(at, { ...dimensions, outcome, stage })
    })

  let lastSweep = 0
  meter
    .createObservableGauge('kravhantering.login.observation', {
      description:
        'Last successful interactive login store sweep, in Unix seconds.',
      unit: 's',
    })
    .addCallback(result => {
      const recentlyLostObservations =
        Date.now() - lastLoginObservationLoss() < 180_000
      result.observe(recentlyLostObservations ? 0 : lastSweep, dimensions)
    })

  let sampledInWindow = 0
  let windowStartedAt = 0
  function record(observation: LoginObservation) {
    const { outcome } = observation
    const attributes = { ...dimensions, outcome }
    attempts.add(1, attributes)
    if (observation.mfa !== undefined) {
      mfa.add(1, { ...dimensions, coverage: observation.mfa })
    }
    const stages = Object.entries(stageFields).flatMap(([field, stage]) => {
      const durationMs = observation[field as keyof typeof stageFields]
      if (!validDuration(durationMs)) return []
      if (
        field === 'durationMs' &&
        outcome !== 'allowed' &&
        outcome !== 'denied'
      )
        return []
      duration.record(durationMs, { ...attributes, stage })
      const key = `${stage}:${outcome}`
      if (!stageStarts.has(key))
        stageStarts.set(key, { at: Date.now() / 1000, outcome, stage })
      return [{ stage, durationMs }]
    })

    const end = Date.now()
    if (end - windowStartedAt >= 60_000) {
      sampledInWindow = 0
      windowStartedAt = end
    }
    // Reserve trace capacity for slow and incomplete sign-ins.
    const priority =
      outcome !== 'allowed' || (observation.providerMs ?? 0) >= 20_000
    let logContext = ROOT_CONTEXT
    if (sampledInWindow < (priority ? 10 : 3)) {
      sampledInWindow += 1
      const elapsed =
        observation.durationMs ??
        (observation.loginMs ?? 0) +
          (observation.providerMs ?? 0) +
          (observation.callbackMs ?? 0)
      const span = tracer.startSpan(
        'interactive_login',
        {
          attributes,
          startTime: end - elapsed,
        },
        ROOT_CONTEXT,
      )
      for (const { stage, durationMs } of stages) {
        span.addEvent(stage, { duration_ms: durationMs })
      }
      if (outcome === 'technical_error')
        span.setStatus({ code: SpanStatusCode.ERROR })
      span.end(end)
      logContext = trace.setSpan(ROOT_CONTEXT, span)
    }

    logger.emit({
      body: 'auth.interactive_login.observed',
      context: logContext,
      severityNumber: SeverityNumber.INFO,
      attributes: { ...attributes, mfa: observation.mfa ?? 'unknown' },
    })
  }

  return {
    record,
    markSweep() {
      lastSweep = Date.now() / 1000
    },
  }
}
