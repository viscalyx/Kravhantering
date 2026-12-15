import { type Context, ROOT_CONTEXT } from '@opentelemetry/api'
import { redactSensitiveText } from '@/lib/http/safe-errors'
import { isOpenTelemetryEnabled } from '@/lib/observability/otel-config'

export type CapacityOtelValue = boolean | number | string | null
export type CapacityOtelPayload = Record<string, CapacityOtelValue>

export type CapacityOtelRecorder = (
  payload: CapacityOtelPayload,
  traceParent?: string | null,
  traceContext?: Context,
) => void

// Next.js loads instrumentation and route modules in separate module graphs.
const runtime = globalThis as typeof globalThis & {
  recordKravCapacityOtel?: CapacityOtelRecorder
  recordKravPrivateCapacityOtel?: CapacityOtelRecorder
}

export function hasCapacityOtelRecorder(): boolean {
  return runtime.recordKravCapacityOtel !== undefined
}

export function setCapacityOtelRecorder(
  record: CapacityOtelRecorder | undefined,
): void {
  runtime.recordKravCapacityOtel = record
}

export function setPrivateCapacityOtelRecorder(
  record: CapacityOtelRecorder | undefined,
): void {
  runtime.recordKravPrivateCapacityOtel = record
}

export function recordPrivateCapacityOtelEvent(
  payload: CapacityOtelPayload,
  traceContext?: Context,
): void {
  runtime.recordKravPrivateCapacityOtel?.(
    payload,
    undefined,
    traceContext ?? ROOT_CONTEXT,
  )
}

export function recordCapacityOtelEvent(
  payload: CapacityOtelPayload,
  traceParent?: string | null,
  traceContext?: Context,
): void {
  if (!isOpenTelemetryEnabled()) return

  try {
    runtime.recordKravCapacityOtel?.(payload, traceParent, traceContext)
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
