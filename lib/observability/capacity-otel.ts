import type {
  Attributes,
  Meter,
  MetricAttributes,
  SpanAttributes,
  Tracer,
} from '@opentelemetry/api'
import { SpanStatusCode } from '@opentelemetry/api'
import type { LogAttributes, Logger } from '@opentelemetry/api-logs'
import { SeverityNumber } from '@opentelemetry/api-logs'
import { redactSensitiveText } from '@/lib/http/safe-errors'
import { isOpenTelemetryEnabled } from '@/lib/observability/otel-config'

export type CapacityOtelValue = boolean | number | string | null
export type CapacityOtelPayload = Record<string, CapacityOtelValue>

// Next.js loads instrumentation and route modules in separate module graphs.
const runtime = globalThis as typeof globalThis & {
  recordKravCapacityOtel?: (payload: CapacityOtelPayload) => void
}

export function hasCapacityOtelRecorder(): boolean {
  return runtime.recordKravCapacityOtel !== undefined
}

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
    'capacity_reason',
    'ts',
  ]) {
    const value = payload[key]
    if (typeof value === 'string') attributes[key] = value
  }
  for (const key of ['request_id', 'correlation_id']) {
    const value = payload[key]
    if (typeof value === 'string' && opaqueId.test(value))
      attributes[key] = value
  }
  for (const key of [
    'duration_ms',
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

export function initializeCapacityOtel(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): void {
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

  function recordMetrics(payload: CapacityOtelPayload): void {
    const attributes = getMetricAttributes(payload)
    eventCounter.add(1, attributes)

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

  function recordSpan(payload: CapacityOtelPayload): void {
    const attributes = getSignalAttributes(payload) as SpanAttributes
    const { endTime, startTime } = getSpanStartAndEnd(payload)
    const span = tracer.startSpan(`capacity ${getString(payload.operation)}`, {
      attributes,
      startTime,
    })
    span.addEvent(getString(payload.event), attributes)
    span.setStatus({
      code:
        payload.outcome === 'failure'
          ? SpanStatusCode.ERROR
          : SpanStatusCode.OK,
    })
    span.end(endTime)
  }

  function recordLog(payload: CapacityOtelPayload): void {
    const attributes = getSignalAttributes(payload) as LogAttributes
    const severityNumber = getSeverityNumber(payload.level)
    logger.emit({
      attributes,
      body: getString(payload.event),
      severityNumber,
      severityText: getString(payload.level).toUpperCase(),
    })
  }

  runtime.recordKravCapacityOtel = payload => {
    recordMetrics(payload)
    recordSpan(payload)
    recordLog(payload)
  }
}

export function recordCapacityOtelEvent(payload: CapacityOtelPayload): void {
  if (!isOpenTelemetryEnabled()) return

  try {
    runtime.recordKravCapacityOtel?.(payload)
  } catch (error) {
    try {
      // eslint-disable-next-line no-console
      console.error(
        '[capacity-observability] failed to export OpenTelemetry event',
        redactSensitiveText(
          error instanceof Error ? error.message : String(error),
        ),
      )
    } catch {
      /* OpenTelemetry export must never break the request path */
    }
  }
}
