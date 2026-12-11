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
