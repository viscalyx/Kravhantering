import { AsyncLocalStorage } from 'node:async_hooks'
import {
  type Context,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import type { GeneratedOutputStage } from './observation-contract'
import type {
  GeneratedOutputState,
  GeneratedOutputTerminalMetrics,
} from './operation'

export interface GeneratedOutputAttempt {
  generatedBytes?: number
  metrics: (error?: unknown) => GeneratedOutputTerminalMetrics
  state: GeneratedOutputState
  traceContext?: Context
}

export const generatedOutputAttempts =
  new AsyncLocalStorage<GeneratedOutputAttempt>()
const runtime = globalThis as typeof globalThis & {
  kravGeneratedOutputTracer?: Tracer
}

export function setGeneratedOutputTracer(tracer: Tracer | undefined): void {
  runtime.kravGeneratedOutputTracer = tracer
}

export function getGeneratedOutputTracer(): Tracer | undefined {
  return runtime.kravGeneratedOutputTracer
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

export async function observeGeneratedOutputStage<T>(
  stage: GeneratedOutputStage,
  work: () => Promise<T>,
): Promise<T> {
  const attempt = generatedOutputAttempts.getStore()
  if (!attempt) return work()
  const start = performance.now()
  const previousContext = attempt.traceContext
  const span =
    previousContext &&
    getGeneratedOutputTracer()?.startSpan(
      `generated_output.${stage}`,
      {},
      previousContext,
    )
  const previousStage = attempt.state.stage
  if (span && previousContext)
    attempt.traceContext = trace.setSpan(previousContext, span)
  attempt.state.stage = stage
  try {
    const result = await work()
    attempt.state.stage = previousStage
    return result
  } catch (error) {
    span?.setStatus({ code: SpanStatusCode.ERROR })
    throw error
  } finally {
    attempt.state.durations[stage] =
      (attempt.state.durations[stage] ?? 0) +
      Math.round(performance.now() - start)
    attempt.traceContext = previousContext
    span?.end()
  }
}
