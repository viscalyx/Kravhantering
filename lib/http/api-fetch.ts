/**
 * Drop-in replacement for `fetch()` used by client components for
 * **same-origin** API calls. For state-changing methods (POST/PUT/PATCH/
 * DELETE) it always sets or normalizes `X-Requested-With: XMLHttpRequest`,
 * which the server-side CSRF check (`assertSameOriginRequest`) requires. Safe
 * (GET/HEAD/OPTIONS) requests are forwarded unchanged so existing call sites
 * and tests that pass a bare init object continue to behave identically.
 */

import { dispatchAuthReauthRequired } from '@/lib/auth/client-events'
import { localizeServiceLimitResponse } from '@/lib/http/localize-service-limit-response'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

interface ApiFetchOptions {
  delivery?: undefined
  handleResponse?: boolean
}

interface DeferredApiFetchOptions {
  delivery: 'deferred'
}

type FetchLater = (
  input: string | URL,
  init: RequestInit & { activateAfter: number },
) => unknown

function buildHeaders(input: RequestInfo | URL, init?: RequestInit): Headers {
  if (!(input instanceof Request)) {
    return new Headers(init?.headers)
  }

  const headers = new Headers(input.headers)
  new Headers(init?.headers).forEach((value, key) => {
    headers.set(key, value)
  })
  return headers
}

function prepareApiMutation(
  input: RequestInfo | URL,
  init?: RequestInit,
): RequestInit {
  const headers = buildHeaders(input, init)
  const xRequestedWith = headers.get('x-requested-with')
  if (xRequestedWith?.toLowerCase() !== 'xmlhttprequest') {
    headers.set('X-Requested-With', 'XMLHttpRequest')
  }
  return { ...init, headers }
}

function requestUrl(input: RequestInfo | URL): string {
  if (input instanceof Request) return input.url
  return input.toString()
}

function isSameOriginApiRequest(
  input: RequestInfo | URL,
  baseUrl?: string,
): boolean {
  if (typeof window === 'undefined') return false

  try {
    const url = new URL(requestUrl(input), baseUrl ?? window.location.href)
    return (
      url.origin === window.location.origin && url.pathname.startsWith('/api/')
    )
  } catch {
    return false
  }
}

async function fetchApiResponse(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<Response> {
  const response =
    init === undefined ? await fetch(input) : await fetch(input, init)
  if (options?.handleResponse === false) return response

  if (response.status === 401 && isSameOriginApiRequest(input)) {
    const signal =
      init?.signal === undefined && input instanceof Request
        ? input.signal
        : init?.signal
    // A response can settle after its caller has moved to a new session.
    if (!signal?.aborted) dispatchAuthReauthRequired('api_unauthorized')
  }
  if (
    (response.status === 429 || response.status === 503) &&
    isSameOriginApiRequest(input)
  ) {
    const locale = window.location.pathname.startsWith('/sv') ? 'sv' : 'en'
    return localizeServiceLimitResponse(response, locale)
  }
  return response
}

async function sendDeferredApiMutation(
  input: string | URL,
  init: RequestInit,
): Promise<undefined> {
  const request: RequestInit = { ...init, mode: 'same-origin' }
  try {
    const fetchLater = (globalThis as { fetchLater?: FetchLater }).fetchLater
    if (typeof fetchLater === 'function') {
      fetchLater.call(globalThis, input, { ...request, activateAfter: 0 })
      return
    }
  } catch {
    // Scheduling can fail when the browser's shared deferred quota is exhausted.
  }
  await fetch(input, { ...request, keepalive: true })
}

/**
 * Queues a same-origin API mutation with a keepalive-compatible body. The
 * promise represents scheduling or a keepalive fallback, with no HTTP result.
 */
export function apiFetch(
  input: string | URL,
  init: RequestInit,
  options: DeferredApiFetchOptions,
): Promise<undefined>
export function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: ApiFetchOptions,
): Promise<Response>
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
  options?: ApiFetchOptions | DeferredApiFetchOptions,
): Promise<Response | undefined> {
  const method = (
    init?.method ?? (input instanceof Request ? input.method : 'GET')
  ).toUpperCase()

  const isSafeMethod = SAFE_METHODS.has(method)
  if (options?.delivery === 'deferred') {
    if (
      input instanceof Request ||
      isSafeMethod ||
      !isSameOriginApiRequest(input, globalThis.document?.baseURI)
    ) {
      throw new TypeError(
        'Deferred delivery requires a same-origin API mutation',
      )
    }
    return sendDeferredApiMutation(input, prepareApiMutation(input, init))
  }

  if (isSafeMethod) {
    if (input instanceof Request && init !== undefined) {
      const requestOptions =
        init.headers === undefined
          ? init
          : { ...init, headers: buildHeaders(input, init) }
      return fetchApiResponse(
        new Request(input, requestOptions),
        undefined,
        options,
      )
    }
    return fetchApiResponse(input, init, options)
  }

  return fetchApiResponse(input, prepareApiMutation(input, init), options)
}
