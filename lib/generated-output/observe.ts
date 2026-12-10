import { ROOT_CONTEXT, SpanStatusCode, trace } from '@opentelemetry/api'
import type { SqlServerDatabase } from '@/lib/db'
import type { RequestContext } from '@/lib/requirements/auth'
import { runWithExportActorQuota } from './actor-quota'
import {
  type GeneratedOutputAttempt,
  generatedOutputAttempts,
  getGeneratedOutputTracer,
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

export async function runObservedGeneratedOutput<T extends OutputResult>(
  db: SqlServerDatabase,
  requestContext: RequestContext,
  operation: GeneratedOutputOperation,
  requestSignal: AbortSignal | undefined,
  work: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const [family, output] = generatedOutputDefinition(operation)
  const state: GeneratedOutputState = {
    stage: 'admission',
    generated: false,
    transfer: 'not_started',
    durations: {},
  }

  const restricted = isRestrictedReportFamily(family)
  const tracer = restricted ? undefined : getGeneratedOutputTracer()
  const span = tracer?.startSpan(
    'generated_output.request',
    {
      attributes: { operation, report_family: family, output_format: output },
    },
    ROOT_CONTEXT,
  )
  const spanContext = span ? trace.setSpan(ROOT_CONTEXT, span) : undefined
  const terminal = createGeneratedOutputTerminalRecorder(
    operation,
    requestContext,
    state,
    spanContext,
  )
  const attempt: GeneratedOutputAttempt = {
    state,
    metrics: () => ({}),
    traceContext: spanContext,
  }
  const fail = (error: unknown): void => {
    if (!(error instanceof ClientCancelledGeneratedOutputError))
      span?.setStatus({ code: SpanStatusCode.ERROR })
    const metrics = attempt.metrics(error)
    terminal.failed(error, {
      ...metrics,
      byteCount: attempt.generatedBytes ?? metrics.byteCount,
    })
    span?.end()
  }
  try {
    const result = await generatedOutputAttempts.run(attempt, () =>
      runWithExportActorQuota(
        db,
        requestContext,
        output,
        requestSignal,
        work,
        restricted,
      ),
    )
    const response = result instanceof Response ? result : result.response
    if (response.status >= 400) {
      fail(
        Object.assign(new Error('Generated output was rejected'), {
          status: response.status,
        }),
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
    fail(
      requestSignal?.aborted
        ? new ClientCancelledGeneratedOutputError({ cause: error })
        : error,
    )
    throw error
  }
}
