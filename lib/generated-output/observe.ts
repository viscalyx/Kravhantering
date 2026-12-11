import { ROOT_CONTEXT, SpanStatusCode, trace } from '@opentelemetry/api'
import type { SqlServerDatabase } from '@/lib/db'
import {
  type RequestCorrelationIds,
  resolveRequestCorrelationIds,
} from '@/lib/observability/request-ids'
import type { RequestContext } from '@/lib/requirements/auth'
import { runWithExportActorQuota } from './actor-quota'
import {
  type GeneratedOutputAttempt,
  generatedOutputAttempts,
  getGeneratedOutputTracer,
  startGeneratedOutputStage,
} from './observation-context'
import {
  generatedOutputDefinition,
  isRestrictedReportFamily,
} from './observation-contract'
import {
  ClientCancelledGeneratedOutputError,
  createGeneratedOutputTerminalRecorder,
  type GeneratedOutputOperation,
  type GeneratedOutputState,
} from './operation'

type OutputResult = Response | { response: Response }

export {
  observeGeneratedOutputStage,
  setGeneratedOutputMetrics,
} from './observation-context'

// Keep the cause available for classification without adding it to the HTTP response.
const responseErrors = new WeakMap<Response, unknown>()

export function observeGeneratedOutputError<T extends Response>(
  error: unknown,
  response: T,
): T {
  if (generatedOutputAttempts.getStore()) responseErrors.set(response, error)
  return response
}

export function observeGeneratedOutputRequest<
  TRequest extends Request,
  TArgs extends unknown[],
>(
  operation: GeneratedOutputOperation,
  handler: (request: TRequest, ...args: TArgs) => Promise<Response>,
  startedAt?: number,
): (request: TRequest, ...args: TArgs) => Promise<Response> {
  return (request, ...args) =>
    observeGeneratedOutput(
      resolveRequestCorrelationIds(request.headers),
      operation,
      request.signal,
      async attempt => {
        attempt.finishPreflight = startGeneratedOutputStage(
          'admission',
          startedAt,
        )
        return handler(request, ...args)
      },
      startedAt,
    )
}

export function setGeneratedOutputRequestCorrelation(
  correlation: RequestCorrelationIds,
): void {
  const attempt = generatedOutputAttempts.getStore()
  if (attempt) {
    attempt.correlation.correlationId = correlation.correlationId
    attempt.correlation.requestId = correlation.requestId
  }
}

export async function runObservedGeneratedOutput<T extends OutputResult>(
  db: SqlServerDatabase,
  requestContext: RequestContext,
  operation: GeneratedOutputOperation,
  requestSignal: AbortSignal | undefined,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const [family, output] = generatedOutputDefinition(operation)
  const run = () =>
    runWithExportActorQuota(
      db,
      requestContext,
      output,
      requestSignal,
      work,
      isRestrictedReportFamily(family),
    )
  const attempt = generatedOutputAttempts.getStore()
  if (attempt?.operation === operation && attempt.finishPreflight) {
    // The route owns terminal recording once it identifies the population.
    setGeneratedOutputRequestCorrelation(requestContext)
    finishPreflight(attempt)
    return run()
  }
  return observeGeneratedOutput(requestContext, operation, requestSignal, run)
}

function finishPreflight(attempt: GeneratedOutputAttempt, failed?: boolean) {
  attempt.finishPreflight?.(failed)
  attempt.finishPreflight = undefined
}

async function observeGeneratedOutput<T extends OutputResult>(
  requestContext: RequestCorrelationIds,
  operation: GeneratedOutputOperation,
  requestSignal: AbortSignal | undefined,
  work: (attempt: GeneratedOutputAttempt) => Promise<T>,
  startedAt?: number,
): Promise<T> {
  const [family, output] = generatedOutputDefinition(operation)
  const state: GeneratedOutputState = {
    stage: 'admission',
    generated: false,
    transfer: 'not_started',
    durations: {},
  }

  const restricted = isRestrictedReportFamily(family)
  const tracer = getGeneratedOutputTracer(restricted)
  const span = tracer?.startSpan(
    'generated_output.request',
    {
      attributes: { operation, report_family: family, output_format: output },
      startTime: startedAt,
    },
    ROOT_CONTEXT,
  )
  const spanContext = span ? trace.setSpan(ROOT_CONTEXT, span) : undefined
  const correlation = {
    correlationId: requestContext.correlationId,
    requestId: requestContext.requestId,
  }
  const terminal = createGeneratedOutputTerminalRecorder(
    operation,
    correlation,
    state,
    spanContext,
    startedAt,
  )
  const attempt: GeneratedOutputAttempt = {
    correlation,
    operation,
    state,
    tracer,
    metrics: () => ({}),
    traceContext: spanContext,
  }
  const fail = (error: unknown, ...status: [responseStatus?: number]): void => {
    if (!(error instanceof ClientCancelledGeneratedOutputError))
      span?.setStatus({ code: SpanStatusCode.ERROR })
    const metrics = attempt.metrics(error)
    terminal.failed(
      error,
      { ...metrics, byteCount: attempt.generatedBytes ?? metrics.byteCount },
      ...status,
    )
    span?.end()
  }
  try {
    const result = await generatedOutputAttempts.run(attempt, () =>
      work(attempt),
    )
    const response = result instanceof Response ? result : result.response
    finishPreflight(attempt, response.status >= 400)
    if (response.status >= 400) {
      const error = responseErrors.get(response)
      fail(
        requestSignal?.aborted
          ? new ClientCancelledGeneratedOutputError({ cause: error })
          : error,
        response.status,
      )
      return result
    }

    const generatedBytes = attempt.generatedBytes
    if (!response.body) {
      fail(new Error('Generated output response has no body'))
      return result
    }

    state.stage = 'transfer'
    const transfer = tracer?.startSpan(
      'generated_output.transfer',
      {},
      spanContext,
    )
    const transferStarted = performance.now()
    const reader = response.body.getReader()
    let finished = false
    let sentBytes = 0
    let abort: (() => void) | undefined
    const finish = (outcome: GeneratedOutputState['transfer']): void => {
      if (finished) return
      finished = true
      if (abort) requestSignal?.removeEventListener('abort', abort)
      state.transfer = outcome
      transfer?.setAttribute('server_transfer', outcome)
      transfer?.setAttribute('byte_count', sentBytes)
      transfer?.end()
      state.durations.transfer = Math.round(performance.now() - transferStarted)
      if (outcome === 'completed') {
        terminal.completed({ ...attempt.metrics(), byteCount: generatedBytes })
        span?.end()
      } else {
        fail(
          outcome === 'cancelled'
            ? new ClientCancelledGeneratedOutputError()
            : new Error('Generated output transfer failed'),
        )
      }
    }
    const body = new ReadableStream<Uint8Array>(
      {
        start(controller) {
          abort = () => {
            finish('cancelled')
            controller.error(requestSignal?.reason)
            void reader.cancel(requestSignal?.reason).catch(() => {})
          }
          requestSignal?.addEventListener('abort', abort, { once: true })
          if (requestSignal?.aborted) abort()
        },
        async pull(controller) {
          try {
            const chunk = await reader.read()
            if (finished) return
            if (chunk.done) {
              if (
                generatedBytes !== undefined &&
                sentBytes !== generatedBytes
              ) {
                finish('failed')
                controller.error(
                  new Error(
                    'Generated output stream length differs from the completed file',
                  ),
                )
              } else {
                finish('completed')
                controller.close()
              }
              return
            }
            sentBytes += chunk.value.byteLength
            controller.enqueue(chunk.value)
          } catch (error) {
            if (finished) return
            finish(requestSignal?.aborted ? 'cancelled' : 'failed')
            controller.error(error)
          }
        },
        async cancel(reason) {
          finish('cancelled')
          await reader.cancel(reason)
        },
      },
      { highWaterMark: 0 },
    )
    const tracked = new Response(body, {
      headers: response.headers,
      status: response.status,
      statusText: response.statusText,
    })
    return (
      result instanceof Response ? tracked : { ...result, response: tracked }
    ) as T
  } catch (error) {
    finishPreflight(attempt, true)
    fail(
      requestSignal?.aborted
        ? new ClientCancelledGeneratedOutputError({ cause: error })
        : error,
    )
    throw error
  }
}
