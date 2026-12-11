import { AsyncLocalStorage } from 'node:async_hooks'
import { ErrorCode, McpError } from '@modelcontextprotocol/sdk/types.js'
import { isSqlLockTimeout } from '@/lib/http/safe-errors'
import type { McpToolName } from '@/lib/mcp/tool-names'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import type { RequirementsService } from '@/lib/requirements/service'

export const toolOutcomes = [
  'success',
  'rejected',
  'technical_error',
  'timeout',
  'cancelled',
] as const
type ToolOutcome = (typeof toolOutcomes)[number]

type Stage = 'validation' | 'execution' | 'service' | 'result'
type Interval = {
  stage: Stage
  startedAt: number
  endedAt: number
  operation?: keyof RequirementsService
}

export interface McpToolObservation {
  endedAt: number
  intervals: readonly Interval[]
  outcome: ToolOutcome
  stage: Stage
  startedAt: number
  tool: McpToolName
  transportStartedAt: number | undefined
}

const runtime = globalThis as typeof globalThis & {
  recordKravMcpTool?: (observation: McpToolObservation) => void
}
const scope = new AsyncLocalStorage<McpToolAttempt>()

export function setMcpToolRecorder(
  record: typeof runtime.recordKravMcpTool,
): void {
  runtime.recordKravMcpTool = record
}

export function hasMcpToolRecorder(): boolean {
  return runtime.recordKravMcpTool !== undefined
}

export function getMcpToolAttempt(): McpToolAttempt | undefined {
  return scope.getStore()
}

export function runWithMcpToolAttempt<T>(
  attempt: McpToolAttempt | undefined,
  run: () => T,
): T {
  return attempt ? scope.run(attempt, run) : run()
}

export function mcpObservationTime(): number {
  return performance.timeOrigin + performance.now()
}

function timeout(error: unknown): boolean {
  if (isSqlLockTimeout(error)) return true
  if (error instanceof McpError && error.code === ErrorCode.RequestTimeout)
    return true
  const seen = new Set<object>()
  for (
    let current = error;
    current && typeof current === 'object' && !seen.has(current);
  ) {
    seen.add(current)
    const value = current as Record<string, unknown>
    if (value.name === 'TimeoutError' || value.code === 'ETIMEOUT') return true
    current = value.driverError ?? value.cause
  }
  return false
}

export class McpToolAttempt {
  private readonly startedAt = mcpObservationTime()
  private readonly intervals: Interval[] = []
  private stage: Exclude<Stage, 'service'> = 'validation'
  private stageStartedAt = this.startedAt
  private activeService?: Omit<Interval, 'endedAt'>
  private failure?: Pick<McpToolObservation, 'outcome' | 'stage'>
  private finished = false
  private readonly cleanup: (() => void)[] = []

  constructor(
    private readonly tool: McpToolName,
    readonly id: string | number,
    private readonly transportStartedAt?: number,
  ) {}

  trackCancellation(signal: AbortSignal): void {
    if (this.finished) return
    const onAbort = () =>
      this.finish(
        timeout(signal.reason) ? 'timeout' : 'cancelled',
        this.activeService?.stage ?? this.stage,
      )
    if (signal.aborted) {
      onAbort()
      return
    }
    signal.addEventListener('abort', onAbort, { once: true })
    this.cleanup.push(() => signal.removeEventListener('abort', onAbort))
  }

  private phase(stage: McpToolAttempt['stage']) {
    if (this.finished || this.stage === stage) return
    const endedAt = mcpObservationTime()
    this.intervals.push({
      stage: this.stage,
      startedAt: this.stageStartedAt,
      endedAt,
    })
    this.stage = stage
    this.stageStartedAt = endedAt
  }

  async runHandler<T>(signal: AbortSignal, work: () => T): Promise<Awaited<T>> {
    this.phase('execution')
    this.trackCancellation(signal)
    try {
      return await work()
    } catch (error) {
      this.recordFailure(error)
      throw error
    } finally {
      this.phase('result')
    }
  }

  async runService<T>(
    operation: keyof RequirementsService,
    work: () => T,
  ): Promise<Awaited<T>> {
    if (this.finished) return await work()
    const interval = {
      stage: 'service',
      operation,
      startedAt: mcpObservationTime(),
    } as const
    this.activeService = interval
    try {
      return await work()
    } catch (error) {
      this.recordFailure(error, 'service')
      throw error
    } finally {
      if (!this.finished) {
        this.intervals.push({ ...interval, endedAt: mcpObservationTime() })
      }
      this.activeService = undefined
    }
  }

  recordFailure(error: unknown, stage: Stage = this.stage): void {
    this.failure ??= {
      outcome: timeout(error)
        ? 'timeout'
        : isRequirementsServiceError(error) && error.status < 500
          ? 'rejected'
          : 'technical_error',
      stage,
    }
  }

  rejectResult(): void {
    this.failure = { outcome: 'rejected', stage: 'result' }
  }

  finishResult(isError: boolean, protocolError?: number): void {
    if (protocolError !== undefined) {
      this.finish(
        protocolError === ErrorCode.RequestTimeout
          ? 'timeout'
          : protocolError === ErrorCode.InvalidParams
            ? 'rejected'
            : 'technical_error',
        this.stage,
      )
      return
    }
    if (this.failure && (isError || this.failure.stage === 'result')) {
      this.finish(this.failure.outcome, this.failure.stage)
      return
    }
    if (isError) {
      this.finish(
        this.stage === 'validation' ? 'rejected' : 'technical_error',
        this.stage,
      )
      return
    }
    const durations = {
      validation: 0,
      execution: 0,
      service: 0,
      result: mcpObservationTime() - this.stageStartedAt,
    }
    for (const interval of this.intervals) {
      durations[interval.stage] += interval.endedAt - interval.startedAt
    }
    durations.execution -= durations.service
    let longest = this.stage as Stage
    for (const stage of ['validation', 'execution', 'service'] as const) {
      if (durations[stage] > durations[longest]) longest = stage
    }
    this.finish('success', longest)
  }

  private finish(outcome: ToolOutcome, stage: Stage) {
    if (this.finished) return
    this.finished = true
    const endedAt = mcpObservationTime()
    for (const release of this.cleanup) release()
    if (this.activeService)
      this.intervals.push({ ...this.activeService, endedAt })
    this.intervals.push({
      stage: this.stage,
      startedAt: this.stageStartedAt,
      endedAt,
    })
    try {
      runtime.recordKravMcpTool?.({
        tool: this.tool,
        outcome,
        stage,
        startedAt: this.startedAt,
        endedAt,
        transportStartedAt: this.transportStartedAt,
        intervals: this.intervals,
      })
    } catch {
      // Telemetry must preserve the MCP result.
    }
  }
}
