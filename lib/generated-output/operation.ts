import type { Context } from '@opentelemetry/api'
import {
  GeneratedOutputError,
  type GeneratedOutputKind,
  isGeneratedOutputError,
} from '@/lib/generated-output/errors'
import {
  type GeneratedOutputObservation,
  type GeneratedOutputOperation,
  type GeneratedOutputStage,
  generatedOutputDefinition,
  isRestrictedReportFamily,
  type ReportOutcome,
  type ReportReason,
  type ServerTransfer,
} from '@/lib/generated-output/observation-contract'
import { isSqlLockTimeout } from '@/lib/http/safe-errors'
import { recordCapacityEvent } from '@/lib/observability/capacity'
import type { RequestCorrelationIds } from '@/lib/observability/request-ids'

export class ClientCancelledGeneratedOutputError extends Error {
  constructor(options?: ErrorOptions) {
    super('Generated output request was cancelled', options)
    this.name = 'ClientCancelledGeneratedOutputError'
  }
}

export class GeneratedOutputTimeoutError extends Error {
  readonly timeoutSeconds: number

  constructor(timeoutSeconds: number) {
    super('Generated output timed out')
    this.name = 'GeneratedOutputTimeoutError'
    this.timeoutSeconds = timeoutSeconds
  }
}

export interface GenerationDeadline {
  dispose: () => void
  signal: AbortSignal
}

export interface GeneratedOutputTerminalMetrics {
  activeCount?: number
  byteCount?: number
  concurrencyLimit?: number
  itemCount?: number
  itemLimit?: number
  timeoutMs?: number
  workerMemoryLimitBytes?: number
}

export interface GeneratedOutputTerminalRecorder {
  cancelled: (metrics?: GeneratedOutputTerminalMetrics) => void
  completed: (metrics?: GeneratedOutputTerminalMetrics) => void
  failed: (
    error: unknown,
    metrics?: GeneratedOutputTerminalMetrics,
    responseStatus?: number,
  ) => void
}

export type { GeneratedOutputOperation } from './observation-contract'

export interface GeneratedOutputState {
  durations: Partial<Record<GeneratedOutputStage, number>>
  generated: boolean
  stage: GeneratedOutputStage
  transfer: ServerTransfer
}

export function createGenerationDeadline(
  timeoutSeconds: number,
  requestSignal?: AbortSignal,
): GenerationDeadline {
  const controller = new AbortController()
  const timeout = setTimeout(() => {
    controller.abort(new GeneratedOutputTimeoutError(timeoutSeconds))
  }, timeoutSeconds * 1000)
  timeout.unref()
  const cancelFromRequest = (): void => {
    controller.abort(
      new ClientCancelledGeneratedOutputError({
        cause: requestSignal?.reason,
      }),
    )
  }
  requestSignal?.addEventListener('abort', cancelFromRequest, { once: true })
  if (requestSignal?.aborted) cancelFromRequest()

  return {
    dispose: () => {
      clearTimeout(timeout)
      requestSignal?.removeEventListener('abort', cancelFromRequest)
    },
    signal: controller.signal,
  }
}

export function throwIfGenerationAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    throw signal.reason instanceof Error
      ? signal.reason
      : new ClientCancelledGeneratedOutputError()
  }
}

export function createGeneratedOutputTerminalRecorder(
  operation: GeneratedOutputOperation,
  context: RequestCorrelationIds,
  state: GeneratedOutputState = {
    stage: 'admission',
    generated: false,
    transfer: 'not_started',
    durations: {},
  },
  traceContext?: Context,
  startedAt = Date.now(),
): GeneratedOutputTerminalRecorder {
  const [family, output, surface] = generatedOutputDefinition(operation)
  let terminalRecorded = false

  const record = (
    event:
      | 'capacity.operation.cancelled'
      | 'capacity.operation.completed'
      | 'capacity.operation.failed'
      | 'capacity.threshold_exceeded'
      | 'capacity.throttled',
    outcome: 'cancelled' | 'failure' | 'success' | 'throttled',
    statusCode: number,
    metrics: GeneratedOutputTerminalMetrics = {},
    error?: unknown,
  ): void => {
    if (terminalRecorded) return
    terminalRecorded = true
    const generatedError = isGeneratedOutputError(error) ? error : undefined
    const outputOutcome: ReportOutcome =
      outcome === 'success' || outcome === 'cancelled'
        ? outcome
        : statusCode < 500
          ? 'rejected'
          : 'technical_error'
    const outputReason: ReportReason =
      generatedError?.capacityReason ??
      (isSqlLockTimeout(error)
        ? 'sql_lock_timeout'
        : outputOutcome === 'rejected'
          ? 'request_rejected'
          : state.transfer === 'failed'
            ? 'transfer_failed'
            : outputOutcome === 'success'
              ? 'none'
              : 'unexpected_failure')
    const observation: GeneratedOutputObservation = {
      report_family: family,
      output_format: output,
      output_stage: state.stage,
      output_outcome: outputOutcome,
      output_reason: outputReason,
      generated_file: state.generated ? 'ready' : 'not_ready',
      server_transfer: state.transfer,
      client_receipt: 'unknown',
    }
    recordCapacityEvent({
      generatedOutput: observation,
      restricted: isRestrictedReportFamily(family),
      traceContext,
      capacityReason: generatedError?.capacityReason,
      correlationId: context.correlationId,
      durationMs: Math.max(0, Date.now() - startedAt),
      event,
      level:
        outcome === 'failure'
          ? 'error'
          : outcome === 'success'
            ? 'info'
            : 'warn',
      metrics: {
        admission_ms: state.durations.admission,
        data_ms: state.durations.data,
        generation_ms: state.durations.generation,
        pdf_worker_ms: state.durations.pdf_worker,
        transfer_ms: state.durations.transfer,
        active_count: metrics.activeCount,
        byte_count: metrics.byteCount,
        byte_limit:
          generatedError?.details.limitKind === 'bytes'
            ? generatedError.details.limit
            : undefined,
        concurrency_limit: metrics.concurrencyLimit,
        item_count: metrics.itemCount,
        item_limit:
          generatedError?.details.limitKind === 'items'
            ? generatedError.details.limit
            : metrics.itemLimit,
        timeout_ms: metrics.timeoutMs,
        worker_memory_limit_bytes: metrics.workerMemoryLimitBytes,
      },
      operation,
      outcome,
      requestId: context.requestId,
      source: 'rest',
      statusCode,
      surface,
    })
  }

  return {
    cancelled: metrics =>
      record(
        'capacity.operation.cancelled',
        'cancelled',
        499,
        metrics,
        new GeneratedOutputError('generation_timeout', 'client_cancelled', {
          output,
        }),
      ),
    completed: metrics =>
      record('capacity.operation.completed', 'success', 200, metrics),
    failed: (error, metrics, responseStatus) => {
      if (error instanceof ClientCancelledGeneratedOutputError) {
        record(
          'capacity.operation.cancelled',
          'cancelled',
          499,
          metrics,
          new GeneratedOutputError('generation_timeout', 'client_cancelled', {
            output,
          }),
        )
        return
      }
      if (error instanceof GeneratedOutputTimeoutError) {
        record(
          'capacity.operation.failed',
          'failure',
          503,
          metrics,
          new GeneratedOutputError('generation_timeout', 'generation_timeout', {
            output,
            timeoutSeconds: error.timeoutSeconds,
          }),
        )
        return
      }
      if (isGeneratedOutputError(error)) {
        const event =
          error.status === 429
            ? 'capacity.throttled'
            : error.code === 'output_limit_exceeded'
              ? 'capacity.threshold_exceeded'
              : 'capacity.operation.failed'
        const outcome = error.status === 429 ? 'throttled' : 'failure'
        record(event, outcome, error.status, metrics, error)
        return
      }
      const candidateStatus =
        responseStatus ??
        (error && typeof error === 'object' && 'status' in error
          ? error.status
          : undefined)
      // The proxy redirects browser report requests to sign-in on denial.
      const status =
        responseStatus === 302
          ? responseStatus
          : typeof candidateStatus === 'number' &&
              candidateStatus >= 400 &&
              candidateStatus < 600
            ? candidateStatus
            : 500
      record('capacity.operation.failed', 'failure', status, metrics, error)
    },
  }
}

export function generatedOutputErrorFromTimeout(
  output: GeneratedOutputKind,
  error: GeneratedOutputTimeoutError,
): GeneratedOutputError {
  return new GeneratedOutputError(
    'generation_timeout',
    'generation_timeout',
    { output, timeoutSeconds: error.timeoutSeconds },
    { cause: error },
  )
}
