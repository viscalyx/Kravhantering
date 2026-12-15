// @vitest-environment node

import { channel } from 'node:diagnostics_channel'
import {
  type IncomingHttpHeaders,
  IncomingMessage,
  ServerResponse,
} from 'node:http'
import { Socket } from 'node:net'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { onRequestError, register } from '@/instrumentation'

beforeEach(async () => {
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('OTEL_SDK_ENABLED', 'false')
  await register()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

function startRequest(url: string, headers: IncomingHttpHeaders = {}) {
  const request = new IncomingMessage(new Socket())
  request.method = 'GET'
  request.url = url
  request.headers = headers
  const response = new ServerResponse(request)
  channel('http.server.request.start').publish({ request, response })
  return { request, response }
}

it('counts one server navigation when the root response finishes', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  await register()

  const { response } = startRequest('/?private-marker')
  expect(log).toHaveBeenCalledTimes(0)
  response.emit('finish')
  response.emit('close')

  expect(log).toHaveBeenCalledTimes(1)
  expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
    duration_ms: expect.any(Number),
    event: 'library.attempt.completed',
    operation: 'navigation',
    outcome: 'success',
    population: 'server',
    source: 'requested',
    view: 'home',
  })
  expect(log.mock.calls[0][0]).not.toContain('private-marker')
})

it.each([
  {
    status: 302,
    location: 'https://app.example.test/api/auth/login?returnTo=%2Fsv',
    outcome: 'rejected',
  },
  { status: 401, outcome: 'rejected' },
  { status: 503, outcome: 'technical_error' },
  { status: 304, outcome: 'success' },
])('records root HTTP $status as $outcome', ({ status, location, outcome }) => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const { response } = startRequest('/')
  response.statusCode = status
  if (location) response.setHeader('location', location)
  response.emit('finish')

  expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
    expect.objectContaining({ operation: 'navigation', outcome, view: 'home' }),
  ])
})

it('counts a reported server render failure once even when the stream has HTTP 200', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const { request, response } = startRequest('/?_rsc=private-marker', {
    'next-router-prefetch': '1',
  })
  const errorContext = {
    routerKind: 'App Router',
    routePath: '/',
    routeType: 'render',
    revalidateReason: undefined,
  } as const
  const failedRequest = { path: '/', method: 'GET', headers: request.headers }
  const error = new Error('Private error')
  await onRequestError(error, failedRequest, errorContext)
  await onRequestError(error, failedRequest, errorContext)
  expect(log).toHaveBeenCalledTimes(0)
  response.emit('finish')

  expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
    expect.objectContaining({
      operation: 'navigation',
      outcome: 'technical_error',
      population: 'server',
      reason: 'render_failed',
      source: 'prefetch',
      view: 'home',
    }),
  ])
  expect(log.mock.calls[0][0]).not.toContain('Private error')
})

it('keeps a successful cached response separate from a background revalidation failure', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const { request, response } = startRequest('/')
  await onRequestError(
    new Error('Revalidation failed'),
    { path: '/', method: 'GET', headers: request.headers },
    {
      routeType: 'render',
      routePath: '/',
      routerKind: 'App Router',
      revalidateReason: 'stale',
    },
  )
  response.emit('finish')

  expect(log.mock.calls.map(([event]) => JSON.parse(event).outcome)).toEqual([
    'success',
  ])
})

it('records a closed connection as an aborted root navigation', () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const { response } = startRequest('/')
  response.emit('close')

  expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
    expect.objectContaining({
      operation: 'navigation',
      outcome: 'aborted',
      reason: 'canceled',
      view: 'home',
    }),
  ])
})

it.each([
  { headers: {}, source: 'requested' },
  { headers: { rsc: '1' }, source: 'requested' },
  { headers: { rsc: '1', 'next-router-prefetch': '4' }, source: 'requested' },
  { headers: { rsc: '1', 'next-router-prefetch': '1' }, source: 'prefetch' },
  { headers: { rsc: '1', 'next-router-prefetch': '2' }, source: 'prefetch' },
  { headers: { rsc: '1', 'next-router-prefetch': '3' }, source: 'prefetch' },
  {
    headers: { rsc: '1', 'next-router-segment-prefetch': '/_tree' },
    source: 'prefetch',
  },
  { headers: { 'x-middleware-prefetch': '1' }, source: 'prefetch' },
  { headers: { purpose: 'prefetch' }, source: 'prefetch' },
  { headers: { 'sec-purpose': 'prefetch;prerender' }, source: 'prefetch' },
])(
  'counts a streamed library render failure once with source $source ($headers)',
  async ({ headers, source }) => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const { request, response } = startRequest(
      '/sv/requirements?_rsc=private-marker',
      headers,
    )
    const failedRequest = {
      path: '/sv/requirements',
      method: 'GET',
      headers: request.headers,
    }
    const context = {
      routeType: 'render',
      routePath: '/[locale]/requirements',
      routerKind: 'App Router',
      revalidateReason: undefined,
    } as const

    await onRequestError(new Error('Private error'), failedRequest, context)
    await onRequestError(new Error('Retry failed'), failedRequest, context)
    expect(log).toHaveBeenCalledTimes(0)
    response.setHeader('content-type', 'text/x-component')
    response.emit('finish')
    response.emit('close')

    expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
      expect.objectContaining({
        duration_ms: expect.any(Number),
        operation: 'navigation',
        outcome: 'technical_error',
        population: 'server',
        reason: 'render_failed',
        source,
        view: 'requirements_library',
      }),
    ])
    expect(JSON.parse(log.mock.calls[0][0]).opening_failure).toBe(
      source === 'requested' ? true : undefined,
    )
    expect(log.mock.calls[0][0]).not.toMatch(/Private error|private-marker/)
  },
)

it.each([200, 500])(
  'counts each HTTP response and qualifies only a failed document retry (HTTP %i)',
  status => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const flight = startRequest('/en/requirements?_rsc=private-marker', {
      rsc: '1',
    })
    flight.response.statusCode = 500
    flight.response.setHeader('content-type', 'text/x-component')
    flight.response.emit('finish')

    const document = startRequest('/en/requirements')
    document.response.statusCode = status
    document.response.emit('finish')

    const events = log.mock.calls.map(([event]) => JSON.parse(event))
    expect(events).toEqual([
      expect.objectContaining({
        outcome: 'technical_error',
        operation: 'navigation',
        source: 'requested',
        view: 'requirements_library',
      }),
      expect.objectContaining({
        outcome: status === 500 ? 'technical_error' : 'success',
        operation: 'navigation',
        source: 'requested',
        view: 'requirements_library',
      }),
    ])
    expect(events.map(event => event.opening_failure)).toEqual([
      undefined,
      status === 500 ? true : undefined,
    ])
  },
)

it('keeps a marked non-Flight HTTP 200 response in server diagnostics', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  const path = '/sv/requirements'
  const { request, response } = startRequest(path, { rsc: '1' })
  response.setHeader('content-type', 'text/html; charset=utf-8')
  await onRequestError(
    new Error('Private render failure'),
    { path, method: 'GET', headers: request.headers },
    {
      routerKind: 'App Router',
      routePath: '/[locale]/requirements',
      routeType: 'render',
      revalidateReason: undefined,
    },
  )
  response.emit('finish')

  expect(log).toHaveBeenCalledTimes(1)
  const event = JSON.parse(log.mock.calls[0][0])
  expect(event.outcome).toBe('technical_error')
  expect(event.opening_failure).toBeUndefined()
})

it.each([
  { status: 200, finished: true, outcome: 'success' },
  { status: 503, finished: true, outcome: 'technical_error' },
  { status: 503, finished: false, outcome: 'aborted' },
  { status: 403, finished: true, outcome: 'rejected' },
])(
  'records a library response with HTTP $status and completion $finished as $outcome',
  ({ status, finished, outcome }) => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const { response } = startRequest('/en/requirements/')
    response.statusCode = status
    response.emit(finished ? 'finish' : 'close')

    expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
      expect.objectContaining({
        operation: 'navigation',
        outcome,
        source: 'requested',
        view: 'requirements_library',
      }),
    ])
    expect(JSON.parse(log.mock.calls[0][0]).opening_failure).toBe(
      outcome === 'technical_error' ? true : undefined,
    )
  },
)

it.each(['stale', 'on-demand'] as const)(
  'keeps $revalidateReason rendering outside a successful library navigation',
  async revalidateReason => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const { request, response } = startRequest('/en/requirements')
    await onRequestError(
      new Error('Background render failed'),
      { path: '/en/requirements', method: 'GET', headers: request.headers },
      {
        routeType: 'render',
        routePath: '/[locale]/requirements',
        routerKind: 'App Router',
        revalidateReason,
      },
    )
    response.emit('finish')

    expect(log.mock.calls.map(([event]) => JSON.parse(event))).toEqual([
      expect.objectContaining({
        outcome: 'success',
        view: 'requirements_library',
      }),
    ])
  },
)

it.each([
  { path: '/sv/requirements/ANV0002' },
  { path: '/en/requirements/ANV0002/1' },
  { path: '/api/requirements' },
  { path: '/sv/requirements', headers: { 'next-hmr-refresh': '1' } },
  { path: '/sv/requirements', headers: { 'x-prerender-revalidate': 'test' } },
])(
  'excludes requests outside page navigation ($path $headers)',
  ({ path, headers }) => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const { response } = startRequest(path, headers)
    response.statusCode = 500
    response.emit('finish')

    expect(log).not.toHaveBeenCalled()
  },
)

it('excludes a library render failure without a corresponding HTTP request', async () => {
  const log = vi.spyOn(console, 'info').mockImplementation(() => {})
  await onRequestError(
    new Error('Render failed without a navigation'),
    { path: '/sv/requirements', method: 'GET', headers: {} },
    {
      routeType: 'render',
      routePath: '/[locale]/requirements',
      routerKind: 'App Router',
      revalidateReason: undefined,
    },
  )

  expect(log).not.toHaveBeenCalled()
})

it.each([
  { headers: {}, source: 'requested' },
  { headers: { rsc: '1', 'next-router-prefetch': '4' }, source: 'requested' },
  {
    headers: { rsc: '1', 'next-router-segment-prefetch': '/_tree' },
    source: 'prefetch',
  },
  { headers: { purpose: 'prefetch' }, source: 'prefetch' },
])(
  'shares $source between page metadata and render failure ($headers)',
  async ({ headers, source }) => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    for (const { path, routePath, view } of [
      {
        path: '/en/requirements/ANV0002',
        routePath: '/[locale]/requirements/[id]',
        view: 'requirement_detail',
      },
      {
        path: '/sv/requirements/ANV0002/1',
        routePath: '/[locale]/requirements/[id]/[version]',
        view: 'requirement_history',
      },
    ]) {
      const { request } = startRequest(path, {
        ...headers,
        'x-kravhantering-library-navigation-source':
          source === 'requested' ? 'prefetch' : 'requested',
      })
      await onRequestError(
        new Error('Detail render failed'),
        { path, method: 'GET', headers: request.headers },
        {
          routeType: 'render',
          routePath,
          routerKind: 'App Router',
          revalidateReason: undefined,
        },
      )

      expect(log).toHaveBeenLastCalledWith(expect.any(String))
      expect(JSON.parse(log.mock.lastCall?.[0])).toMatchObject({
        operation: 'render',
        outcome: 'technical_error',
        source,
        view,
      })
      expect(request.headers['x-kravhantering-library-navigation-source']).toBe(
        source,
      )
    }
  },
)
