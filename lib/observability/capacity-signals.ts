import { createHash } from 'node:crypto'
import type {
  Attributes,
  Context,
  Meter,
  MetricAttributes,
  Span,
  SpanAttributes,
  Tracer,
} from '@opentelemetry/api'
import { context, SpanStatusCode, trace } from '@opentelemetry/api'
import type { LogAttributes, Logger } from '@opentelemetry/api-logs'
import { SeverityNumber } from '@opentelemetry/api-logs'
import { parseTraceParent } from '@opentelemetry/core'
import { reportPopulations } from '@/lib/generated-output/observation-contract'
import type {
  CapacityOtelPayload,
  CapacityOtelRecorder,
  CapacityOtelValue,
} from './capacity-otel'
import { getOpenTelemetryEnvironment } from './otel-config'
import { capacityDeliveryProbeEvent } from './telemetry-delivery-contract'

function asNumber(value: CapacityOtelValue | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function getString(value: CapacityOtelValue | undefined): string {
  return typeof value === 'string' && value.trim().length > 0
    ? value
    : 'unknown'
}

function getStatusCodeLabel(value: CapacityOtelValue | undefined): string {
  const statusCode = asNumber(value)
  if (statusCode === null) return 'unknown'
  const normalized = Math.trunc(statusCode)
  if (normalized < 100 || normalized > 599) return 'unknown'
  return String(normalized)
}

function getMetricAttributes(payload: CapacityOtelPayload): MetricAttributes {
  return {
    event: getString(payload.event),
    operation: getString(payload.operation),
    outcome: getString(payload.outcome),
    source: getString(payload.source),
    status_code: getStatusCodeLabel(payload.status_code),
  }
}

const opaqueId =
  /^(?:[a-f\d]{32}|[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12})$/i

function getSignalAttributes(payload: CapacityOtelPayload): Attributes {
  const attributes: Attributes = {}
  // These labels originate in the capacity event builder; never copy the
  // entire payload into a span or log when the JSON schema grows.
  for (const key of [
    'channel',
    'event',
    'event_id',
    'level',
    'operation',
    'outcome',
    'source',
    'tool_name',
    'surface',
    'cursor_failure_category',
    'report_family',
    'output_format',
    'output_stage',
    'output_outcome',
    'output_reason',
    'generated_file',
    'server_transfer',
    'client_receipt',
    'capacity_reason',
    'ts',
  ]) {
    const value = payload[key]
    if (typeof value === 'string') attributes[key] = value
  }
  for (const key of ['request_id', 'correlation_id']) {
    const value = payload[key]
    if (typeof value === 'string' && opaqueId.test(value)) {
      attributes[key] = createHash('sha256').update(value).digest('hex')
    }
  }
  for (const key of [
    'duration_ms',
    'admission_ms',
    'data_ms',
    'generation_ms',
    'pdf_worker_ms',
    'transfer_ms',
    'status_code',
    'retry_after_seconds',
    'item_count',
    'image_count',
    'image_bytes',
    'token_count',
    'cost',
    'returned_count',
    'page_limit',
    'active_count',
    'byte_count',
    'byte_limit',
    'concurrency_limit',
    'item_limit',
    'timeout_ms',
    'worker_memory_limit_bytes',
  ]) {
    const value = asNumber(payload[key])
    if (value !== null) attributes[key] = value
  }
  for (const key of ['continuation_available', 'throttled']) {
    const value = payload[key]
    if (typeof value === 'boolean') attributes[key] = value
  }
  return attributes
}

function getSeverityNumber(level: CapacityOtelValue | undefined): number {
  if (level === 'error') return SeverityNumber.ERROR
  if (level === 'warn') return SeverityNumber.WARN
  return SeverityNumber.INFO
}

function getSpanStartAndEnd(payload: CapacityOtelPayload): {
  endTime?: Date
  startTime?: Date
} {
  const durationMs = asNumber(payload.duration_ms)
  const ts =
    typeof payload.ts === 'string' ? Date.parse(payload.ts) : Number.NaN
  if (durationMs === null || !Number.isFinite(ts)) return {}

  return {
    endTime: new Date(ts),
    startTime: new Date(ts - durationMs),
  }
}

export function createCapacityOtelRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
  { restrictedReports = false }: { restrictedReports?: boolean } = {},
): CapacityOtelRecorder {
  const eventCounter = meter.createCounter('kravhantering.capacity.events', {
    description: 'Capacity observability events emitted by Kravhantering.',
    unit: '{event}',
  })
  const throttledCounter = meter.createCounter(
    'kravhantering.capacity.throttled',
    {
      description: 'Capacity events that represent throttled requests.',
      unit: '{request}',
    },
  )
  const durationHistogram = meter.createHistogram(
    'kravhantering.capacity.duration',
    {
      advice: {
        explicitBucketBoundaries: [
          0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000,
          60000, 120000, 300000, 600000,
        ],
      },
      description: 'Measured operation duration.',
      unit: 'ms',
    },
  )
  const itemCountHistogram = meter.createHistogram(
    'kravhantering.capacity.item_count',
    {
      description: 'Items processed by measured operations.',
      unit: '{item}',
    },
  )
  const imageCountHistogram = meter.createHistogram(
    'kravhantering.capacity.image_count',
    {
      description: 'Images processed by measured operations.',
      unit: '{image}',
    },
  )
  const imageBytesHistogram = meter.createHistogram(
    'kravhantering.capacity.image_bytes',
    {
      description: 'Image bytes processed by measured operations.',
      unit: 'By',
    },
  )
  const tokenCountHistogram = meter.createHistogram(
    'kravhantering.capacity.token_count',
    {
      description: 'Tokens used by measured operations.',
      unit: '{token}',
    },
  )
  const costHistogram = meter.createHistogram('kravhantering.capacity.cost', {
    description: 'Provider cost reported by measured operations.',
    unit: 'USD',
  })

  const reportAttempts = meter.createCounter('kravhantering.report.attempts', {
    description:
      'Completed report and export attempts, counted once at their terminal event.',
    unit: '{attempt}',
  })
  const firstReportObservation = meter.createGauge(
    'kravhantering.report.first_observation',
    {
      description:
        'Unix time of the first report or export terminal observation for this series and process.',
      unit: 's',
    },
  )
  const firstReportObservations = new Map<string, number>()
  const reportObservation = meter.createGauge(
    'kravhantering.report.observation',
    {
      description:
        'Unix time of the latest report or export terminal observation.',
      unit: 's',
    },
  )
  const reportDuration = meter.createHistogram(
    'kravhantering.report.duration',
    {
      advice: {
        explicitBucketBoundaries: [
          0, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 30000,
          60000, 120000, 300000, 600000,
        ],
      },
      description:
        'Report and export server time from admission to transfer end, rejection, or failure.',
      unit: 'ms',
    },
  )
  const quotaFailures = meter.createCounter(
    'kravhantering.report.quota_failures',
    {
      description:
        'Failures to coordinate the shared actor quota, including quota release.',
      unit: '{failure}',
    },
  )
  const quotaFailureObservation = meter.createGauge(
    'kravhantering.report.quota_failure_observation',
    {
      description:
        'Unix time of the most recent actor quota coordination failure.',
      unit: 's',
    },
  )
  const environment = getOpenTelemetryEnvironment()
  const reportLabels = reportPopulations(restrictedReports).map(labels => ({
    ...labels,
    environment,
  }))
  meter
    .createObservableGauge('kravhantering.report.telemetry', {
      description:
        'Unix time of report metric collection for each supported population.',
      unit: 's',
    })
    .addCallback(result => {
      const collectedAt = Date.now() / 1000
      for (const labels of reportLabels) result.observe(collectedAt, labels)
    })

  function recordReportMetrics(payload: CapacityOtelPayload): void {
    if (
      payload.operation === 'generated_output.actor_admission' &&
      payload.capacity_reason === 'quota_check_unavailable'
    ) {
      quotaFailures.add(1, { environment })
      quotaFailureObservation.record(Date.now() / 1000, { environment })
    }
    if (!payload.report_family) return

    const labels = {
      environment,
      operation: getString(payload.operation),
      report_family: getString(payload.report_family),
      output_format: getString(payload.output_format),
    }
    const outcome = {
      ...labels,
      stage: getString(payload.output_stage),
      outcome: getString(payload.output_outcome),
      reason: getString(payload.output_reason),
      generated_file: getString(payload.generated_file),
      server_transfer: getString(payload.server_transfer),
    }
    const now = Date.now() / 1000
    const series = JSON.stringify(outcome)
    let first = firstReportObservations.get(series)
    if (first === undefined) {
      first = now
      firstReportObservations.set(series, first)
    }
    reportAttempts.add(1, outcome)
    firstReportObservation.record(first, outcome)
    reportObservation.record(now, outcome)
    const duration = asNumber(payload.duration_ms)
    if (duration !== null) reportDuration.record(duration, labels)
  }

  function recordMetrics(payload: CapacityOtelPayload): void {
    const attributes = getMetricAttributes(payload)
    eventCounter.add(1, attributes)

    // Slow-operation warnings repeat terminal measurements. Output limits
    // are terminal failures and carry a capacity reason.
    if (
      payload.event === 'capacity.threshold_exceeded' &&
      !payload.capacity_reason
    )
      return

    recordReportMetrics(payload)

    if (payload.event === 'capacity.throttled' || payload.throttled === true) {
      throttledCounter.add(1, attributes)
    }

    const durationMs = asNumber(payload.duration_ms)
    const itemCount = asNumber(payload.item_count)
    const imageCount = asNumber(payload.image_count)
    const imageBytes = asNumber(payload.image_bytes)
    const tokenCount = asNumber(payload.token_count)
    const cost = asNumber(payload.cost)

    if (durationMs !== null) durationHistogram.record(durationMs, attributes)
    if (itemCount !== null) itemCountHistogram.record(itemCount, attributes)
    if (imageCount !== null) imageCountHistogram.record(imageCount, attributes)
    if (imageBytes !== null) imageBytesHistogram.record(imageBytes, attributes)
    if (tokenCount !== null) tokenCountHistogram.record(tokenCount, attributes)
    if (cost !== null) costHistogram.record(cost, attributes)
  }

  function recordSpan(
    payload: CapacityOtelPayload,
    attributes: SpanAttributes,
    parent: Context,
  ): Span {
    const { endTime, startTime } = getSpanStartAndEnd(payload)
    const span = tracer.startSpan(
      `capacity ${getString(payload.operation)}`,
      {
        attributes,
        startTime,
      },
      parent,
    )
    span.addEvent(getString(payload.event), attributes)
    span.setStatus({
      code:
        payload.outcome === 'failure'
          ? SpanStatusCode.ERROR
          : SpanStatusCode.OK,
    })
    span.end(endTime)
    return span
  }

  function recordLog(
    payload: CapacityOtelPayload,
    attributes: LogAttributes,
    spanContext: Context,
  ): void {
    const severityNumber = getSeverityNumber(payload.level)
    logger.emit({
      attributes,
      context: spanContext,
      body: getString(payload.event),
      severityNumber,
      severityText: getString(payload.level).toUpperCase(),
    })
  }

  return (payload, traceParent, traceContext) => {
    const attributes = getSignalAttributes(payload)
    const active = traceContext ?? context.active()
    if (payload.event === capacityDeliveryProbeEvent) {
      recordLog(payload, attributes, active)
      return
    }
    const remote = traceParent ? parseTraceParent(traceParent) : null
    const parent = remote
      ? trace.setSpanContext(active, { ...remote, isRemote: true })
      : active
    recordMetrics(payload)
    const span = recordSpan(payload, attributes, parent)
    recordLog(payload, attributes, trace.setSpan(parent, span))
  }
}
