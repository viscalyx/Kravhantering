import type { AiRunType } from '@/lib/ai/run-contracts'
import { isRequirementsServiceError } from '@/lib/requirements/errors'

const runtime = globalThis as typeof globalThis & {
  recordKravAiControl?: (observation: Readonly<AiControlObservation>) => void
}

type AiControlContext =
  | { control: 'automatic_health' | 'profile_resolution'; runType: AiRunType }
  | { control: 'model_verification' | 'manual_health' | 'safety_probe' }

type AiControlOutcome = 'success' | 'rejected' | 'technical_error' | 'cancelled'
type AiProfileImpact = 'none' | 'blocked' | 'unknown'

export type AiControlObservation = AiControlContext & {
  activeProfileImpact: AiProfileImpact
  durationMs: number
  observedAt: number
  outcome: AiControlOutcome
  result:
    | 'passed'
    | 'incompatible'
    | 'failed'
    | 'cancelled'
    | 'healthy'
    | 'unhealthy'
    | 'available'
    | 'unconfigured'
    | 'suspended'
    | 'blocked'
    | 'expected_block'
    | 'unexpected_allow'
}

export function setAiControlRecorder(
  record: typeof runtime.recordKravAiControl,
): void {
  runtime.recordKravAiControl = record
}

export function recordAiControl(
  context: AiControlContext,
  result: Pick<
    AiControlObservation,
    'outcome' | 'result' | 'activeProfileImpact'
  >,
  started: number,
): void {
  try {
    runtime.recordKravAiControl?.({
      ...context,
      ...result,
      durationMs: Math.max(0, performance.now() - started),
      observedAt: Date.now(),
    })
  } catch {
    // A receiver failure cannot change a control result.
  }
}

type AiControlFailure =
  | { readonly outcome: 'cancelled'; readonly result: 'cancelled' }
  | { readonly outcome: 'rejected'; readonly result: 'failed' }
  | { readonly outcome: 'technical_error'; readonly result: 'failed' }

export function aiControlFailure(
  error: unknown,
  aborted: boolean,
): AiControlFailure {
  if (aborted) return { outcome: 'cancelled', result: 'cancelled' } as const
  // A rejected request has already been classified by the control's service.
  if (isRequirementsServiceError(error) && error.status < 500) {
    return { outcome: 'rejected', result: 'failed' } as const
  }
  return { outcome: 'technical_error', result: 'failed' } as const
}
