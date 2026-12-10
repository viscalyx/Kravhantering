import { useEffect, useRef } from 'react'
import {
  type LibraryBrowserOutcome,
  type LibraryView,
  libraryView,
} from './library-contract'

type DeferredRequest = (
  url: string,
  init: RequestInit & { activateAfter: number },
) => unknown

export function sendLibraryObservation(
  view: LibraryView,
  outcome: LibraryBrowserOutcome,
  startedAt?: number,
  afterOpening?: true,
) {
  const url = '/api/telemetry/library'
  const init = {
    body: JSON.stringify({
      afterOpening,
      durationMs:
        startedAt === undefined
          ? undefined
          : Math.min(
              600_000,
              Math.max(0, Math.round(performance.now() - startedAt)),
            ),
      outcome,
      view,
    }),
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
    method: 'POST',
  }
  // Queue a small report without waiting for a response, including on navigation.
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

interface ViewAttempt {
  key: unknown
  mounted: boolean
  outcome?: LibraryBrowserOutcome
  startedAt: number
  view: LibraryView
}

const activeViews = new Map<LibraryView, ViewAttempt>()

function complete(attempt: ViewAttempt, outcome: LibraryBrowserOutcome) {
  if (attempt.outcome) return
  attempt.outcome = outcome
  sendLibraryObservation(attempt.view, outcome, attempt.startedAt)
}

export function useLibraryViewObservation(
  view: LibraryView | undefined,
  key: unknown,
  outcome?: LibraryBrowserOutcome,
  startedAt?: number,
) {
  const attemptRef = useRef<ViewAttempt | null>(null)
  useEffect(() => {
    if (!view) return
    const existing = attemptRef.current
    const attempt =
      existing && existing.key === key && existing.view === view
        ? existing
        : {
            key,
            view,
            startedAt: startedAt ?? performance.now(),
            mounted: true,
          }
    attempt.mounted = true
    attemptRef.current = attempt
    activeViews.set(view, attempt)
    const pageHidden = () => complete(attempt, 'aborted')
    window.addEventListener('pagehide', pageHidden)
    return () => {
      window.removeEventListener('pagehide', pageHidden)
      attempt.mounted = false
      // Strict Mode remounts effects synchronously. A real close or change
      // leaves this attempt unmounted when the microtask runs.
      queueMicrotask(() => {
        if (attempt.mounted) return
        complete(attempt, 'aborted')
        if (activeViews.get(view) === attempt) activeViews.delete(view)
      })
    }
  }, [key, startedAt, view])

  useEffect(() => {
    const attempt = attemptRef.current
    if (view && attempt && attempt.key === key && outcome) {
      complete(attempt, outcome)
    }
  }, [key, outcome, view])
}

export function useLibraryRenderError(
  pathname: string | null,
  error: Error & { digest?: string },
) {
  const reported = useRef<Error | undefined>(undefined)
  useEffect(() => {
    const view = pathname && libraryView(pathname)
    // Next server errors carry a digest. Browser rendering remains unknown.
    if (!view || error.digest || reported.current === error) return
    reported.current = error
    const detail =
      view === 'requirements_library'
        ? activeViews.get('requirement_detail')
        : undefined
    const attempt = detail && !detail.outcome ? detail : activeViews.get(view)
    if (attempt && !attempt.outcome) complete(attempt, 'render_error')
    else
      sendLibraryObservation(
        view,
        'render_error',
        undefined,
        attempt?.outcome ? true : undefined,
      )
  }, [error, pathname])
}
