import { AsyncLocalStorage } from 'node:async_hooks'
import {
  type Context,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import type { RequestCorrelationIds } from '@/lib/observability/request-ids'
import type {
  GeneratedOutputOperation,
  GeneratedOutputStage,
} from './observation-contract'
import type {
  GeneratedOutputState,
  GeneratedOutputTerminalMetrics,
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

export function getGeneratedOutputTracer(
  restricted: boolean,
): Tracer | undefined {
  return restricted
    ? runtime.kravPrivateGeneratedOutputTracer
    : runtime.kravGeneratedOutputTracer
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
