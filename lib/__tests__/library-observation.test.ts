import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  libraryReadHeaders,
  libraryView,
} from '@/lib/observability/library-contract'
import {
  observeLibraryRead,
  recordLibraryBrowserReport,
} from '@/lib/observability/library-observation'

afterEach(() => vi.restoreAllMocks())

describe('library measurement boundaries', () => {
  it('counts the actual first search, continuation, refresh and prefetch without exposing query or resource values', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    for (const [path, operation, source] of [
      ['/api/requirements?descriptionSearch=private+search', 'list', 'initial'],
      ['/api/requirements?cursor=private-cursor', 'list', 'refresh'],
      ['/api/requirements', 'list', 'refresh'],
      ['/api/requirements/PRIVATE-ID', 'detail', 'prefetch'],
    ] as const) {
      const response = await observeLibraryRead(
        new Request(`https://example.test${path}`, {
          headers: libraryReadHeaders(source),
        }),
        operation,
        async () => Response.json({ requirements: [] }),
      )
      expect(response.status).toBe(200)
    }
    expect(log).toHaveBeenCalledTimes(4)
    const records = log.mock.calls.map(([entry]) => JSON.parse(entry))
    expect(records).toMatchObject([
      { operation: 'search', outcome: 'success', source: 'initial' },
      { operation: 'list', outcome: 'success', source: 'continuation' },
      { operation: 'list', outcome: 'success', source: 'refresh' },
      { operation: 'detail', outcome: 'success', source: 'prefetch' },
    ])
    expect(JSON.stringify(records)).not.toMatch(/private|PRIVATE/)
  })

  it('preserves a technical response and distinguishes cancellations', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const request = new Request('https://example.test/api/requirements')
    const unavailable = Response.json({}, { status: 503 })
    const rejected = Response.json({}, { status: 400 })
    const controller = new AbortController()
    const aborted = new Request(request, { signal: controller.signal })
    expect(
      await observeLibraryRead(request, 'list', async () => unavailable),
    ).toBe(unavailable)
    await observeLibraryRead(request, 'list', async () => rejected)
    controller.abort()
    await expect(
      observeLibraryRead(aborted, 'list', async () => {
        throw new DOMException('Client canceled', 'AbortError')
      }),
    ).rejects.toThrow('Client canceled')
    expect(log.mock.calls.map(([entry]) => JSON.parse(entry).outcome)).toEqual([
      'technical_error',
      'rejected',
      'aborted',
    ])
  })

  it('records only the fixed view for an actual client render error', () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const view = libraryView('/sv/requirements/R123/2')
    expect(view).toBe('requirement_history')
    if (!view) throw new Error('Expected a fixed view')
    recordLibraryBrowserReport({ view, outcome: 'render_error' })
    expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
      outcome: 'render_error',
      population: 'browser',
      source: 'browser',
      view: 'requirement_history',
    })
    expect(libraryView('/sv/requirements/new')).toBeUndefined()
    expect(libraryView('/sv/requirements/stewardship')).toBeUndefined()
  })
})
