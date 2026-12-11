import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import {
  accessOperations,
  type setAccessOtelRecorder,
} from './access-observation'
import { getOpenTelemetryEnvironment } from './otel-config'

const logoutProgress = {
  logout_redirect_issued: {
    local_session: 'ended',
    provider_logout: 'redirect_issued',
  },
  logout_handoff_failed: { local_session: 'ended', provider_logout: 'unknown' },
  local_logout_failed: {
    local_session: 'unknown',
    provider_logout: 'not_attempted',
  },
  origin_denied: {
    local_session: 'not_attempted',
    provider_logout: 'not_attempted',
  },
} as const

function logoutOutcome(operation: string, reason: string) {
  return operation === 'logout'
    ? logoutProgress[reason as keyof typeof logoutProgress]
    : undefined
}

export function createAccessOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): NonNullable<Parameters<typeof setAccessOtelRecorder>[0]> {
  const environment = getOpenTelemetryEnvironment()
  const attempts = meter.createCounter('kravhantering.access.attempts', {
    description: 'Completed access decisions for each access operation.',
    unit: '{attempt}',
  })
  const outcomes = meter.createCounter('kravhantering.access.outcomes', {
    description: 'Completed access decisions by bounded reason.',
    unit: '{attempt}',
  })
  const blockers = meter.createCounter(
    'kravhantering.access.blocking_failures',
    {
      description: 'Technical failures that blocked an access decision.',
      unit: '{attempt}',
    },
  )
  const duration = meter.createHistogram('kravhantering.access.duration', {
    unit: 'ms',
    advice: {
      explicitBucketBoundaries: [
        1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000,
      ],
    },
  })
  meter
    .createObservableGauge('kravhantering.access.observation', { unit: 's' })
    .addCallback(result => result.observe(Date.now() / 1000, { environment }))
  const startedAt = Date.now() / 1000
  meter
    .createObservableGauge('kravhantering.access.started', { unit: 's' })
    .addCallback(result => result.observe(startedAt, { environment }))

  const reasons = {
    logout: [
      'local_logout_failed',
      'logout_redirect_issued',
      'logout_handoff_failed',
      'origin_denied',
    ],
    session: [
      'session_valid',
      'session_required',
      'session_unavailable',
      'session_invalid',
      'expired',
    ],
    rest: [
      'session_required',
      'session_unavailable',
      'origin_denied',
      'permission_granted',
      'permission_denied',
      'permission_unavailable',
    ],
    mcp_token: [
      'token_accepted',
      'token_rejected',
      'configuration_failed',
      'discovery_failed',
      'signing_keys_unavailable',
      'token_validation_failed',
    ],
  } as const
  const blockingStages = {
    logout: ['local_session'],
    session: ['session_validation'],
    rest: ['session_validation', 'permission'],
    mcp_token: [
      'configuration',
      'provider_discovery',
      'signing_keys',
      'token_validation',
    ],
  } as const
  for (const operation of accessOperations) {
    for (const outcome of ['success', 'rejected', 'technical_error']) {
      attempts.add(0, { environment, operation, outcome })
    }
    for (const reason of reasons[operation]) {
      outcomes.add(0, {
        environment,
        operation,
        reason,
        ...logoutOutcome(operation, reason),
      })
    }
    for (const stage of blockingStages[operation]) {
      blockers.add(0, { environment, operation, stage })
    }
  }

  return (event, intervals) => {
    const { operation, outcome, reason, stage } = event
    const population = { environment, operation }
    attempts.add(1, { ...population, outcome })
    const logout = logoutOutcome(operation, reason)
    outcomes.add(1, { ...population, reason, ...logout })
    duration.record(event.duration, { ...population, outcome })
    if (event.blocking) blockers.add(1, { ...population, stage })

    const failed = outcome === 'technical_error'
    const attributes = { ...population, outcome, stage, reason, ...logout }
    const endTime = new Date(event.endedAt)
    let logContext = ROOT_CONTEXT
    if (failed || Math.random() < 0.1) {
      const parent = tracer.startSpan(
        `access.${operation}`,
        {
          startTime: new Date(event.endedAt - event.duration),
          attributes,
        },
        ROOT_CONTEXT,
      )
      logContext = trace.setSpan(ROOT_CONTEXT, parent)
      for (const interval of intervals) {
        tracer
          .startSpan(
            `access.${interval.stage}`,
            {
              startTime: new Date(interval.startedAt),
              attributes: { ...population, stage: interval.stage },
            },
            logContext,
          )
          .end(new Date(interval.endedAt))
      }
      parent.setStatus({
        code: failed ? SpanStatusCode.ERROR : SpanStatusCode.OK,
      })
      parent.end(endTime)
    }
    logger.emit({
      body: 'access.observed',
      attributes,
      context: logContext,
      timestamp: endTime,
      severityNumber: failed ? SeverityNumber.ERROR : SeverityNumber.INFO,
    })
  }
}
