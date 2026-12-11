import { AsyncLocalStorage } from 'node:async_hooks'
import {
  isSqlLockTimeout,
  reportSqlFailure,
  type SqlFailureContext,
  type SqlFailureReference,
} from '@/lib/http/safe-errors'
import { administrationOperationNames } from './administration-operations'
import { withGovernanceDiagnostics } from './governance-diagnostics'
import {
  governanceOperations,
  isGovernanceOperation,
} from './governance-operations'
import { importOperationNames } from './import-operations'
import {
  getOpenTelemetryEnvironment,
  isOpenTelemetryEnabled,
} from './otel-config'
import { isReviewOperation, reviewOperationNames } from './review-operations'
import type { BulkRefreshOutcome } from './specification-bulk-contract'
import {
  agreementWriteOperations,
  specificationOperations,
} from './specification-operations'
import {
  isStewardshipOperation,
  stewardshipOperationNames,
} from './stewardship-operations'

export const writeOperations = [
  'requirement.create',
  'requirement.edit',
  'requirement.submit_for_review',
  'requirement.return_to_draft',
  'requirement.publish',
  'requirement.initiate_archiving',
  'requirement.approve_archiving',
  'requirement.cancel_archiving',
  'requirement.reactivate',
  'requirement.restore_version',
  'requirement.delete_draft',
  'requirement.manage_unclassified',
  'requirement.transition_unclassified',
  'specification.save_metadata',
  ...importOperationNames,
  ...Object.values(specificationOperations),
  ...Object.values(agreementWriteOperations),
  ...stewardshipOperationNames,
  ...reviewOperationNames,
  ...administrationOperationNames,
  ...governanceOperations,
] as const

export type WriteOperation = (typeof writeOperations)[number]

type WriteSource = 'rest' | 'mcp' | 'server_page' | 'browser'
type WriteMethod =
  | 'get'
  | 'browser'
  | 'post'
  | 'put'
  | 'patch'
  | 'delete'
  | 'tool'
export const writeStages = [
  'authorization',
  'validation',
  'read',
  'write',
  'audit',
  'readback',
  'receipt',
  'refresh',
  'response',
] as const
type WriteStage = (typeof writeStages)[number]
type ResponseOutcome = 'success' | 'rejected' | 'technical_error' | 'unknown'
type RejectionReason =
  | 'specification_code_taken'
  | 'version_conflict'
  | 'import_capacity_busy'
  | 'import_quota_rejected'
  | 'import_review_stale'
  | 'import_invalid'
  | 'stale_preview'

type ImportRowPopulation = 'submitted' | 'reviewed' | 'committed'
type ImportRowCounts = Partial<Record<ImportRowPopulation, number>>

export type WriteOutcome =
  | 'not_started'
  | 'rolled_back'
  | 'committed'
  | 'unknown'

type WriteReason =
  | 'completed'
  | 'access_denied'
  | 'request_rejected'
  | 'lifecycle_rejected'
  | 'response_after_write'
  | 'operation_failed'
  | 'import_lock_timeout'
  | 'observation_incomplete'
  | RejectionReason

export interface TerminalWriteObservation {
  bulk_outcome?: 'confirmed' | 'rejected' | 'mixed' | 'unknown' | 'no_requests'
  channel: 'write-observability' | 'restricted-governance-observability'
  duration_ms: number
  environment: string
  event: 'write.attempt.completed'
  import_rows?: ImportRowCounts
  method: WriteMethod
  operation: WriteOperation
  reason: WriteReason
  refresh_outcome?: BulkRefreshOutcome
  requests_confirmed?: number
  requests_rejected?: number
  requests_sent?: number
  requests_uncertain?: number
  response_outcome: ResponseOutcome
  source: WriteSource
  stage: WriteStage
  status_code?: number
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

export type WriteOtelRecorder = (
  event: TerminalWriteObservation,
  intervals: readonly WriteStageInterval[],
  traceParent?: string | null,
) => void

const runtime = globalThis as typeof globalThis & {
  kravWriteAttemptContext?: AsyncLocalStorage<WriteAttempt>
  recordKravWriteOtel?: WriteOtelRecorder
  recordKravGovernanceWrite?: WriteOtelRecorder
}

export function emitWriteObservation(
  event: TerminalWriteObservation,
  intervals: readonly WriteStageInterval[],
  traceParent?: string | null,
): void {
  try {
    if (isGovernanceOperation(event.operation)) {
      runtime.recordKravGovernanceWrite?.(event, intervals)
      return
    }
    const { import_rows: _rows, ...journalEvent } = event
    console.info(JSON.stringify(journalEvent))
    if (isOpenTelemetryEnabled()) {
      runtime.recordKravWriteOtel?.(event, intervals, traceParent)
    }
  } catch {
    // Telemetry is independent of the operation's response.
  }
}

export function setWriteOtelRecorder(
  record: WriteOtelRecorder | undefined,
): void {
  runtime.recordKravWriteOtel = record
}

export function setGovernanceWriteRecorder(
  record: WriteOtelRecorder | undefined,
): void {
  runtime.recordKravGovernanceWrite = record
}

function getMethod(source: WriteSource, request?: Request): WriteMethod {
  if (source === 'mcp') return 'tool'
  if (source === 'browser') return 'browser'
  if (
    source === 'server_page' ||
    request?.method === 'GET' ||
    request?.method === 'HEAD'
  ) {
    return 'get'
  }
  if (request?.method === 'PUT') return 'put'
  if (request?.method === 'PATCH') return 'patch'
  if (request?.method === 'DELETE') return 'delete'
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
  private importLockTimedOut = false
  private supportReference?: WriteFailureReference
  private target?: WriteTarget
  private readonly importRows: ImportRowCounts = {}
  private finished = false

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
    if (operation.startsWith('import.')) this.rejectionReason = 'import_invalid'
    this.method = getMethod(source, request)
    this.traceParent = request?.headers.get('traceparent')
  }

  isStewardshipOperation(): boolean {
    return isStewardshipOperation(this.operation)
  }

  isAdministrationOperation(): boolean {
    return this.operation.startsWith('administration.')
  }

  isGovernanceOperation(): boolean {
    return isGovernanceOperation(this.operation)
  }

  isReviewOperation(): boolean {
    return isReviewOperation(this.operation)
  }

  setOperation(operation: WriteOperation): void {
    this.operation = operation
  }

  setImportRowCount(population: ImportRowPopulation, count: number): void {
    if (Number.isSafeInteger(count) && count >= 0) {
      this.importRows[population] = count
    }
  }

  setStage(
    stage: WriteStage,
    at = performance.timeOrigin + performance.now(),
  ): void {
    if (stage === this.stage) return
    this.endStage(at)
    this.stage = stage
    this.stageStartedAt = at
  }

  setTarget(target: WriteTarget): void {
    this.target = { ...this.target, ...target }
  }

  setExpectedRejectionReason(reason: RejectionReason): void {
    this.rejectionReason = reason
  }

  markImportLockTimeout(): void {
    this.importLockTimedOut = true
  }

  setWriteOutcome(outcome: WriteOutcome): void {
    this.writeOutcome = outcome
  }

  isPostWriteFailure(): boolean {
    return this.writeOutcome === 'committed'
  }

  reference(
    error: unknown,
    context?: SqlFailureContext,
  ): WriteFailureReference {
    if (this.supportReference) return this.supportReference
    if (this.operation.startsWith('import.') && isSqlLockTimeout(error)) {
      this.markImportLockTimeout()
    }
    const failure = reportSqlFailure(error, {
      ...context,
      operation: this.operation,
      source: this.source,
      ...(this.isGovernanceOperation() && {
        protectedContent: true,
        governance: true,
      }),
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
    if (this.finished) return
    this.finished = true
    const endedAt = performance.timeOrigin + performance.now()
    const duration = Math.max(0, Math.round(endedAt - this.startedAt))
    this.endStage(endedAt)
    const responseOutcome = this.responseOutcome(status)
    const event: TerminalWriteObservation = {
      channel: this.isGovernanceOperation()
        ? 'restricted-governance-observability'
        : 'write-observability',
      event: 'write.attempt.completed',
      duration_ms: duration,
      environment: getOpenTelemetryEnvironment(),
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
            channel: this.isGovernanceOperation()
              ? 'restricted-governance-diagnostics'
              : 'write-attempt-diagnostics',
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
      const rows = { ...this.importRows }
      if (
        this.writeOutcome === 'rolled_back' &&
        this.operation.startsWith('import.') &&
        this.operation.endsWith('.execute')
      ) {
        rows.committed = 0
      } else if (this.writeOutcome === 'unknown') {
        delete rows.committed
      }
      if (Object.keys(rows).length) event.import_rows = rows
      emitWriteObservation(event, this.intervals, this.traceParent)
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
        : this.importLockTimedOut
          ? 'import_lock_timeout'
          : 'operation_failed'
    }
    if (status === 401 || status === 403) return 'access_denied'
    if (this.rejectionReason) return this.rejectionReason
    return status === 409 && this.operation.startsWith('requirement.')
      ? 'lifecycle_rejected'
      : 'request_rejected'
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
  const context = runtime.kravWriteAttemptContext
  const run = () => context.run(attempt, invoke)
  return attempt.isGovernanceOperation()
    ? withGovernanceDiagnostics(run)
    : run()
}

export function getWriteAttempt(): WriteAttempt | undefined {
  return runtime.kravWriteAttemptContext?.getStore()
}

export function getStewardshipAttempt(): WriteAttempt | undefined {
  const attempt = getWriteAttempt()
  return attempt?.isStewardshipOperation() ? attempt : undefined
}

export function getAdministrationAttempt(): WriteAttempt | undefined {
  const attempt = getWriteAttempt()
  return attempt?.isAdministrationOperation() ? attempt : undefined
}

export function reportAdministrationSqlFailure(
  error: unknown,
  context: SqlFailureContext,
): SqlFailureReference | undefined {
  const reference = reportSqlFailure(error, context)
  if (reference) getAdministrationAttempt()?.reference(error, context)
  return reference
}

export function getGovernanceAttempt(): WriteAttempt | undefined {
  const attempt = getWriteAttempt()
  return runtime.recordKravGovernanceWrite && attempt?.isGovernanceOperation()
    ? attempt
    : undefined
}

export function getReviewAttempt(): WriteAttempt | undefined {
  const attempt = getWriteAttempt()
  return attempt?.isReviewOperation() ? attempt : undefined
}

export async function observeWriteAttempt(
  request: Request,
  operation: WriteOperation,
  invoke: () => Promise<Response>,
  timing: { startedAt?: number; validationStartedAt?: number } = {},
): Promise<Response> {
  const attempt = createWriteAttempt(
    'rest',
    operation,
    request,
    timing.startedAt,
  )
  if (timing.validationStartedAt !== undefined) {
    attempt.setStage('validation', timing.validationStartedAt)
  }
  try {
    const response = await runWithWriteAttempt(attempt, invoke)
    attempt.finish(response.status)
    return response
  } catch (error) {
    attempt.finish(500)
    throw error
  }
}
