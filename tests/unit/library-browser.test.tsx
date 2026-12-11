import { renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AUTH_REAUTH_REQUIRED_EVENT } from '@/lib/auth/client-events'
import {
  sendLibraryObservation,
  useLibraryRenderError,
  useLibraryViewObservation,
} from '@/lib/observability/library-browser'
import type { LibraryBrowserOutcome } from '@/lib/observability/library-contract'

afterEach(() => vi.unstubAllGlobals())

describe('browser attempt reports', () => {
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
    vi.stubGlobal('fetchLater', () => {
      throw new DOMException('Deferred quota exceeded', 'QuotaExceededError')
    })
    vi.stubGlobal('fetch', fetch)
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)

    try {
      sendLibraryObservation('requirements_library', 'success')
      await waitFor(() => expect(fetch).toHaveBeenCalledOnce())
      expect(fetch).toHaveBeenCalledWith(
        '/api/telemetry/library',
        expect.objectContaining({ method: 'POST', keepalive: true }),
      )
      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('reports a browser rendering fallback without its error details', async () => {
    const deferred = vi.fn()
    vi.stubGlobal('fetchLater', deferred)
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
    })
  })
})
