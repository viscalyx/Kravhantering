import { recordSecurityEvent } from '@/lib/auth/audit'
import { parseIngressStartedAt } from './ingress-timestamp'
import { resolveRequestCorrelationIds } from './request-ids'

export const accessOperations = [
  'logout',
  'session',
  'rest',
  'mcp_token',
] as const
export type AccessOperation = (typeof accessOperations)[number]
type AccessOutcome = 'success' | 'rejected' | 'technical_error'
export type AccessStage =
  | 'local_session'
  | 'provider_logout'
  | 'session_validation'
  | 'request_origin'
  | 'permission'
  | 'configuration'
  | 'provider_discovery'
  | 'signing_keys'
  | 'token_validation'
type AccessReason =
  | 'local_logout_failed'
  | 'logout_redirect_issued'
  | 'logout_handoff_failed'
  | 'session_valid'
  | 'session_required'
  | 'session_unavailable'
  | 'session_invalid'
  | 'expired'
  | 'origin_denied'
  | 'permission_granted'
  | 'permission_denied'
  | 'permission_unavailable'
  | 'token_accepted'
  | 'token_rejected'
  | 'configuration_failed'
  | 'discovery_failed'
  | 'signing_keys_unavailable'
  | 'token_validation_failed'

export interface AccessResult {
  blocking?: boolean
  outcome: AccessOutcome
  reason: AccessReason
  stage: AccessStage
}
export interface AccessObservation extends AccessResult {
  duration: number
  endedAt: number
  operation: AccessOperation
}
interface AccessInterval {
  endedAt: number
  stage: AccessStage
  startedAt: number
}
type AccessRecorder = (
  event: AccessObservation,
  intervals: readonly AccessInterval[],
) => void

const runtime = globalThis as typeof globalThis & {
  recordKravAccessOtel?: AccessRecorder
}

export function setAccessOtelRecorder(
  record: AccessRecorder | undefined,
): void {
  runtime.recordKravAccessOtel = record
}

export const accessIngressStartedAtHeader = 'x-kravhantering-access-started-at'

export function accessNow(): number {
  return performance.timeOrigin + performance.now()
}

export function readAccessIngressStart(request: Request): number {
  const headerValue = request.headers.get(accessIngressStartedAtHeader)
  const now = accessNow()
  return parseIngressStartedAt(headerValue, now) ?? now
}

export class AccessAttempt {
  private completed = false
  private readonly intervals: AccessInterval[] | undefined

  constructor(
    private readonly operation: AccessOperation,
    private readonly startedAt = accessNow(),
    enabled = true,
  ) {
    if (enabled && runtime.recordKravAccessOtel) this.intervals = []
  }

  async during<T>(stage: AccessStage, run: () => Promise<T>): Promise<T> {
    if (!this.intervals) return run()
    const startedAt = accessNow()
    try {
      return await run()
    } finally {
      this.intervals.push({ stage, startedAt, endedAt: accessNow() })
    }
  }

  finish(result: AccessResult): void {
    if (this.completed || !this.intervals) return
    this.completed = true
    try {
      const endedAt = accessNow()
      runtime.recordKravAccessOtel?.(
        {
          ...result,
          operation: this.operation,
          duration: endedAt - this.startedAt,
          endedAt,
        },
        this.intervals,
      )
    } catch {
      // Telemetry must never affect the access decision.
    }
  }
}

export function recordAccessDiagnostic(
  request: Request,
  operation: AccessOperation,
  result: AccessResult,
  ids = resolveRequestCorrelationIds(request.headers),
): void {
  const path = new URL(request.url).pathname
  recordSecurityEvent({
    actor: { source: operation === 'mcp_token' ? 'mcp' : 'anonymous' },
    detail: { operation, reason: result.reason, stage: result.stage },
    event: 'auth.access.observed',
    outcome: result.outcome === 'success' ? 'success' : 'failure',
    request: { path, method: request.method, requestId: ids.requestId },
  })
}

export function finishSessionCheck(
  attempt: AccessAttempt,
  result: 'valid' | 'expired' | 'invalid' | 'absent',
): void {
  const outcomes = {
    valid: { outcome: 'success', reason: 'session_valid' },
    expired: { outcome: 'rejected', reason: 'expired' },
    invalid: { outcome: 'rejected', reason: 'session_invalid' },
    absent: { outcome: 'rejected', reason: 'session_required' },
  } as const
  attempt.finish({ ...outcomes[result], stage: 'session_validation' })
}

export const unavailableSession = {
  blocking: true,
  outcome: 'technical_error',
  reason: 'session_unavailable',
  stage: 'session_validation',
} as const

export const originDenied = {
  outcome: 'rejected',
  reason: 'origin_denied',
  stage: 'request_origin',
} as const

export const requiredSession = {
  outcome: 'rejected',
  reason: 'session_required',
  stage: 'session_validation',
} as const
