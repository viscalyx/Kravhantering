import { act, renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AUTH_REAUTH_REQUIRED_EVENT } from '@/lib/auth/client-events'
import {
  beginLibraryRoutedDetailOpening,
  sendLibraryObservation,
  useLibraryInlineDetailObservation,
  useLibraryRenderError,
  useLibraryRoutedDetailLocation,
  useLibraryViewObservation,
} from '@/lib/observability/library-browser'
import {
  type LibraryBrowserOutcome,
  libraryReleaseWindowKey,
} from '@/lib/observability/library-contract'

afterEach(() => vi.unstubAllGlobals())

describe('browser attempt reports', () => {
  describe('routed detail openings', () => {
    const origin = '/sv/requirements/private-target'
    const destination = `${origin}/2?versionId=12345`

    afterEach(() => {
      window.dispatchEvent(new Event('pagehide'))
      window.history.replaceState(null, '', '/')
      vi.restoreAllMocks()
    })

    it.each([
      [origin, destination, 'requirement_history'],
      [
        '/sv/priority-levels',
        '/sv/requirements/private-target/2',
        'requirement_history',
      ],
      [
        '/en/requirements/private-target/edit',
        '/en/requirements/private-target',
        'requirement_detail',
      ],
    ] as const)(
      'includes time before mount from %s and reports the opening once',
      (source, target, view) => {
        const deferred = vi.fn()
        vi.stubGlobal('fetchLater', deferred)
        const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
        window.history.replaceState(null, '', source)
        beginLibraryRoutedDetailOpening(target)

        clock.mockReturnValue(350)
        window.history.replaceState(null, '', target)
        const opened = renderHook(
          () => useLibraryViewObservation(view, 2, 'success', undefined, true),
          { wrapper: StrictMode },
        )
        opened.unmount()

        expect(deferred).toHaveBeenCalledOnce()
        expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
          view,
          outcome: 'success',
          durationMs: 250,
        })
      },
    )

    it('settles an opening when the app commits a different route before the detail mounts', () => {
      const deferred = vi.fn()
      vi.stubGlobal('fetchLater', deferred)
      const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
      window.history.replaceState(null, '', origin)
      const location = renderHook(
        ({ path }) =>
          useLibraryRoutedDetailLocation(path, new URLSearchParams()),
        { initialProps: { path: origin } },
      )
      beginLibraryRoutedDetailOpening(destination)

      clock.mockReturnValue(400)
      location.rerender({ path: '/sv/requirements' })
      window.dispatchEvent(new Event('pagehide'))
      expect(deferred).toHaveBeenCalledOnce()
      expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
        view: 'requirement_history',
        outcome: 'aborted',
        durationMs: 300,
      })
    })

    it('uses the same opening for a first-render error after the route commits', () => {
      const deferred = vi.fn()
      vi.stubGlobal('fetchLater', deferred)
      const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
      window.history.replaceState(null, '', origin)
      beginLibraryRoutedDetailOpening(destination)

      clock.mockReturnValue(300)
      window.history.replaceState(null, '', destination)
      const error = new Error('Private browser error')
      renderHook(() => useLibraryRenderError(window.location.pathname, error), {
        wrapper: StrictMode,
      })

      expect(deferred).toHaveBeenCalledOnce()
      expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
        view: 'requirement_history',
        outcome: 'render_error',
        durationMs: 200,
      })
    })

    it('reports a timed server render failure when the selected route fails before mount', async () => {
      const deferred = vi.fn()
      vi.stubGlobal('fetchLater', deferred)
      const clock = vi.spyOn(performance, 'now').mockReturnValue(100)
      const catalog = '/sv/priority-levels'
      window.history.replaceState(null, '', catalog)
      beginLibraryRoutedDetailOpening(destination)

      clock.mockReturnValue(350)
      window.history.replaceState(null, '', destination)
      const error = Object.assign(new Error('Private server error'), {
        digest: 'private-digest',
      })
      const boundary = renderHook(
        () => useLibraryRenderError(window.location.pathname, error),
        { wrapper: StrictMode },
      )
      boundary.rerender()
      boundary.unmount()
      window.dispatchEvent(new Event('popstate'))
      window.dispatchEvent(new Event('pagehide'))
      await Promise.resolve()

      expect(deferred).toHaveBeenCalledOnce()
      expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
        view: 'requirement_history',
        outcome: 'server_render_error',
        durationMs: 250,
      })
    })

    it('keeps a server render failure on an unselected route outside browser opening reports', () => {
      const deferred = vi.fn()
      vi.stubGlobal('fetchLater', deferred)
      window.history.replaceState(null, '', destination)
      const error = Object.assign(new Error('Private server error'), {
        digest: 'private-digest',
      })
      renderHook(() => useLibraryRenderError(window.location.pathname, error))

      expect(deferred).not.toHaveBeenCalled()
    })

    it('does not report the aborted opening again if a restored document resumes the route', () => {
      const deferred = vi.fn()
      vi.stubGlobal('fetchLater', deferred)
      window.history.replaceState(null, '', origin)
      beginLibraryRoutedDetailOpening(destination)
      window.dispatchEvent(
        new PageTransitionEvent('pagehide', { persisted: true }),
      )
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      )

      window.history.replaceState(null, '', destination)
      renderHook(() =>
        useLibraryViewObservation(
          'requirement_history',
          2,
          'success',
          undefined,
          true,
        ),
      )

      expect(deferred).toHaveBeenCalledOnce()
      expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
        view: 'requirement_history',
        outcome: 'aborted',
        durationMs: expect.any(Number),
      })
    })
  })

  it('reports use and cancellation once per selection across Strict Mode effects', async () => {
    const fetch = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetch)
    const initialProps: { selection: string; outcome?: LibraryBrowserOutcome } =
      {
        selection: 'private-target',
      }
    const { rerender, unmount } = renderHook(
      ({ selection, outcome }) => {
        useLibraryViewObservation('requirement_detail', selection, outcome)
      },
      { initialProps, wrapper: StrictMode },
    )
    rerender({ ...initialProps, outcome: 'success' })
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1))
    rerender({ selection: 'second-private-target' })
    unmount()
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2))
    const data = fetch.mock.calls.map(([, init]) => {
      expect(init.keepalive).toBe(true)
      expect(new Headers(init.headers).get('x-requested-with')).toBe(
        'XMLHttpRequest',
      )
      return JSON.parse(String(init.body))
    })
    expect(data).toEqual([
      {
        view: 'requirement_detail',
        outcome: 'success',
        durationMs: expect.any(Number),
      },
      {
        view: 'requirement_detail',
        outcome: 'aborted',
        durationMs: expect.any(Number),
      },
    ])
  })

  it('keeps one inline opening across detail remounts and ends a superseded selection once', () => {
    const deferred = vi.fn((_url: string, _init: RequestInit) => undefined)
    vi.stubGlobal('fetchLater', deferred)
    const owner = renderHook(
      () => useLibraryInlineDetailObservation('/sv/requirements'),
      {
        wrapper: StrictMode,
      },
    )

    act(() => owner.result.current.select(1))
    const superseded = owner.result.current.opening
    act(() => owner.result.current.select(2))
    const selected = owner.result.current.opening
    superseded?.finish('success')

    const pending = renderHook(() =>
      useLibraryViewObservation('requirement_detail', 2, undefined, selected),
    )
    pending.unmount()
    const usable = renderHook(
      () =>
        useLibraryViewObservation('requirement_detail', 2, 'success', selected),
      { wrapper: StrictMode },
    )
    usable.unmount()
    act(() => owner.result.current.select(null))

    expect(
      deferred.mock.calls.map(([, init]) => JSON.parse(String(init.body))),
    ).toEqual([
      {
        view: 'requirement_detail',
        outcome: 'aborted',
        durationMs: expect.any(Number),
      },
      {
        view: 'requirement_detail',
        outcome: 'success',
        durationMs: expect.any(Number),
      },
    ])
  })

  it('keeps a standalone detail observation separate from an inline opening on another route', async () => {
    const deferred = vi.fn((_url: string, _init: RequestInit) => undefined)
    vi.stubGlobal('fetchLater', deferred)
    const { result, unmount } = renderHook(() =>
      useLibraryInlineDetailObservation('/sv/requirements'),
    )
    act(() => result.current.select(1))
    const error = new Error('Standalone rendering failure')
    renderHook(() => useLibraryRenderError('/sv/requirements/2', error))
    unmount()

    await waitFor(() => expect(deferred).toHaveBeenCalledTimes(2))
    expect(
      deferred.mock.calls.map(([, init]) => JSON.parse(String(init.body))),
    ).toEqual([
      { view: 'requirement_detail', outcome: 'render_error' },
      {
        view: 'requirement_detail',
        outcome: 'aborted',
        durationMs: expect.any(Number),
      },
    ])
  })

  it('reports a fallback after opening as a separate rendering observation', () => {
    const deferred = vi.fn()
    vi.stubGlobal('fetchLater', deferred)
    const { unmount } = renderHook(() =>
      useLibraryViewObservation('requirements_library', 'open', 'success'),
    )
    const error = new Error('Transient rendering failure')
    renderHook(() => useLibraryRenderError('/sv/requirements', error))
    expect(deferred).toHaveBeenCalledTimes(2)
    expect(deferred.mock.calls[1][1].activateAfter).toBe(0)
    expect(
      new Headers(deferred.mock.calls[1][1].headers).get('x-requested-with'),
    ).toBe('XMLHttpRequest')
    expect(JSON.parse(deferred.mock.calls[1][1].body)).toEqual({
      afterOpening: true,
      view: 'requirements_library',
      outcome: 'render_error',
    })
    unmount()
  })

  it('uses keepalive without triggering reauthentication when scheduling fails', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
    const listener = vi.fn()
    const schedule = vi.fn(() => {
      throw new DOMException('Deferred quota exceeded', 'QuotaExceededError')
    })
    vi.stubGlobal('fetchLater', schedule)
    vi.stubGlobal('fetch', fetch)
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)

    try {
      sendLibraryObservation('requirements_library', 'success')
      await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
      expect(schedule).toHaveBeenCalledOnce()
      expect(fetch).toHaveBeenCalledWith(
        '/api/telemetry/library',
        expect.objectContaining({
          method: 'POST',
          mode: 'same-origin',
          keepalive: true,
        }),
      )
      const headers = new Headers(fetch.mock.calls[0]?.[1].headers)
      expect(headers.get('content-type')).toBe('application/json')
      expect(headers.get('x-requested-with')).toBe('XMLHttpRequest')
      expect(JSON.parse(fetch.mock.calls[0]?.[1].body)).toEqual({
        view: 'requirements_library',
        outcome: 'success',
      })
      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('keeps a failed keepalive observation optional', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValue(new TypeError('Network unavailable'))
    vi.stubGlobal('fetchLater', undefined)
    vi.stubGlobal('fetch', fetch)

    expect(sendLibraryObservation('requirements_library', 'success')).toBe(
      undefined,
    )
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
  })

  it('reports a browser rendering fallback without its error details', async () => {
    const deferred = vi.fn()
    vi.stubGlobal('fetchLater', deferred)
    vi.stubGlobal(libraryReleaseWindowKey, '2.3.0:served-proof')
    const error = new Error('protected error detail')
    const { rerender } = renderHook(
      () => useLibraryRenderError('/sv/requirements', error),
      {
        wrapper: StrictMode,
      },
    )
    rerender()
    expect(deferred).toHaveBeenCalledTimes(1)
    expect(JSON.parse(deferred.mock.calls[0][1].body)).toEqual({
      view: 'requirements_library',
      outcome: 'render_error',
      releaseProof: '2.3.0:served-proof',
    })
  })
})
