import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import type { LibraryEvent } from './library-observation'
import { applicationRelease } from './library-release'
import { getOpenTelemetryEnvironment } from './otel-config'

export function createLibraryOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): (event: LibraryEvent) => void {
  const attempts = meter.createCounter('kravhantering.library.attempts', {
    description:
      'Completed browser observations and server reads in the Requirements Library.',
    unit: '{attempt}',
  })
  const duration = meter.createHistogram('kravhantering.library.duration', {
    advice: {
      explicitBucketBoundaries: [
        0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000, 60000,
        120000,
      ],
    },
    unit: 'ms',
  })
  const observation = meter.createObservableGauge(
    'kravhantering.library.observation',
    {
      unit: 's',
    },
  )
  observation.addCallback(result =>
    result.observe(Date.now() / 1000, {
      environment: getOpenTelemetryEnvironment(),
      release: applicationRelease(),
    }),
  )
  type Dimensions = Pick<
    LibraryEvent,
    | 'environment'
    | 'opening_failure'
    | 'operation'
    | 'outcome'
    | 'population'
    | 'release'
    | 'source'
    | 'view'
  >
  const starts = new Map<string, { at: number; dimensions: Dimensions }>()
  const started = meter.createObservableGauge(
    'kravhantering.library.series_started',
    {
      description: 'First completed observation in each bounded population.',
      unit: 's',
    },
  )
  started.addCallback(result => {
    for (const { at, dimensions } of starts.values())
      result.observe(at, dimensions)
  })

  return (event: LibraryEvent) => {
    const {
      environment,
      opening_failure,
      operation,
      outcome,
      population,
      release,
      source,
      view,
    } = event
    const dimensions = {
      environment,
      opening_failure,
      operation,
      outcome,
      population,
      release,
      source,
      view,
    }
    const key = JSON.stringify(dimensions)
    if (!starts.has(key))
      starts.set(key, { dimensions, at: Date.parse(event.ts) / 1000 })
    attempts.add(1, dimensions)
    if (event.duration_ms !== undefined)
      duration.record(event.duration_ms, dimensions)

    const failed =
      outcome === 'technical_error' ||
      outcome === 'render_error' ||
      outcome === 'server_render_error' ||
      outcome === 'read_error'
    const end = new Date(event.ts)
    const attributes = {
      ...dimensions,
      channel: event.channel,
      reason: event.reason,
      duration_ms: event.duration_ms,
    }
    const span =
      failed || Math.random() < 0.1
        ? tracer.startSpan(`library.${operation}`, {
            attributes,
            startTime: new Date(end.getTime() - (event.duration_ms ?? 0)),
          })
        : undefined
    span?.setStatus({ code: failed ? SpanStatusCode.ERROR : SpanStatusCode.OK })
    span?.end(end)
    logger.emit({
      attributes,
      body: event.event,
      context: span ? trace.setSpan(ROOT_CONTEXT, span) : undefined,
      severityNumber: failed ? SeverityNumber.ERROR : SeverityNumber.INFO,
      timestamp: end,
    })
  }
}
