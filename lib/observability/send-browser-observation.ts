import { apiFetch, prepareApiMutation } from '@/lib/http/api-fetch'

type DeferredRequest = (
  url: string,
  init: RequestInit & { activateAfter: number },
) => unknown

export function sendBrowserObservation(
  url: string,
  init: Omit<RequestInit, 'method'>,
): void {
  const post = { ...init, method: 'POST' }
  try {
    const deferred = (globalThis as { fetchLater?: DeferredRequest }).fetchLater
    if (typeof deferred === 'function') {
      deferred.call(globalThis, url, {
        ...prepareApiMutation(url, post),
        activateAfter: 0,
      })
      return
    }
  } catch {
    // The deferred request quota is shared with other features.
  }
  void Promise.resolve()
    .then(() =>
      apiFetch(url, { ...post, keepalive: true }, { handleResponse: false }),
    )
    .catch(() => undefined)
}
