import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import {
  hsaLocalOutcomes,
  hsaLookupOutcomes,
  type setHsaVerificationRecorder,
} from './hsa-verification'
import { getOpenTelemetryEnvironment } from './otel-config'

const expectedOutcomes = new Set([
  'hit',
  'not_found',
  'local_reuse',
  'quota_rejected',
])

export function createHsaVerificationRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): NonNullable<Parameters<typeof setHsaVerificationRecorder>[0]> {
  const environment = getOpenTelemetryEnvironment()
  const attempts = meter.createCounter('kravhantering.hsa.attempts', {
    description:
      'Completed HSA verification observations by operation and outcome.',
    unit: '{attempt}',
  })
  const duration = meter.createHistogram('kravhantering.hsa.duration', {
    advice: {
      explicitBucketBoundaries: [
        1, 5, 10, 25, 50, 100, 200, 350, 500, 750, 1000, 1500, 2000, 3000, 5000,
        10000, 20000, 30000, 60000, 90000,
      ],
    },
    description:
      'External HSA lookup client duration through the terminal outcome.',
    unit: 'ms',
  })
  const populations = new Map<string, number>()
  meter
    .createObservableGauge('kravhantering.hsa.duration_started', {
      description:
        'Unix time of the first observation in each HSA lookup duration population.',
      unit: 's',
    })
    .addCallback(result => {
      for (const [outcome, at] of populations) {
        result.observe(at, {
          environment,
          operation: 'external_lookup',
          outcome,
        })
      }
    })
  const startedAt = Date.now() / 1000
  meter
    .createObservableGauge('kravhantering.hsa.started', { unit: 's' })
    .addCallback(result => result.observe(startedAt, { environment }))
  meter
    .createObservableGauge('kravhantering.hsa.observation', { unit: 's' })
    .addCallback(result => result.observe(Date.now() / 1000, { environment }))

  for (const [operation, outcomes] of [
    ['external_lookup', hsaLookupOutcomes],
    ['local_verification', hsaLocalOutcomes],
  ] as const) {
    for (const outcome of outcomes)
      attempts.add(0, { environment, operation, outcome })
  }

  return (event, intervals) => {
    const { operation, outcome, stage, startedAt, endedAt } = event
    const attributes = { environment, operation, outcome }
    const durationMs = endedAt - startedAt
    attempts.add(1, attributes)
    if (operation === 'external_lookup') {
      if (!populations.has(outcome)) populations.set(outcome, endedAt / 1000)
      duration.record(durationMs, attributes)
    }

    const failed = !expectedOutcomes.has(outcome)
    if (!failed && durationMs < 1000 && Math.random() >= 0.1) return
    const span = tracer.startSpan(
      `hsa.${operation}`,
      {
        startTime: new Date(
          Math.min(startedAt, ...intervals.map(interval => interval.startedAt)),
        ),
        attributes: { ...attributes, stage, duration_ms: durationMs },
      },
      ROOT_CONTEXT,
    )
    const context = trace.setSpan(ROOT_CONTEXT, span)
    for (const interval of intervals) {
      tracer
        .startSpan(
          `hsa.${interval.stage}`,
          {
            startTime: new Date(interval.startedAt),
            attributes: { ...attributes, stage: interval.stage },
          },
          context,
        )
        .end(new Date(interval.endedAt))
    }
    span.setStatus({ code: failed ? SpanStatusCode.ERROR : SpanStatusCode.OK })
    const timestamp = new Date(endedAt)
    span.end(timestamp)
    logger.emit({
      attributes: { ...attributes, stage, duration_ms: durationMs },
      body: 'hsa.verification.observed',
      context,
      severityNumber: failed ? SeverityNumber.ERROR : SeverityNumber.INFO,
      timestamp,
    })
    return span.spanContext().traceId
  }
}
