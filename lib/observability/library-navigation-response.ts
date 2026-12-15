import { channel } from 'node:diagnostics_channel'
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from 'node:http'
import {
  libraryNavigationSource,
  libraryNavigationSourceHeader,
  recordLibraryObservation,
} from './library-observation'

type NavigationView = 'home' | 'requirements_library'

type PendingNavigationResponses = WeakMap<
  IncomingHttpHeaders,
  { renderFailed: boolean; view: NavigationView }
>

const runtime = globalThis as typeof globalThis & {
  kravLibraryNavigationResponses?: PendingNavigationResponses
}

function observeNavigationResponse(
  request: IncomingMessage,
  response: ServerResponse,
  pending: PendingNavigationResponses,
): void {
  if (request.method !== 'GET') return
  const path = request.url?.split('?', 1)[0] ?? ''
  const view: NavigationView | undefined =
    path === '/'
      ? 'home'
      : /^\/(en|sv)\/requirements\/?$/.test(path)
        ? 'requirements_library'
        : undefined
  if (!view) return

  const started = performance.now()
  const { headers } = request
  if (
    headers['next-hmr-refresh'] !== undefined ||
    headers['x-prerender-revalidate'] !== undefined
  )
    return
  const source = libraryNavigationSource(headers)
  const flightRequest = headers.rsc === '1'
  const attempt = { renderFailed: false, view }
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
    const contentType = response.getHeader('content-type')
    // Next.js retries an unsuccessful or non-Flight fetch with a document
    // navigation. A streamed Flight render error reaches the error boundary.
    const openingFailure =
      view === 'requirements_library' &&
      source === 'requested' &&
      outcome === 'technical_error' &&
      (!flightRequest ||
        (status >= 200 &&
          status < 300 &&
          typeof contentType === 'string' &&
          contentType.startsWith('text/x-component')))
    recordLibraryObservation({
      duration_ms: Math.round(performance.now() - started),
      opening_failure: openingFailure ? true : undefined,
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
      view,
    })
  }
  response.once('finish', () => complete(true))
  response.once('close', () => complete(false))
}

export function registerLibraryNavigationResponses(): void {
  if (runtime.kravLibraryNavigationResponses) return
  const pending: PendingNavigationResponses = new WeakMap()
  runtime.kravLibraryNavigationResponses = pending
  // The underlying response also finishes when Next.js serves a cached page.
  channel('http.server.request.start').subscribe(message => {
    const { request, response } = message as {
      request: IncomingMessage
      response: ServerResponse
    }
    // Next hides Flight headers from metadata. Pass only the source derived
    // from the native request, overwriting any supplied classification.
    if (
      request.method === 'GET' &&
      /^\/(en|sv)\/requirements\/[^/?]/.test(request.url ?? '')
    ) {
      request.headers[libraryNavigationSourceHeader] = libraryNavigationSource(
        request.headers,
      )
    } else {
      delete request.headers[libraryNavigationSourceHeader]
    }
    observeNavigationResponse(request, response, pending)
  })
}

export function markLibraryNavigationRenderFailure(
  headers: IncomingHttpHeaders,
  view: NavigationView,
): void {
  // Next.js supplies the native request's header object to the Node error hook.
  const attempt = runtime.kravLibraryNavigationResponses?.get(headers)
  if (attempt?.view === view) attempt.renderFailed = true
}
