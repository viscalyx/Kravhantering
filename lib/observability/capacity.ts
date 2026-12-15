import type { Context } from '@opentelemetry/api'
import type { GeneratedOutputObservation } from '@/lib/generated-output/observation-contract'
import { redactSensitiveText } from '@/lib/http/safe-errors'
import {
  type CapacityOtelPayload,
  recordCapacityOtelEvent,
  recordPrivateCapacityOtelEvent,
} from '@/lib/observability/capacity-otel'
import {
  type RequestCorrelationIds,
  resolveRequestCorrelationIds,
} from '@/lib/observability/request-ids'
import { capacityDeliveryProbeEvent } from './telemetry-delivery-contract'

export type CapacityEventName =
  | 'capacity.operation.completed'
  | 'capacity.operation.cancelled'
  | 'capacity.operation.failed'
  | 'capacity.threshold_exceeded'
  | 'capacity.throttled'

export type CapacityEventLevel = 'error' | 'info' | 'warn'
export type CapacityEventOutcome =
  | 'cancelled'
  | 'failure'
  | 'success'
  | 'throttled'
export type CapacityEventSource = 'mcp' | 'rest' | 'server'
export type CapacityPageSurface =
  | 'editor-preload'
  | 'export'
  | 'mcp'
  | 'report'
  | 'rest'
export type CapacityCursorFailureCategory = 'invalid_cursor'
export type CapacityReason =
  | 'actor_rate_limit'
  | 'actor_concurrency_limit'
  | 'quota_check_unavailable'
  | 'byte_limit_exceeded'
  | 'client_cancelled'
  | 'concurrency_limit'
  | 'generation_timeout'
  | 'item_limit_exceeded'
  | 'temporary_storage_unavailable'
  | 'worker_failed'
  | 'worker_memory_exceeded'

export interface CapacityMetrics {
  active_count?: number | null
  admission_ms?: number
  byte_count?: number | null
  byte_limit?: number | null
  concurrency_limit?: number | null
  continuation_available?: boolean | null
  cost?: number | null
  data_ms?: number
  generation_ms?: number
  image_bytes?: number | null
  image_count?: number | null
  item_count?: number | null
  item_limit?: number | null
  page_limit?: number | null
  pdf_worker_ms?: number
  returned_count?: number | null
  throttled?: boolean | null
  timeout_ms?: number | null
  token_count?: number | null
  transfer_ms?: number
  worker_memory_limit_bytes?: number | null
}

export interface CapacityEventInput extends Partial<RequestCorrelationIds> {
  capacityReason?: CapacityReason
  cursorFailureCategory?: CapacityCursorFailureCategory
  durationMs?: number
  event: CapacityEventName
  generatedOutput?: GeneratedOutputObservation
  level?: CapacityEventLevel
  metrics?: CapacityMetrics
  operation: string
  outcome: CapacityEventOutcome
  request?: Request
  restricted?: boolean
  retryAfterSeconds?: number
  source: CapacityEventSource
  statusCode?: number
  surface?: CapacityPageSurface
  toolName?: string
  traceContext?: Context
}

export interface ObserveCapacityOptions extends Partial<RequestCorrelationIds> {
  metrics?: CapacityMetrics
  operation: string
  request?: Request
  slowThresholdMs?: number
  source: CapacityEventSource
  statusCode?: number
  toolName?: string
}

function sanitizeOperation(value: string): string {
  return redactSensitiveText(value).slice(0, 160)
}

function safeNumber(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function safeMetricInteger(value: number | null | undefined): number | null {
  return typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= Number.MAX_SAFE_INTEGER
    ? value
    : null
}

function collectIds(
  input: Partial<RequestCorrelationIds> & { request?: Request },
) {
  if (input.request) {
    const ids = resolveRequestCorrelationIds(input.request.headers)
    return {
      correlationId: input.correlationId ?? ids.correlationId,
      requestId: input.requestId ?? ids.requestId,
    }
  }

  return {
    correlationId:
      input.correlationId ?? input.requestId ?? crypto.randomUUID(),
    requestId: input.requestId ?? crypto.randomUUID(),
  }
}

function writeCapacityLog(
  level: CapacityEventLevel,
  payload: CapacityOtelPayload,
): void {
  const serialized = JSON.stringify(payload)
  if (level === 'error') {
    // eslint-disable-next-line no-console
    console.error(serialized)
    return
  }

  // eslint-disable-next-line no-console
  console.info(serialized)
}

export function recordCapacityDeliveryProbe(
  reference: string,
  sentAt: string,
): void {
  const payload: CapacityOtelPayload = {
    channel: 'capacity-observability',
    event: capacityDeliveryProbeEvent,
    event_id: reference,
    level: 'info',
    outcome: 'success',
    source: 'server',
    ts: sentAt,
  }
  recordCapacityOtelEvent(payload)
  writeCapacityLog('info', payload)
}

export function recordCapacityEvent(input: CapacityEventInput): void {
  try {
    const ids = collectIds(input)
    const level =
      input.level ?? (input.outcome === 'failure' ? 'error' : 'info')
    const metrics = input.metrics ?? {}
    const payload: CapacityOtelPayload = {
      channel: input.restricted
        ? 'restricted-report-observability'
        : 'capacity-observability',
      ts: new Date().toISOString(),
      level,
      event: input.event,
      event_id: crypto.randomUUID(),
      request_id: ids.requestId,
      correlation_id: ids.correlationId,
      source: input.source,
      operation: sanitizeOperation(input.operation),
      outcome: input.outcome,
      ...input.generatedOutput,
    }

    const durationMs = safeNumber(input.durationMs)
    const statusCode = safeNumber(input.statusCode)
    const retryAfterSeconds = safeNumber(input.retryAfterSeconds)
    const itemCount = safeMetricInteger(metrics.item_count)
    const imageCount = safeNumber(metrics.image_count)
    const imageBytes = safeNumber(metrics.image_bytes)
    const tokenCount = safeNumber(metrics.token_count)
    const cost = safeNumber(metrics.cost)

    if (durationMs !== null) payload.duration_ms = durationMs
    if (statusCode !== null) payload.status_code = statusCode
    if (retryAfterSeconds !== null) {
      payload.retry_after_seconds = retryAfterSeconds
    }
    if (input.toolName) payload.tool_name = sanitizeOperation(input.toolName)
    if (input.surface) payload.surface = input.surface
    if (input.cursorFailureCategory) {
      payload.cursor_failure_category = input.cursorFailureCategory
    }
    if (input.capacityReason) {
      payload.capacity_reason = input.capacityReason
    }
    if (itemCount !== null) payload.item_count = itemCount
    const returnedCount = safeNumber(metrics.returned_count)
    const pageLimit = safeNumber(metrics.page_limit)
    if (returnedCount !== null) payload.returned_count = returnedCount
    if (pageLimit !== null) payload.page_limit = pageLimit
    if (typeof metrics.continuation_available === 'boolean') {
      payload.continuation_available = metrics.continuation_available
    }
    if (imageCount !== null) payload.image_count = imageCount
    if (imageBytes !== null) payload.image_bytes = imageBytes
    if (tokenCount !== null) payload.token_count = tokenCount
    if (cost !== null) payload.cost = cost
    if (typeof metrics.throttled === 'boolean') {
      payload.throttled = metrics.throttled
    }
    if (input.restricted) {
      delete payload.request_id
      delete payload.correlation_id
    }
    const integerMetrics = {
      admission_ms: metrics.admission_ms,
      data_ms: metrics.data_ms,
      generation_ms: metrics.generation_ms,
      pdf_worker_ms: metrics.pdf_worker_ms,
      transfer_ms: metrics.transfer_ms,
      active_count: metrics.active_count,
      byte_count: metrics.byte_count,
      byte_limit: metrics.byte_limit,
      concurrency_limit: metrics.concurrency_limit,
      item_limit: metrics.item_limit,
      timeout_ms: metrics.timeout_ms,
      worker_memory_limit_bytes: metrics.worker_memory_limit_bytes,
    }
    for (const [key, value] of Object.entries(integerMetrics)) {
      const safeValue = safeMetricInteger(value)
      if (safeValue !== null) payload[key] = safeValue
    }

    if (input.restricted) {
      recordPrivateCapacityOtelEvent(payload, input.traceContext)
    } else {
      recordCapacityOtelEvent(
        payload,
        input.request?.headers.get('traceparent'),
        input.traceContext,
      )
    }
    writeCapacityLog(level, payload)
  } catch (error) {
    try {
      // eslint-disable-next-line no-console
      console.error(
        '[capacity-observability] failed to record event',
        redactSensitiveText(
          error instanceof Error ? error.message : String(error),
        ),
      )
    } catch {
      /* capacity telemetry must never break the request path */
    }
  }
}

function recordThresholdIfNeeded(
  options: ObserveCapacityOptions,
  durationMs: number,
): void {
  if (!options.slowThresholdMs || durationMs < options.slowThresholdMs) return

  recordCapacityEvent({
    ...options,
    durationMs,
    event: 'capacity.threshold_exceeded',
    level: 'warn',
    metrics: options.metrics,
    operation: options.operation,
    outcome: 'success',
    source: options.source,
    statusCode: options.statusCode,
  })
}

export async function observeCapacity<T>(
  options: ObserveCapacityOptions,
  operation: () => Promise<T>,
): Promise<T> {
  const startedAt = Date.now()

  try {
    const result = await operation()
    const durationMs = Date.now() - startedAt
    const statusCode =
      result instanceof Response ? result.status : (options.statusCode ?? 200)
    recordCapacityEvent({
      ...options,
      durationMs,
      event: 'capacity.operation.completed',
      level: 'info',
      outcome: 'success',
      statusCode,
    })
    recordThresholdIfNeeded(options, durationMs)
    return result
  } catch (error) {
    const durationMs = Date.now() - startedAt
    recordCapacityEvent({
      ...options,
      durationMs,
      event: 'capacity.operation.failed',
      level: 'error',
      outcome: 'failure',
      statusCode: options.statusCode ?? 500,
    })
    recordThresholdIfNeeded(options, durationMs)
    throw error
  }
}
