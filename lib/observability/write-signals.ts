import {
  context,
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import { parseTraceParent } from '@opentelemetry/core'
import {
  governanceOperations,
  isGovernanceOperation,
} from './governance-operations'
import { getOpenTelemetryEnvironment } from './otel-config'
import {
  type TerminalWriteObservation,
  type WriteOtelRecorder,
  type WriteStageInterval,
  writeOperations,
  writeStages,
} from './write-attempt'

export function createWriteOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
  restricted = false,
): WriteOtelRecorder {
  const environment = getOpenTelemetryEnvironment()
  const attempts = meter.createCounter('kravhantering.write.attempts', {
    description: 'Completed observed server attempts.',
    unit: '{attempt}',
  })
  const duration = meter.createHistogram('kravhantering.write.duration', {
    advice: {
      explicitBucketBoundaries: [
        0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000, 60000,
      ],
    },
    description: 'Server response duration for observed attempts.',
    unit: 'ms',
  })
  const importRows = meter.createHistogram('kravhantering.import.rows', {
    advice: {
      explicitBucketBoundaries: [
        0, 1, 2, 5, 10, 25, 50, 100, 200, 500, 1000, 2000, 5000,
      ],
    },
    description: 'Known import row counts for completed attempts.',
    unit: '{row}',
  })
  type RowAttributes = Pick<
    TerminalWriteObservation,
    'environment' | 'operation' | 'source'
  > & {
    row_population: string
  }
  const rowStartTimes = new Map<
    string,
    { at: number; attributes: RowAttributes }
  >()
  meter
    .createObservableGauge('kravhantering.import.rows_started', {
      description:
        'Start time of each known import row population in Unix seconds.',
      unit: 's',
    })
    .addCallback(result => {
      for (const { at, attributes } of rowStartTimes.values()) {
        result.observe(at, attributes)
      }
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
  const sampledAdministrationOperations = new Set<
    TerminalWriteObservation['operation']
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
  const operations = restricted
    ? governanceOperations
    : writeOperations.filter(operation => !isGovernanceOperation(operation))
  for (const operation of operations) {
    for (const response_outcome of ['success', 'rejected', 'technical_error']) {
      const attributes = { environment, operation, response_outcome }
      if (operation.startsWith('import.')) {
        for (const source of ['rest', 'mcp']) {
          if (operation.startsWith('import.unknown.') && source === 'rest')
            continue
          if (response_outcome === 'technical_error') {
            for (const stage of writeStages) {
              if (stage === 'audit') continue
              for (const reason of [
                'operation_failed',
                'response_after_write',
                'import_lock_timeout',
              ]) {
                attempts.add(0, { ...attributes, reason, source, stage })
              }
            }
          } else {
            const reasons =
              response_outcome === 'success'
                ? ['completed']
                : [
                    'access_denied',
                    'import_invalid',
                    'import_review_stale',
                    'import_quota_rejected',
                    'import_capacity_busy',
                  ]
            for (const reason of reasons) {
              attempts.add(0, { ...attributes, reason, source })
            }
          }
        }
      } else {
        attempts.add(0, attributes)
      }
    }
  }

  return (
    event: TerminalWriteObservation,
    intervals: readonly WriteStageInterval[],
    traceParent?: string | null,
  ): void => {
    if (restricted !== isGovernanceOperation(event.operation)) return
    const {
      environment,
      operation,
      response_outcome,
      import_rows,
      ...terminal
    } = event
    const metrics = { environment, operation, response_outcome }
    const isImport = operation.startsWith('import.')
    if (response_outcome !== 'unknown')
      attempts.add(
        1,
        isImport
          ? {
              ...metrics,
              reason: terminal.reason,
              source: terminal.source,
              ...(response_outcome === 'technical_error'
                ? { stage: terminal.stage }
                : {}),
            }
          : metrics,
      )
    if (isImport && import_rows) {
      for (const [row_population, count] of Object.entries(import_rows)) {
        const attributes = {
          environment,
          operation,
          row_population,
          source: terminal.source,
        }
        const population = [operation, terminal.source, row_population].join(
          '/',
        )
        if (!rowStartTimes.has(population)) {
          rowStartTimes.set(population, {
            at: Date.parse(terminal.timestamp) / 1000,
            attributes,
          })
        }
        importRows.record(count, attributes)
      }
    }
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
    if (response_outcome !== 'unknown')
      duration.record(event.duration_ms, durationAttributes)

    const attributes = { ...terminal, ...metrics }
    const isAdministration = operation.startsWith('administration.')
    if (isAdministration) {
      const first = !sampledAdministrationOperations.has(operation)
      sampledAdministrationOperations.add(operation)
      if (
        !first &&
        response_outcome !== 'technical_error' &&
        event.duration_ms < 1000 &&
        Math.random() >= 0.1
      ) {
        logger.emit({ attributes, body: event.event })
        return
      }
    }
    const endTime = new Date(event.timestamp)
    const technicalFailure = event.response_outcome === 'technical_error'
    if (
      restricted &&
      response_outcome === 'success' &&
      event.duration_ms < 2000 &&
      Math.random() >= 0.1
    ) {
      logger.emit({
        attributes,
        body: event.event,
        context: ROOT_CONTEXT,
        timestamp: endTime,
      })
      return
    }
    const active = restricted ? ROOT_CONTEXT : context.active()
    const remote = traceParent ? parseTraceParent(traceParent) : null
    const parent = remote
      ? trace.setSpanContext(active, { ...remote, isRemote: true })
      : active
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
