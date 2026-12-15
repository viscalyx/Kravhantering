import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTH_REAUTH_REQUIRED_EVENT } from '@/lib/auth/client-events'
import { apiFetch } from '@/lib/http/api-fetch'
import en from '@/messages/en.json'

const fetchMock = vi.fn()

describe('apiFetch', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  })

  afterEach(() => vi.unstubAllGlobals())

  it('forwards bare safe string inputs without manufacturing an init object', async () => {
    await apiFetch('/api/items')

    expect(fetchMock).toHaveBeenCalledWith('/api/items')
  })
  it.each([
    ['actor_rate_limit', 'actorRate', 429],
    ['actor_concurrency_limit', 'actorActive', 429],
    ['quota_check_unavailable', 'unavailable', 503],
  ] as const)(
    'localizes %s and preserves retry guidance',
    async (code, key, status) => {
      fetchMock.mockResolvedValue(
        Response.json(
          {
            code,
            error: 'internal diagnostics',
            details: { retryAfterSeconds: 5 },
          },
          {
            status,
            headers: {
              'Retry-After': '5',
              'Content-Length': '100',
              'Cache-Control': 'no-store',
            },
          },
        ),
      )
      const response = await apiFetch('/api/requirements/export')
      expect(response.status).toBe(status)
      expect(response.headers.get('Retry-After')).toBe('5')
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(response.headers.get('Content-Length')).toBeNull()
      expect(await response.json()).toMatchObject({
        code,
        error: en.generatedOutput.limits[key].replace('{seconds}', '5'),
      })
    },
  )
  it.each(['text/plain', 'application/json'])(
    'preserves unrelated service errors with %s content',
    async contentType => {
      const original = new Response(
        contentType === 'application/json'
          ? '{"code":"maintenance"}'
          : 'Temporarily unavailable',
        { status: 503, headers: { 'Content-Type': contentType } },
      )
      fetchMock.mockResolvedValue(original)
      expect(await apiFetch('/api/items')).toBe(original)
      expect(original.bodyUsed).toBe(false)
    },
  )

  it('honors Request inputs and overlays init headers for safe methods', async () => {
    const input = new Request('http://localhost/api/items', {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'X-Base': 'request-header',
      },
    })

    await apiFetch(input, {
      headers: {
        'X-Base': 'init-header',
        'X-Extra': 'extra-header',
      },
    })

    const request = fetchMock.mock.calls[0]?.[0] as Request
    expect(request).toBeInstanceOf(Request)
    expect(request.method).toBe('GET')
    expect(request.headers.get('accept')).toBe('application/json')
    expect(request.headers.get('x-base')).toBe('init-header')
    expect(request.headers.get('x-extra')).toBe('extra-header')
    expect(request.headers.get('x-requested-with')).toBeNull()
  })

  it('preserves a safe Request when init does not override its headers', async () => {
    const input = new Request('http://localhost/api/items', {
      headers: { Accept: 'application/json' },
    })

    await apiFetch(input, { cache: 'no-store' })

    const request = fetchMock.mock.calls[0]?.[0] as Request
    expect(request).not.toBe(input)
    expect(request.headers.get('accept')).toBe('application/json')
    expect(request.cache).toBe('no-store')
  })

  it('adds X-Requested-With for mutating Request inputs', async () => {
    const input = new Request('http://localhost/api/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Item' }),
    })

    await apiFetch(input, {
      headers: {
        'X-Correlation-Id': 'abc-123',
      },
    })

    const request = fetchMock.mock.calls[0]?.[0] as Request
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit
    const headers = init.headers as Headers

    expect(request.method).toBe('POST')
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('x-correlation-id')).toBe('abc-123')
    expect(headers.get('x-requested-with')).toBe('XMLHttpRequest')
  })

  it('adds X-Requested-With for mutating string inputs while preserving init headers', async () => {
    await apiFetch('/api/items', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name: 'Updated' }),
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const headers = init.headers as Headers

    expect(url).toBe('/api/items')
    expect(init.method).toBe('PATCH')
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('x-requested-with')).toBe('XMLHttpRequest')
  })

  it('normalizes invalid X-Requested-With values for mutating requests', async () => {
    await apiFetch('/api/items', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'fetch',
      },
      body: JSON.stringify({ name: 'Item' }),
    })

    const headers = new Headers(
      (fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.headers,
    )

    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('x-requested-with')).toBe('XMLHttpRequest')
  })

  it('preserves a case-insensitive valid X-Requested-With header', async () => {
    await apiFetch('/api/items', {
      headers: { 'X-Requested-With': 'xmlhttprequest' },
      method: 'DELETE',
    })

    const headers = new Headers(
      (fetchMock.mock.calls[0]?.[1] as RequestInit | undefined)?.headers,
    )
    expect(headers.get('x-requested-with')).toBe('xmlhttprequest')
  })

  it('queues a protected API mutation without returning an HTTP response', async () => {
    const schedule = vi.fn((_input: RequestInfo | URL, _init: RequestInit) => ({
      activated: false,
    }))
    vi.stubGlobal('fetchLater', schedule)

    const delivery = apiFetch(
      '/api/telemetry/specification-deviations',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'fetch',
          traceparent:
            '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01',
        },
        body: '{"sent":2}',
      },
      { delivery: 'deferred' },
    )

    expect(schedule).toHaveBeenCalledExactlyOnceWith(
      '/api/telemetry/specification-deviations',
      expect.objectContaining({
        method: 'POST',
        mode: 'same-origin',
        body: '{"sent":2}',
        activateAfter: 0,
      }),
    )
    const headers = new Headers(schedule.mock.calls[0]?.[1].headers)
    expect(headers.get('content-type')).toBe('application/json')
    expect(headers.get('x-requested-with')).toBe('XMLHttpRequest')
    expect(headers.get('traceparent')).toBe(
      '00-0123456789abcdef0123456789abcdef-0123456789abcdef-01',
    )
    await expect(delivery).resolves.toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it.each([
    ['POST', 'https://other.example/api/items'],
    ['POST', '/not-an-api'],
    ['GET', '/api/items'],
  ])('rejects deferred %s %s before transmission', async (method, url) => {
    const schedule = vi.fn()
    vi.stubGlobal('fetchLater', schedule)

    await expect(
      apiFetch(url, { method }, { delivery: 'deferred' }),
    ).rejects.toThrow('Deferred delivery requires a same-origin API mutation')
    expect(schedule).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('dispatches a reauth event for same-origin API 401 responses', async () => {
    const events: CustomEvent[] = []
    const listener = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))

    try {
      const response = await apiFetch('/api/items')

      expect(response.status).toBe(401)
      expect(events).toHaveLength(1)
      expect(events[0]?.detail).toEqual({ reason: 'api_unauthorized' })
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('leaves a background mutation response unhandled', async () => {
    const listener = vi.fn()
    const response = new Response(null, { status: 401 })
    fetchMock.mockResolvedValueOnce(response)
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)

    try {
      await expect(
        apiFetch(
          '/api/telemetry/library',
          { method: 'POST' },
          {
            handleResponse: false,
          },
        ),
      ).resolves.toBe(response)
      expect(listener).not.toHaveBeenCalled()
      expect(
        new Headers(fetchMock.mock.calls[0]?.[1].headers).get(
          'x-requested-with',
        ),
      ).toBe('XMLHttpRequest')
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('uses the effective Request signal before reporting a late 401', async () => {
    const controller = new AbortController()
    const input = new Request(new URL('/api/items', window.location.href), {
      signal: controller.signal,
    })
    const pending = Promise.withResolvers<Response>()
    fetchMock.mockReturnValueOnce(pending.promise)
    const listener = vi.fn()
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    try {
      const obsolete = apiFetch(input)
      controller.abort()
      pending.resolve(new Response(null, { status: 401 }))
      expect((await obsolete).status).toBe(401)
      expect(listener).not.toHaveBeenCalled()

      fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))
      await apiFetch(input, { signal: new AbortController().signal })
      expect(listener).toHaveBeenCalledOnce()
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('does not dispatch a reauth event for cross-origin 401 responses', async () => {
    const events: CustomEvent[] = []
    const listener = (event: Event) => events.push(event as CustomEvent)
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))

    try {
      const response = await apiFetch('https://api.example.test/items')

      expect(response.status).toBe(401)
      expect(events).toHaveLength(0)
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('does not dispatch reauth for same-origin non-API or successful responses', async () => {
    const listener = vi.fn()
    window.addEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)

    try {
      fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))
      await apiFetch('/account')
      await apiFetch(new URL('/api/items', window.location.href))

      expect(listener).not.toHaveBeenCalled()
    } finally {
      window.removeEventListener(AUTH_REAUTH_REQUIRED_EVENT, listener)
    }
  })

  it('returns unauthorized responses without browser event dispatch on the server', async () => {
    const browserWindow = window
    vi.stubGlobal('window', undefined)
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))

    try {
      await expect(apiFetch('/api/items')).resolves.toMatchObject({
        status: 401,
      })
    } finally {
      vi.stubGlobal('window', browserWindow)
    }
  })

  it('still returns the API response when reauth event dispatch fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const dispatchSpy = vi
      .spyOn(window, 'dispatchEvent')
      .mockImplementation(() => {
        throw new Error('dispatch failed')
      })
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 401 }))

    try {
      const response = await apiFetch('/api/items')

      expect(response.status).toBe(401)
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        '[auth] failed to dispatch auth-required event',
        'dispatch failed',
      )
    } finally {
      dispatchSpy.mockRestore()
      consoleErrorSpy.mockRestore()
    }
  })
})
