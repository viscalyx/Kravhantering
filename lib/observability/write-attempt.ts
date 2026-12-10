import { AsyncLocalStorage } from 'node:async_hooks'
import {
  reportSqlFailure,
  type SqlFailureContext,
  type SqlFailureReference,
} from '@/lib/http/safe-errors'
import { isOpenTelemetryEnabled } from './otel-config'

export type WriteOperation =
  | 'requirement.publish'
  | 'requirement.cancel_archiving'
  | 'requirement.transition_unclassified'
  | 'specification.save_metadata'

type WriteSource = 'rest' | 'mcp'
type WriteMethod = 'post' | 'put' | 'patch' | 'tool'
type WriteStage =
  | 'authorization'
  | 'validation'
  | 'write'
  | 'readback'
  | 'response'
type ResponseOutcome = 'success' | 'rejected' | 'technical_error'
type RejectionReason = 'specification_code_taken'

export type WriteOutcome =
  | 'not_started'
  | 'rolled_back'
  | 'committed'
  | 'unknown'

type WriteReason =
  | 'completed'
  | 'access_denied'
  | 'request_rejected'
  | 'response_after_write'
  | 'operation_failed'
  | RejectionReason

export interface TerminalWriteObservation {
  channel: 'write-observability'
  duration_ms: number
  environment: string
  event: 'write.attempt.completed'
  method: WriteMethod
  operation: WriteOperation
  reason: WriteReason
  response_outcome: ResponseOutcome
  source: WriteSource
  stage: WriteStage
  status_code: number
  timestamp: string
  write_outcome: WriteOutcome
}

export interface WriteStageInterval {
  endedAt: number
  stage: WriteStage
  startedAt: number
}

interface WriteTarget {
  id?: number
  uniqueId?: string
  versionNumber?: number
}

type WriteFailureReference =
  | SqlFailureReference
  | (Omit<SqlFailureReference, 'code'> & { code: 'write_failure' })

type WriteOtelRecorder = (
  event: TerminalWriteObservation,
  intervals: readonly WriteStageInterval[],
  traceParent?: string | null,
) => void

const runtime = globalThis as typeof globalThis & {
  kravWriteAttemptContext?: AsyncLocalStorage<WriteAttempt>
  recordKravWriteOtel?: WriteOtelRecorder
}

export function setWriteOtelRecorder(
  record: WriteOtelRecorder | undefined,
): void {
  runtime.recordKravWriteOtel = record
}

export function getWriteObservationEnvironment(): string {
  const configured = process.env.OTEL_RESOURCE_ATTRIBUTES?.split(',')
    .map(attribute => attribute.trim())
    .find(attribute => attribute.startsWith('deployment.environment.name='))
    ?.slice('deployment.environment.name='.length)
  if (configured && /^[a-zA-Z0-9_-]{1,40}$/.test(configured)) return configured
  if (process.env.NODE_ENV === 'development') return 'development'
  if (process.env.NODE_ENV === 'test') return 'test'
  return 'unknown'
}

function getMethod(source: WriteSource, request?: Request): WriteMethod {
  if (source === 'mcp') return 'tool'
  if (request?.method === 'PUT') return 'put'
  if (request?.method === 'PATCH') return 'patch'
  return 'post'
}

export class WriteAttempt {
  private operation: WriteOperation
  private readonly source: WriteSource
  private readonly method: WriteMethod
  private readonly traceParent?: string | null
  private readonly startedAt: number
  private stage: WriteStage = 'authorization'
  private stageStartedAt: number
  private readonly intervals: WriteStageInterval[] = []
  private writeOutcome: WriteOutcome = 'not_started'
  private rejectionReason?: RejectionReason
  private supportReference?: WriteFailureReference
  private target?: WriteTarget
  private finished = false
  private excluded = false

  constructor(
    source: WriteSource,
    operation: WriteOperation,
    request?: Request,
    startedAt = performance.timeOrigin + performance.now(),
  ) {
    this.startedAt = startedAt
    this.stageStartedAt = startedAt
    this.source = source
    this.operation = operation
    this.method = getMethod(source, request)
    this.traceParent = request?.headers.get('traceparent')
  }

  setOperation(operation: WriteOperation): void {
    this.operation = operation
  }

  setStage(stage: WriteStage): void {
    if (stage === this.stage) return
    const now = performance.timeOrigin + performance.now()
    this.endStage(now)
    this.stage = stage
    this.stageStartedAt = now
  }

  setTarget(target: WriteTarget): void {
    this.target = { ...this.target, ...target }
  }

  setExpectedRejectionReason(reason: RejectionReason): void {
    this.rejectionReason = reason
  }

  setWriteOutcome(outcome: WriteOutcome): void {
    this.writeOutcome = outcome
  }

  isPostWriteFailure(): boolean {
    return (
      this.writeOutcome === 'committed' &&
      (this.stage === 'readback' || this.stage === 'response')
    )
  }

  exclude(): void {
    this.excluded = true
  }

  isExcluded(): boolean {
    return this.excluded
  }

  reference(
    error: unknown,
    context?: SqlFailureContext,
  ): WriteFailureReference {
    if (this.supportReference) return this.supportReference
    const failure = reportSqlFailure(error, {
      ...context,
      operation: this.operation,
      source: this.source,
    })
    this.supportReference = failure ?? {
      code: 'write_failure',
      correlationId: crypto.randomUUID(),
      error:
        'The operation could not be confirmed. Check saved state before repeating the operation.',
      timestamp: new Date().toISOString(),
    }
    return this.supportReference
  }

  finish(status: number): void {
    if (this.finished || this.excluded) return
    this.finished = true
    const endedAt = performance.timeOrigin + performance.now()
    const duration = Math.max(0, Math.round(endedAt - this.startedAt))
    this.endStage(endedAt)
    const responseOutcome = this.responseOutcome(status)
    const event: TerminalWriteObservation = {
      channel: 'write-observability',
      event: 'write.attempt.completed',
      duration_ms: duration,
      environment: getWriteObservationEnvironment(),
      method: this.method,
      operation: this.operation,
      reason: this.reason(responseOutcome, status),
      response_outcome: responseOutcome,
      source: this.source,
      stage: this.stage,
      status_code: status,
      timestamp: new Date(endedAt).toISOString(),
      write_outcome: this.writeOutcome,
    }
    try {
      if (this.supportReference) {
        console.error(
          JSON.stringify({
            channel: 'write-attempt-diagnostics',
            event: 'write.attempt.failed',
            correlation_id: this.supportReference.correlationId,
            timestamp: this.supportReference.timestamp,
            operation: this.operation,
            source: this.source,
            stage: this.stage,
            write_outcome: this.writeOutcome,
            target: this.target,
          }),
        )
      }
      console.info(JSON.stringify(event))
      if (isOpenTelemetryEnabled()) {
        runtime.recordKravWriteOtel?.(event, this.intervals, this.traceParent)
      }
    } catch {
      // Telemetry is independent of the operation's response.
    }
  }

  private endStage(endedAt: number): void {
    this.intervals.push({
      stage: this.stage,
      startedAt: this.stageStartedAt,
      endedAt: Math.max(this.stageStartedAt, endedAt),
    })
  }

  private responseOutcome(status: number): ResponseOutcome {
    if (status < 400) return 'success'
    if (status >= 500 || this.supportReference || this.isPostWriteFailure()) {
      return 'technical_error'
    }
    return 'rejected'
  }

  private reason(outcome: ResponseOutcome, status: number): WriteReason {
    if (outcome === 'success') return 'completed'
    if (outcome === 'technical_error') {
      return this.isPostWriteFailure()
        ? 'response_after_write'
        : 'operation_failed'
    }
    if (status === 401 || status === 403) return 'access_denied'
    return this.rejectionReason ?? 'request_rejected'
  }
}

export function createWriteAttempt(
  source: WriteSource,
  operation: WriteOperation,
  request?: Request,
  startedAt?: number,
): WriteAttempt {
  return new WriteAttempt(source, operation, request, startedAt)
}

export function runWithWriteAttempt<T>(
  attempt: WriteAttempt,
  invoke: () => T,
): T {
  runtime.kravWriteAttemptContext ??= new AsyncLocalStorage<WriteAttempt>()
  return runtime.kravWriteAttemptContext.run(attempt, invoke)
}

export function getWriteAttempt(): WriteAttempt | undefined {
  return runtime.kravWriteAttemptContext?.getStore()
}

export async function observeWriteAttempt(
  request: Request,
  operation: WriteOperation,
  invoke: () => Promise<Response>,
  startedAt?: number,
): Promise<Response> {
  const attempt = createWriteAttempt('rest', operation, request, startedAt)
  try {
    const response = await runWithWriteAttempt(attempt, invoke)
    attempt.finish(response.status)
    return response
  } catch (error) {
    attempt.finish(500)
    throw error
  }
}
