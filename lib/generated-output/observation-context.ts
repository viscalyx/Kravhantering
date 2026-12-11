import { AsyncLocalStorage } from 'node:async_hooks'
import {
  type Context,
  ROOT_CONTEXT,
  type Span,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import type { RequestCorrelationIds } from '@/lib/observability/request-ids'
import {
  type GeneratedOutputOperation,
  type GeneratedOutputStage,
  generatedOutputDefinition,
  isRestrictedReportFamily,
} from './observation-contract'
import {
  createGeneratedOutputTerminalRecorder,
  type GeneratedOutputState,
  type GeneratedOutputTerminalMetrics,
  type GeneratedOutputTerminalRecorder,
} from './operation'

export interface GeneratedOutputAttempt {
  correlation: RequestCorrelationIds
  finishPreflight?: (failed?: boolean) => void
  generatedBytes?: number
  metrics: (error?: unknown) => GeneratedOutputTerminalMetrics
  operation: GeneratedOutputOperation
  state: GeneratedOutputState
  traceContext?: Context
  tracer?: Tracer
}

interface GeneratedOutputAttemptHandle {
  attempt: GeneratedOutputAttempt
  span: Span | undefined
  terminal: GeneratedOutputTerminalRecorder
}

export const generatedOutputAttempts =
  new AsyncLocalStorage<GeneratedOutputAttempt>()
const runtime = globalThis as typeof globalThis & {
  kravGeneratedOutputTracer?: Tracer
  kravPrivateGeneratedOutputTracer?: Tracer
}

export function setGeneratedOutputTracer(tracer: Tracer | undefined): void {
  runtime.kravGeneratedOutputTracer = tracer
}

export function setPrivateGeneratedOutputTracer(
  tracer: Tracer | undefined,
): void {
  runtime.kravPrivateGeneratedOutputTracer = tracer
}

function getGeneratedOutputTracer(restricted: boolean): Tracer | undefined {
  return restricted
    ? runtime.kravPrivateGeneratedOutputTracer
    : runtime.kravGeneratedOutputTracer
}

export function createGeneratedOutputAttempt(
  requestContext: RequestCorrelationIds,
  operation: GeneratedOutputOperation,
  startedAt?: number,
): GeneratedOutputAttemptHandle {
  const [family, output] = generatedOutputDefinition(operation)
  const state: GeneratedOutputState = {
    stage: 'admission',
    generated: false,
    transfer: 'not_started',
    durations: {},
  }
  const tracer = getGeneratedOutputTracer(isRestrictedReportFamily(family))
  const span = tracer?.startSpan(
    'generated_output.request',
    {
      attributes: { operation, report_family: family, output_format: output },
      startTime: startedAt,
    },
    ROOT_CONTEXT,
  )
  const traceContext = span ? trace.setSpan(ROOT_CONTEXT, span) : undefined
  const { correlationId, requestId } = requestContext
  const correlation = { correlationId, requestId }
  const terminal = createGeneratedOutputTerminalRecorder(
    operation,
    correlation,
    state,
    traceContext,
    startedAt,
  )
  const attempt: GeneratedOutputAttempt = {
    correlation,
    operation,
    state,
    tracer,
    metrics: () => ({}),
    traceContext,
  }
  return { attempt, span, terminal }
}

export function setGeneratedOutputMetrics(
  metrics: GeneratedOutputAttempt['metrics'],
): void {
  const attempt = generatedOutputAttempts.getStore()
  if (attempt) attempt.metrics = metrics
}

export function markGeneratedOutputFileReady(byteCount: number): void {
  const attempt = generatedOutputAttempts.getStore()
  if (attempt) {
    attempt.state.generated = true
    attempt.generatedBytes = byteCount
  }
}

export function startGeneratedOutputStage(
  stage: GeneratedOutputStage,
  startedAt?: number,
): (failed?: boolean) => void {
  const attempt = generatedOutputAttempts.getStore()
  if (!attempt) return () => {}
  const start = performance.now()
  const elapsed =
    startedAt === undefined ? 0 : Math.max(0, Date.now() - startedAt)
  const previousContext = attempt.traceContext
  const span =
    previousContext &&
    attempt.tracer?.startSpan(
      `generated_output.${stage}`,
      { startTime: startedAt },
      previousContext,
    )
  const previousStage = attempt.state.stage
  if (span && previousContext)
    attempt.traceContext = trace.setSpan(previousContext, span)
  attempt.state.stage = stage
  return (failed = false) => {
    if (failed) {
      span?.setStatus({ code: SpanStatusCode.ERROR })
    } else {
      attempt.state.stage = previousStage
    }
    attempt.state.durations[stage] =
      (attempt.state.durations[stage] ?? 0) +
      Math.round(elapsed + performance.now() - start)
    attempt.traceContext = previousContext
    span?.end()
  }
}

export async function observeGeneratedOutputStage<T>(
  stage: GeneratedOutputStage,
  work: () => Promise<T>,
): Promise<T> {
  const finish = startGeneratedOutputStage(stage)
  try {
    const result = await work()
    finish()
    return result
  } catch (error) {
    finish(true)
    throw error
  }
}

type InterleavedStage = Extract<GeneratedOutputStage, 'data' | 'generation'>

interface StageTotal {
  duration: number
  lastActiveAt: number
  resumedAt: number
  span?: Span
}

interface GeneratedOutputStageTotals {
  finish: () => void
  measure: <T>(stage: InterleavedStage, work: () => Promise<T>) => Promise<T>
}

// CSV traversal waits for each write before reading more. Time the active work
// separately and keep one span per stage even for the largest bounded export.
export function createGeneratedOutputStageTotals(): GeneratedOutputStageTotals {
  const attempt = generatedOutputAttempts.getStore()
  const traceContext = attempt?.traceContext
  const totals = new Map<InterleavedStage, StageTotal>()
  let active: StageTotal | undefined
  let failureStage: InterleavedStage | undefined

  const pause = (total: StageTotal, now: number): void => {
    total.duration += now - total.resumedAt
    total.lastActiveAt = now
  }

  return {
    async measure<T>(
      stage: InterleavedStage,
      work: () => Promise<T>,
    ): Promise<T> {
      if (!attempt) return work()
      const started = performance.now()
      const previous = active
      if (previous) pause(previous, started)

      let total = totals.get(stage)
      if (!total) {
        total = {
          duration: 0,
          lastActiveAt: started,
          resumedAt: started,
          span: traceContext
            ? attempt.tracer?.startSpan(
                `generated_output.${stage}`,
                { startTime: performance.timeOrigin + started },
                traceContext,
              )
            : undefined,
        }
        totals.set(stage, total)
      }
      active = total
      total.resumedAt = started

      try {
        return await work()
      } catch (error) {
        // A write error also unwinds the waiting source traversal.
        failureStage ??= stage
        throw error
      } finally {
        const stopped = performance.now()
        pause(total, stopped)
        active = previous
        if (previous) previous.resumedAt = stopped
      }
    },
    finish(): void {
      if (!attempt) return
      if (failureStage) attempt.state.stage = failureStage
      for (const [stage, total] of totals) {
        const duration = Math.round(total.duration)
        attempt.state.durations[stage] = duration
        total.span?.setAttribute('active_duration_ms', duration)
        if (stage === failureStage)
          total.span?.setStatus({ code: SpanStatusCode.ERROR })
        total.span?.end(performance.timeOrigin + total.lastActiveAt)
      }
    },
  }
}
