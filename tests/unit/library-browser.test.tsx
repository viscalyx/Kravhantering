import { renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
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
    const data = fetch.mock.calls.map(([, init]) =>
      JSON.parse(String(init.body)),
    )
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
    expect(JSON.parse(deferred.mock.calls[1][1].body)).toEqual({
      afterOpening: true,
      view: 'requirements_library',
      outcome: 'render_error',
    })
    unmount()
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
