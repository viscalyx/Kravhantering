import { useCallback, useEffect, useRef, useState } from 'react'
import {
  type LibraryBrowserOutcome,
  type LibraryBrowserReport,
  type LibraryView,
  libraryReleaseWindowKey,
  libraryView,
} from './library-contract'

import { sendBrowserObservation } from './send-browser-observation'

export function sendLibraryObservation(
  view: LibraryView,
  outcome: LibraryBrowserOutcome,
  startedAt?: number,
  afterOpening?: true,
): void {
  const url = '/api/telemetry/library'
  const report: LibraryBrowserReport = {
    afterOpening,
    durationMs:
      startedAt === undefined
        ? undefined
        : Math.min(
            600_000,
            Math.max(0, Math.round(performance.now() - startedAt)),
          ),
    outcome,
    releaseProof: (window as Window & { [libraryReleaseWindowKey]?: string })[
      libraryReleaseWindowKey
    ],
    view,
  }
  const init = {
    body: JSON.stringify(report),
    headers: { 'Content-Type': 'application/json' },
  }
  sendBrowserObservation(url, init)
}

interface ViewAttempt {
  outcome?: LibraryBrowserOutcome
  settledWithoutReport?: true
  startedAt: number
  view: LibraryView
}

interface MountedViewAttempt extends ViewAttempt {
  key: unknown
  mounted: boolean
}

interface RoutedDetailAttempt extends MountedViewAttempt {
  destination: string
  origin: string
}

export interface InlineDetailOpening {
  finish: (outcome: LibraryBrowserOutcome) => void
}

interface InlineDetailAttempt extends ViewAttempt, InlineDetailOpening {
  pathname: string
  selection: number | string
}

const activeViews = new Map<LibraryView, MountedViewAttempt>()
const inlineDetails = new Map<string, InlineDetailAttempt>()
let routedDetail: RoutedDetailAttempt | undefined

function complete(
  attempt: ViewAttempt,
  outcome: LibraryBrowserOutcome,
  keepForRestore = false,
): void {
  if (!keepForRestore) releaseRoutedDetail(attempt)
  if (attempt.outcome || attempt.settledWithoutReport) return
  attempt.outcome = outcome
  sendLibraryObservation(attempt.view, outcome, attempt.startedAt)
}

function routeKey(pathname: string, search: URLSearchParams): string {
  return `${pathname}?${search.toString()}`
}

function currentRouteKey(): string {
  const { pathname, search } = window.location
  return routeKey(pathname, new URLSearchParams(search))
}

function abandonRoutedDetail(): void {
  if (routedDetail) complete(routedDetail, 'aborted')
}

function routedDetailPageHidden(event: PageTransitionEvent): void {
  if (routedDetail) {
    // A restored document can resume the route that was pending on pagehide.
    complete(routedDetail, 'aborted', event.persisted && !routedDetail.mounted)
  }
}

function releaseRoutedDetail(attempt: ViewAttempt): void {
  if (routedDetail !== attempt) return
  routedDetail = undefined
  window.removeEventListener('pagehide', routedDetailPageHidden)
  window.removeEventListener('popstate', abandonRoutedDetail)
}

export function beginLibraryRoutedDetailOpening(href: string): void {
  const url = new URL(href, window.location.href)
  const view = libraryView(url.pathname)
  if (
    url.origin !== window.location.origin ||
    (view !== 'requirement_detail' && view !== 'requirement_history')
  )
    return

  const destination = routeKey(url.pathname, url.searchParams)
  if (routedDetail?.destination === destination && !routedDetail.outcome) return
  abandonRoutedDetail()
  const origin = currentRouteKey()
  if (origin === destination) return

  routedDetail = {
    destination,
    key: undefined,
    mounted: false,
    origin,
    startedAt: performance.now(),
    view,
  }
  window.addEventListener('pagehide', routedDetailPageHidden)
  window.addEventListener('popstate', abandonRoutedDetail)
}

export function useLibraryRoutedDetailLocation(
  pathname: string | null,
  search: URLSearchParams | null,
): void {
  const location = pathname && search ? routeKey(pathname, search) : null
  useEffect(() => {
    if (location) abandonRoutedDetailAfterDeparture(location)
  }, [location])
}

function abandonRoutedDetailAfterDeparture(location: string): void {
  if (
    routedDetail &&
    location !== routedDetail.origin &&
    location !== routedDetail.destination
  ) {
    abandonRoutedDetail()
  }
}

function openingAtCurrentRoute(
  view: LibraryView,
): RoutedDetailAttempt | undefined {
  if (
    routedDetail?.view === view &&
    routedDetail.destination === currentRouteKey()
  ) {
    return routedDetail
  }
}

function beginInlineDetail(
  pathname: string,
  selection: number | string,
): InlineDetailAttempt {
  const attempt: InlineDetailAttempt = {
    finish: (outcome): void => {
      complete(attempt, outcome)
      if (inlineDetails.get(pathname) === attempt)
        inlineDetails.delete(pathname)
    },
    pathname,
    selection,
    startedAt: performance.now(),
    view: 'requirement_detail',
  }
  inlineDetails.set(pathname, attempt)
  return attempt
}

interface InlineDetailObservation {
  getOpening: () => InlineDetailOpening | undefined
  opening: InlineDetailOpening | undefined
  select: (selection: number | string | null, retry?: boolean) => void
}

export function useLibraryInlineDetailObservation(
  pathname: string,
): InlineDetailObservation {
  const current = useRef<InlineDetailAttempt | null>(null)
  const mountedPath = useRef<string | null>(null)
  const [opening, setOpening] = useState<InlineDetailAttempt | null>(null)
  const getOpening = useCallback(
    (): InlineDetailOpening | undefined => current.current ?? undefined,
    [],
  )

  const select = useCallback(
    (selection: number | string | null, retry?: boolean): void => {
      const previous = current.current
      if (
        !retry &&
        previous?.selection === selection &&
        previous.pathname === pathname
      ) {
        return
      }
      previous?.finish('aborted')

      // Register before React tries to render the detail for this selection.
      const attempt =
        selection === null ? null : beginInlineDetail(pathname, selection)
      current.current = attempt
      setOpening(attempt)
    },
    [pathname],
  )

  useEffect(() => {
    mountedPath.current = pathname
    const pageHidden = (): void => {
      current.current?.finish('aborted')
    }
    window.addEventListener('pagehide', pageHidden)
    return () => {
      window.removeEventListener('pagehide', pageHidden)
      mountedPath.current = null
      const attempt = current.current
      // Let the route boundary finish the attempt before treating this as a
      // navigation away. Strict Mode's effect replay keeps the owner mounted.
      queueMicrotask(() => {
        if (
          attempt?.pathname === pathname &&
          mountedPath.current !== pathname
        ) {
          attempt.finish('aborted')
        }
      })
    }
  }, [pathname])

  return {
    getOpening,
    opening: opening?.pathname === pathname ? opening : undefined,
    select,
  }
}

export function useLibraryViewObservation(
  view: LibraryView | undefined,
  key: unknown,
  outcome?: LibraryBrowserOutcome,
  inlineOpening?: InlineDetailOpening,
  routed = false,
): void {
  const attemptRef = useRef<MountedViewAttempt | null>(null)
  useEffect(() => {
    if (!view || inlineOpening) return
    const existing = attemptRef.current
    const opening = routed ? openingAtCurrentRoute(view) : undefined
    const attempt =
      opening ??
      (existing && existing.key === key && existing.view === view
        ? existing
        : {
            key,
            view,
            startedAt: performance.now(),
            mounted: true,
          })
    attempt.key = key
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
  }, [inlineOpening, key, routed, view])

  useEffect(() => {
    if (!outcome) return
    if (inlineOpening) {
      inlineOpening.finish(outcome)
      return
    }
    const attempt = attemptRef.current
    if (view && attempt && attempt.key === key) {
      complete(attempt, outcome)
    }
  }, [inlineOpening, key, outcome, view])
}

export function useLibraryRenderError(
  pathname: string | null,
  error: Error & { digest?: string },
): void {
  const reported = useRef<Error | undefined>(undefined)
  useEffect(() => {
    if (!pathname || reported.current === error) return
    abandonRoutedDetailAfterDeparture(currentRouteKey())
    const view = libraryView(pathname)
    if (!view) return
    const opening = openingAtCurrentRoute(view)
    // Next server errors carry a digest. Browser rendering remains unknown.
    if (error.digest) {
      if (opening) {
        opening.settledWithoutReport = true
        releaseRoutedDetail(opening)
      }
      return
    }
    reported.current = error
    if (opening) {
      complete(opening, 'render_error')
      return
    }
    const detail = inlineDetails.get(pathname)
    if (detail) {
      detail.finish('render_error')
      return
    }
    const attempt = activeViews.get(view)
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
