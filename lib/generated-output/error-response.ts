import {
  type GeneratedOutputKind,
  generatedOutputErrorResponse,
  isGeneratedOutputError,
} from './errors'
import {
  ClientCancelledGeneratedOutputError,
  GeneratedOutputTimeoutError,
  generatedOutputErrorFromTimeout,
} from './operation'

export function synchronousGeneratedOutputErrorResponse(
  output: GeneratedOutputKind,
  error: unknown,
  request?: Request,
): Response | undefined {
  if (error instanceof GeneratedOutputTimeoutError) {
    return generatedOutputErrorResponse(
      generatedOutputErrorFromTimeout(output, error),
    )
  }
  if (isGeneratedOutputError(error)) {
    return generatedOutputErrorResponse(error, request)
  }
  if (error instanceof ClientCancelledGeneratedOutputError) {
    return new Response(null, {
      headers: { 'Cache-Control': 'no-store' },
      status: 499,
    })
  }
  return undefined
}
