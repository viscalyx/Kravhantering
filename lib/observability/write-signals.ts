import {
  context,
  type Meter,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import { parseTraceParent } from '@opentelemetry/core'
import { getOpenTelemetryEnvironment } from './otel-config'
import type {
  TerminalWriteObservation,
  WriteStageInterval,
} from './write-attempt'

export function createWriteOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
) {
  const environment = getOpenTelemetryEnvironment()
  const attempts = meter.createCounter('kravhantering.write.attempts', {
    description: 'Completed observed write attempts.',
    unit: '{attempt}',
  })
  const duration = meter.createHistogram('kravhantering.write.duration', {
    advice: {
      explicitBucketBoundaries: [
        0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000, 60000,
      ],
    },
    description: 'Server response duration for observed write attempts.',
    unit: 'ms',
  })
  const available = meter.createObservableGauge(
    'kravhantering.write.observation',
    {
      description: 'Latest observation collection time in Unix seconds.',
      unit: 's',
    },
  )
  available.addCallback(result =>
    result.observe(Date.now() / 1000, { environment }),
  )

  const startedAt = Date.now() / 1000
  const started = meter.createObservableGauge('kravhantering.write.started', {
    description:
      'Start time of the write observation provider in Unix seconds.',
    unit: 's',
  })
  started.addCallback(result => result.observe(startedAt, { environment }))

  const durationStartTimes = new Map<
    string,
    {
      at: number
      attributes: Pick<
        TerminalWriteObservation,
        'environment' | 'method' | 'operation' | 'response_outcome' | 'source'
      >
    }
  >()
  const durationStarted = meter.createObservableGauge(
    'kravhantering.write.duration_started',
    {
      description:
        'Start time of each write duration population in Unix seconds.',
      unit: 's',
    },
  )
  durationStarted.addCallback(result => {
    for (const { at, attributes } of durationStartTimes.values()) {
      result.observe(at, attributes)
    }
  })

  // Initialize the bounded attempted/failed totals when each process starts.
  // An empty population then remains distinguishable from a stale receiver.
  for (const operation of [
    'requirement.publish',
    'requirement.cancel_archiving',
    'requirement.transition_unclassified',
    'specification.save_metadata',
  ]) {
    for (const response_outcome of ['success', 'rejected', 'technical_error']) {
      attempts.add(0, { environment, operation, response_outcome })
    }
  }

  return (
    event: TerminalWriteObservation,
    intervals: readonly WriteStageInterval[],
    traceParent?: string | null,
  ): void => {
    const { environment, operation, response_outcome } = event
    const metrics = { environment, operation, response_outcome }
    attempts.add(1, metrics)
    const durationAttributes = {
      ...metrics,
      method: event.method,
      source: event.source,
    }
    const population = [
      operation,
      response_outcome,
      event.method,
      event.source,
    ].join('/')
    if (!durationStartTimes.has(population)) {
      durationStartTimes.set(population, {
        at: Date.parse(event.timestamp) / 1000,
        attributes: durationAttributes,
      })
    }
    duration.record(event.duration_ms, durationAttributes)

    const attributes = { ...event }
    const active = context.active()
    const remote = traceParent ? parseTraceParent(traceParent) : null
    const parent = remote
      ? trace.setSpanContext(active, { ...remote, isRemote: true })
      : active
    const endTime = new Date(event.timestamp)
    const span = tracer.startSpan(
      event.operation,
      {
        attributes,
        startTime: new Date(endTime.getTime() - event.duration_ms),
      },
      parent,
    )
    const spanContext = trace.setSpan(parent, span)
    for (const interval of intervals) {
      const stage = tracer.startSpan(
        `${event.operation} ${interval.stage}`,
        {
          startTime: new Date(interval.startedAt),
          attributes: { stage: interval.stage },
        },
        spanContext,
      )
      stage.end(new Date(interval.endedAt))
    }
    const technicalFailure = event.response_outcome === 'technical_error'
    span.setStatus({
      code: technicalFailure ? SpanStatusCode.ERROR : SpanStatusCode.OK,
    })
    span.end(endTime)
    logger.emit({
      attributes,
      body: event.event,
      context: spanContext,
      severityNumber: technicalFailure
        ? SeverityNumber.ERROR
        : SeverityNumber.INFO,
      severityText: technicalFailure ? 'ERROR' : 'INFO',
      timestamp: endTime,
    })
  }
}
