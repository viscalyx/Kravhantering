import { channel } from 'node:diagnostics_channel'
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from 'node:http'
import type { LibraryReadSource } from './library-contract'
import { recordLibraryObservation } from './library-observation'

type PendingHomeResponses = WeakMap<
  IncomingHttpHeaders,
  { renderFailed: boolean }
>

const runtime = globalThis as typeof globalThis & {
  kravLibraryHomeResponses?: PendingHomeResponses
}

function observeHomeResponse(
  request: IncomingMessage,
  response: ServerResponse,
  pending: PendingHomeResponses,
): void {
  if (request.method !== 'GET' || request.url?.split('?', 1)[0] !== '/') return

  const started = performance.now()
  const { headers } = request
  const source: LibraryReadSource =
    headers['next-router-prefetch'] !== undefined ||
    headers['next-router-segment-prefetch'] !== undefined
      ? 'prefetch'
      : 'requested'
  const attempt = { renderFailed: false }
  pending.set(headers, attempt)

  const complete = (finished: boolean) => {
    if (!pending.delete(headers)) return
    const status = response.statusCode
    const location = response.getHeader('location')
    const loginRedirect =
      status >= 300 &&
      status < 400 &&
      typeof location === 'string' &&
      URL.parse(location, 'http://localhost')?.pathname === '/api/auth/login'
    const outcome = !finished
      ? 'aborted'
      : attempt.renderFailed || status >= 500
        ? 'technical_error'
        : status >= 400 || loginRedirect
          ? 'rejected'
          : 'success'
    recordLibraryObservation({
      duration_ms: Math.round(performance.now() - started),
      operation: 'navigation',
      outcome,
      population: 'server',
      reason:
        outcome === 'success'
          ? 'completed'
          : outcome === 'aborted'
            ? 'canceled'
            : attempt.renderFailed
              ? 'render_failed'
              : 'unavailable',
      source,
      view: 'home',
    })
  }
  response.once('finish', () => complete(true))
  response.once('close', () => complete(false))
}

export function registerLibraryHomeResponses(): void {
  if (runtime.kravLibraryHomeResponses) return
  const pending: PendingHomeResponses = new WeakMap()
  runtime.kravLibraryHomeResponses = pending
  // The underlying response also finishes when Next.js serves a cached page.
  channel('http.server.request.start').subscribe(message => {
    const { request, response } = message as {
      request: IncomingMessage
      response: ServerResponse
    }
    observeHomeResponse(request, response, pending)
  })
}

export function markLibraryHomeRenderFailure(
  headers: IncomingHttpHeaders,
): void {
  // Next.js supplies the native request's header object to the Node error hook.
  const attempt = runtime.kravLibraryHomeResponses?.get(headers)
  if (attempt) attempt.renderFailed = true
}
