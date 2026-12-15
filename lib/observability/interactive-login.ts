export const loginOutcomes = [
  'allowed',
  'denied',
  'technical_error',
  'provider_rejected',
  'no_callback',
  'no_access_decision',
] as const

export type LoginOutcome = (typeof loginOutcomes)[number]
export type LoginMfa = 'unknown' | 'no_challenge'

export interface LoginObservation {
  accessMs?: number
  callbackMs?: number
  durationMs?: number
  exchangeMs?: number
  loginMs?: number
  mfa?: LoginMfa
  outcome: LoginOutcome
  providerMs?: number
  sessionSaveMs?: number
}

type Recorder = (observation: LoginObservation) => void
const runtime = globalThis as typeof globalThis & {
  kravInteractiveLoginRecorder?: Recorder
  kravInteractiveLoginLoss?: number
}

export function setLoginRecorder(recorder: Recorder | undefined): void {
  runtime.kravInteractiveLoginRecorder = recorder
}

export function hasLoginRecorder(): boolean {
  return runtime.kravInteractiveLoginRecorder !== undefined
}

export function recordLoginObservation(observation: LoginObservation): void {
  try {
    runtime.kravInteractiveLoginRecorder?.(observation)
  } catch {
    markLoginObservationLoss()
  }
}

export function markLoginObservationLoss(): void {
  runtime.kravInteractiveLoginLoss = Date.now()
}

export function lastLoginObservationLoss(): number {
  return runtime.kravInteractiveLoginLoss ?? 0
}

export function verifiedMfaChallenge(
  claims: Record<string, unknown>,
): LoginMfa {
  return claims.kravhantering_mfa_challenge === 'none'
    ? 'no_challenge'
    : 'unknown'
}
