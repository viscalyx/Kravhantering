import { channel } from 'node:diagnostics_channel'
import type {
  IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from 'node:http'
import type { LibraryReadSource } from './library-contract'
import { recordLibraryObservation } from './library-observation'

type NavigationView = 'home' | 'requirements_library'

type PendingNavigationResponses = WeakMap<
  IncomingHttpHeaders,
  { renderFailed: boolean; view: NavigationView }
>

const runtime = globalThis as typeof globalThis & {
  kravLibraryNavigationResponses?: PendingNavigationResponses
}

function navigationSource(headers: IncomingHttpHeaders): LibraryReadSource {
  const routerPrefetch = headers['next-router-prefetch']
  // Next uses value 4 for a requested navigation that also fills the cache.
  if (
    (routerPrefetch !== undefined && routerPrefetch !== '4') ||
    headers['next-router-segment-prefetch'] !== undefined ||
    headers['x-middleware-prefetch'] !== undefined ||
    headers.purpose === 'prefetch' ||
    headers['sec-purpose']?.toString().split(';')[0]?.trim() === 'prefetch'
  )
    return 'prefetch'
  return 'requested'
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
  const source = navigationSource(headers)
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
