export const hsaLookupOutcomes = [
  'hit',
  'not_found',
  'authentication_error',
  'timeout',
  'technical_error',
  'unknown_failure',
] as const

export const hsaLocalOutcomes = [
  'local_reuse',
  'quota_rejected',
  'quota_coordination_error',
  'local_read_error',
  'configuration_error',
] as const

export type HsaLookupOutcome = (typeof hsaLookupOutcomes)[number]
type HsaLocalOutcome = (typeof hsaLocalOutcomes)[number]
type HsaStage =
  | 'quota'
  | 'local_read'
  | 'configuration'
  | 'authentication'
  | 'lookup'

export type HsaTerminalObservation = {
  endedAt: number
  startedAt: number
  stage: HsaStage
} & (
  | { operation: 'external_lookup'; outcome: HsaLookupOutcome }
  | { operation: 'local_verification'; outcome: HsaLocalOutcome }
)

interface HsaInterval {
  endedAt: number
  stage: HsaStage
  startedAt: number
}

type HsaRecorder = (
  event: HsaTerminalObservation,
  intervals: readonly HsaInterval[],
) => string | undefined

const runtime = globalThis as typeof globalThis & {
  recordKravHsaVerification?: HsaRecorder
}

export function setHsaVerificationRecorder(
  record: HsaRecorder | undefined,
): void {
  runtime.recordKravHsaVerification = record
}

export function hsaObservationTime(): number {
  return performance.timeOrigin + performance.now()
}

export class HsaVerificationAttempt {
  private readonly startedAt = hsaObservationTime()
  private readonly intervals: HsaInterval[] | undefined =
    runtime.recordKravHsaVerification ? [] : undefined
  private completed = false

  async during<T>(stage: HsaStage, run: () => Promise<T>): Promise<T> {
    const startedAt = hsaObservationTime()
    try {
      return await run()
    } finally {
      this.stageSince(stage, startedAt)
    }
  }

  stageSince(stage: HsaStage, startedAt: number): void {
    this.intervals?.push({ stage, startedAt, endedAt: hsaObservationTime() })
  }

  finishLocal(outcome: HsaLocalOutcome, stage: HsaStage): void {
    this.finish({
      operation: 'local_verification',
      outcome,
      stage,
      startedAt: this.startedAt,
      endedAt: hsaObservationTime(),
    })
  }

  finishLookup(
    outcome: HsaLookupOutcome,
    stage: HsaStage,
    startedAt: number,
    correlationId?: string,
  ): void {
    const endedAt = hsaObservationTime()
    const traceId = this.finish({
      operation: 'external_lookup',
      outcome,
      stage,
      startedAt,
      endedAt,
    })
    try {
      console.info(
        JSON.stringify({
          event: 'hsa_app_lookup_completed',
          ts: new Date(endedAt).toISOString(),
          ...(correlationId && { correlation_id: correlationId }),
          ...(traceId && { trace_id: traceId }),
          duration_ms: Math.round(endedAt - startedAt),
          outcome,
          stage,
        }),
      )
    } catch {
      // Diagnostics must not change the result of the lookup.
    }
  }

  private finish(event: HsaTerminalObservation): string | undefined {
    if (this.completed) return
    this.completed = true
    try {
      return runtime.recordKravHsaVerification?.(event, this.intervals ?? [])
    } catch {
      // Receivers and instrumentation do not decide whether verification works.
      return undefined
    }
  }
}
