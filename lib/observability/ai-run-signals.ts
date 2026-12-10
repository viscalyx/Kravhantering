import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import {
  AI_RUN_FAILURE_CATEGORIES,
  AI_RUN_TYPES,
  type AiRunUsage,
} from '@/lib/ai/run-contracts'
import type { AiRunTelemetryEvent } from '@/lib/ai/run-coordinator'
import type { setAiRunOtelRecorder } from './ai-runs'
import { getOpenTelemetryEnvironment } from './otel-config'

const adapters = new Set(['openrouter', 'controlled_test'])
const runTypes = new Set<string>(AI_RUN_TYPES)
const failureCategories = new Set<string>(AI_RUN_FAILURE_CATEGORIES)
const currencies = new Set(Intl.supportedValuesOf('currency'))
const allowedOutcomes = new Set(['cancelled', 'completed', 'failed'])
const alarms = {
  ai_alarm_authentication_failed: 'authentication_failed',
  ai_alarm_breaker_opened: 'breaker_opened',
} as const
const tokenFields = {
  inputTokens: 'input',
  outputTokens: 'output',
  analysisTokens: 'analysis',
  totalTokens: 'total',
} as const
const durationBoundaries = [
  1, 5, 10, 25, 50, 100, 250, 500, 1_000, 2_500, 5_000, 10_000, 30_000, 60_000,
  120_000, 300_000, 600_000, 1_200_000,
]

function approved<T extends string>(values: ReadonlySet<string>, value?: T) {
  return value && values.has(value) ? value : 'unknown'
}

function terminalLabels(
  event: Pick<AiRunTelemetryEvent, 'outcome' | 'failureCategory'>,
) {
  const outcome = approved(allowedOutcomes, event.outcome)
  const reason =
    outcome === 'failed'
      ? approved(failureCategories, event.failureCategory)
      : outcome
  const technical =
    outcome === 'failed' &&
    !['request_rejected', 'capability_mismatch', 'rate_limited'].includes(
      reason,
    )
  return { outcome, reason, technical }
}

function reportedTokens(metric?: AiRunUsage['totalTokens']) {
  return metric?.status === 'reported' &&
    Number.isSafeInteger(metric.value) &&
    metric.value >= 0
    ? metric.value
    : undefined
}

function reportedCost(metric?: AiRunUsage['cost']) {
  if (metric?.status !== 'reported') return
  const { amount, currency } = metric.value
  if (!currencies.has(currency) || !/^(?:0|[1-9]\d*)(?:\.\d+)?$/u.test(amount))
    return
  const value = Number(amount)
  if (Number.isFinite(value)) return { currency, value }
}

export function createAiRunOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): NonNullable<Parameters<typeof setAiRunOtelRecorder>[0]> {
  const environment = getOpenTelemetryEnvironment()
  const starts = meter.createCounter('kravhantering.ai.run.starts')
  const attempts = meter.createCounter('kravhantering.ai.attempts')
  const duration = meter.createHistogram('kravhantering.ai.duration', {
    unit: 'ms',
    advice: { explicitBucketBoundaries: durationBoundaries },
  })
  const coverage = meter.createCounter('kravhantering.ai.usage.coverage')
  const tokens = meter.createHistogram('kravhantering.ai.tokens', {
    advice: {
      explicitBucketBoundaries: [0, 16, 64, 256, 1024, 4096, 16384, 65536],
    },
  })
  const cost = meter.createHistogram('kravhantering.ai.cost', {
    advice: {
      explicitBucketBoundaries: [0, 0.0001, 0.001, 0.01, 0.1, 1, 10, 100],
    },
  })
  meter
    .createObservableGauge('kravhantering.ai.observation', { unit: 's' })
    .addCallback(result => result.observe(Date.now() / 1000, { environment }))
  const startedAt = Date.now() / 1000
  meter
    .createObservableGauge('kravhantering.ai.started', { unit: 's' })
    .addCallback(result => result.observe(startedAt, { environment }))

  return (event, eventId) => {
    const population = {
      environment,
      adapter_type: approved(adapters, event.adapterType),
      run_type: approved(runTypes, event.runType),
    }
    if (event.name === 'ai_run_started') {
      starts.add(1, population)
      return
    }
    if (Object.hasOwn(alarms, event.name)) {
      logger.emit({
        attributes: {
          ...population,
          alert: alarms[event.name as keyof typeof alarms],
          event_id: eventId,
        },
        body: event.name,
        severityNumber: SeverityNumber.ERROR,
      })
      return
    }
    if (
      event.name !== 'ai_run_terminal' &&
      event.name !== 'ai_provider_attempt_terminal'
    )
      return

    const { outcome, reason, technical } = terminalLabels(event)
    const operation =
      event.name === 'ai_run_terminal' ? 'run' : 'provider_attempt'
    const labels = { ...population, operation, outcome, reason, technical }
    const end = event.endedAt ?? Date.now()
    attempts.add(1, labels)
    if (event.durationMs !== undefined) {
      duration.record(event.durationMs, { ...population, operation })
    }
    let context = ROOT_CONTEXT
    if (operation === 'run') {
      const tokenEntries = Object.entries(tokenFields) as [
        keyof typeof tokenFields,
        string,
      ][]
      for (const [field, metric] of tokenEntries) {
        const value = reportedTokens(event.usage?.[field])
        coverage.add(1, {
          ...population,
          metric,
          coverage: value === undefined ? 'unknown' : 'reported',
        })
        if (value !== undefined) tokens.record(value, { ...population, metric })
      }
      const amount = reportedCost(event.usage?.cost)
      coverage.add(1, {
        ...population,
        metric: 'cost',
        coverage: amount ? 'reported' : 'unknown',
      })
      if (amount)
        cost.record(amount.value, { ...population, currency: amount.currency })
      if (event.queueWaitMs !== undefined) {
        duration.record(event.queueWaitMs, {
          ...population,
          operation: 'queue',
        })
      }
      if (
        event.durationMs !== undefined &&
        (outcome !== 'completed' ||
          event.durationMs >= 2_000 ||
          Math.random() < 0.1)
      ) {
        const start = end - event.durationMs
        const span = tracer.startSpan(
          'ai.run',
          { attributes: labels, startTime: new Date(start) },
          ROOT_CONTEXT,
        )
        context = trace.setSpan(ROOT_CONTEXT, span)
        if (event.queueWaitMs !== undefined) {
          tracer
            .startSpan(
              'ai.queue',
              {
                attributes: { ...population, stage: 'queue' },
                startTime: new Date(start),
              },
              context,
            )
            .end(new Date(start + event.queueWaitMs))
        }
        for (const attempt of event.providerAttempts ?? []) {
          const attributes = {
            ...population,
            stage: 'provider_attempt',
            ...terminalLabels(attempt),
          }
          const child = tracer.startSpan(
            'ai.provider_attempt',
            {
              attributes,
              startTime: new Date(attempt.endedAt - attempt.durationMs),
            },
            context,
          )
          if (attempt.outcome === 'failed')
            child.setStatus({ code: SpanStatusCode.ERROR })
          child.end(new Date(attempt.endedAt))
        }
        if (outcome === 'failed') span.setStatus({ code: SpanStatusCode.ERROR })
        span.end(new Date(end))
      }
    }
    logger.emit({
      attributes: {
        ...labels,
        event_id: eventId,
        ...(event.durationMs !== undefined && {
          duration_ms: event.durationMs,
        }),
      },
      body: event.name,
      context,
      timestamp: new Date(end),
    })
    return trace.getSpan(context)?.spanContext().traceId
  }
}
