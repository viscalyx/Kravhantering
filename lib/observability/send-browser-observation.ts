type DeferredRequest = (
  url: string,
  init: RequestInit & { activateAfter: number },
) => unknown

export function sendBrowserObservation(url: string, init: RequestInit): void {
  try {
    const deferred = (globalThis as { fetchLater?: DeferredRequest }).fetchLater
    if (typeof deferred === 'function') {
      deferred.call(globalThis, url, { ...init, activateAfter: 0 })
      return
    }
  } catch {
    // The deferred request quota is shared with other features.
  }
  void Promise.resolve()
    .then(() => fetch(url, { ...init, keepalive: true }))
    .catch(() => undefined)
}
