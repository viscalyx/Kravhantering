// @vitest-environment node

import { NextRequest, NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  advance: vi.fn(),
  after: vi.fn<(task: () => Promise<void>) => void>(),
  authorize: vi.fn(),
  generate: vi.fn(),
  headers: vi.fn(),
}))

vi.mock('next/headers', () => ({ headers: mocks.headers }))
vi.mock('next/server', async importOriginal => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: mocks.after,
}))
vi.mock('@/lib/auth/config', () => ({
  getAuthConfig: () => ({
    cookieName: 'session',
    cookiePassword: 'test-login-access-cookie-password',
  }),
}))
vi.mock('@/lib/observability/interactive-login', () => ({
  hasLoginRecorder: () => true,
  markLoginObservationLoss: vi.fn(),
}))
vi.mock('@/lib/observability/interactive-login-store', () => ({
  advanceLoginObservation: mocks.advance,
}))
vi.mock('@/lib/requirements/server', () => ({
  createRequirementsRestRuntime: async () => ({
    authorization: { assertAuthorized: mocks.authorize },
    context: {},
  }),
}))
vi.mock('@/lib/requirements/security-audit', () => ({
  recordAuthorizationDenied: vi.fn(),
}))
vi.mock('@/lib/pdf/synchronous-generation', async importOriginal => ({
  ...(await importOriginal<
    typeof import('@/lib/pdf/synchronous-generation')
  >()),
  runSynchronousPdfGeneration: mocks.generate,
}))

import { GET as getHistory } from '@/app/[locale]/requirements/reports/pdf/history/[id]/route'
import { GET as getCombinedReview } from '@/app/[locale]/requirements/reports/pdf/review-combined/route'
import {
  observeLoginPageIngress,
  observeLoginSessionSaved,
} from '@/lib/auth/interactive-login-observation'
import {
  forbiddenError,
  internalError,
  notFoundError,
} from '@/lib/requirements/errors'

const bookmark = '/sv/requirements/reports/pdf/history/REQ-17'

function historyReport(request: NextRequest): Promise<Response> {
  return getHistory(request, {
    params: Promise.resolve({ locale: 'sv', id: 'REQ-17' }),
  })
}

async function signInTo(target = bookmark) {
  const startedAt = Date.now() - 100
  const key = { id: 'attempt', startedAt, statePreparedAt: startedAt }
  const callback = new NextResponse()
  await observeLoginSessionSaved(callback, key, target, {})
  const cookie = callback.cookies.get('session_login_access')
  if (!cookie) throw new Error('Missing login diagnostics cookie')
  return {
    visit: async (handler = historyReport, path = target) => {
      const request = new NextRequest(`https://app.example.test${path}`, {
        headers: { cookie: `${cookie.name}=${cookie.value}` },
      })
      const headers = new Headers(request.headers)
      await observeLoginPageIngress(request, headers, Date.now(), true)
      mocks.headers.mockResolvedValue(headers)
      return handler(new NextRequest(request, { headers }))
    },
    terminal: async () => {
      for (const [task] of mocks.after.mock.calls) await task()
      return mocks.advance.mock.calls.filter(
        ([, phase]) => phase === 'terminal',
      )
    },
  }
}

describe('signing in to a bookmarked PDF report', () => {
  beforeEach(() => vi.resetAllMocks())

  it('records allowed when the history gate passes, even if generation later fails', async () => {
    const login = await signInTo()
    mocks.authorize.mockImplementationOnce(async () => {
      expect(mocks.after).toHaveBeenCalledTimes(1)
    })
    mocks.generate.mockImplementationOnce(async () => {
      expect(mocks.after).toHaveBeenCalledTimes(2)
      return new Response(null, { status: 503 })
    })

    expect((await login.visit()).status).toBe(503)
    expect(mocks.authorize).toHaveBeenCalledWith(
      { kind: 'get_requirement', view: 'history', uniqueId: 'REQ-17' },
      {},
    )
    expect(await login.terminal()).toEqual([
      [
        expect.any(Object),
        'terminal',
        expect.any(Number),
        {
          outcome: 'allowed',
          accessMs: expect.any(Number),
          durationMs: expect.any(Number),
        },
      ],
    ])
  })

  it('records denied for the history gate and skips PDF generation', async () => {
    const login = await signInTo()
    mocks.authorize.mockRejectedValueOnce(forbiddenError())
    expect((await login.visit()).status).toBe(403)
    expect(mocks.generate).not.toHaveBeenCalled()
    expect(await login.terminal()).toEqual([
      [
        expect.any(Object),
        'terminal',
        expect.any(Number),
        {
          outcome: 'denied',
          accessMs: expect.any(Number),
          durationMs: expect.any(Number),
        },
      ],
    ])
  })

  it('leaves a missing resource without a decision', async () => {
    const login = await signInTo()
    mocks.authorize.mockRejectedValueOnce(notFoundError('Missing requirement'))
    expect((await login.visit()).status).toBe(404)
    expect(await login.terminal()).toEqual([])
  })

  it('leaves a different report query without a decision', async () => {
    const login = await signInTo(`${bookmark}?query=initial`)
    mocks.generate.mockResolvedValueOnce(new Response())
    expect(
      (await login.visit(historyReport, `${bookmark}?query=other`)).status,
    ).toBe(200)
    expect(await login.terminal()).toEqual([])
  })

  it('records a permission system failure without a decision duration', async () => {
    const login = await signInTo()
    mocks.authorize.mockRejectedValueOnce(internalError('Access lookup failed'))
    expect((await login.visit()).status).toBe(500)
    expect(await login.terminal()).toEqual([
      [
        expect.any(Object),
        'terminal',
        expect.any(Number),
        { outcome: 'technical_error', accessMs: expect.any(Number) },
      ],
    ])
  })

  it('records denied once when a later requirement fails the combined report gate', async () => {
    const login = await signInTo(
      '/sv/requirements/reports/pdf/review-combined?ids=17,18',
    )
    mocks.authorize
      .mockResolvedValueOnce(undefined)
      .mockImplementationOnce(async () => {
        expect(mocks.after).toHaveBeenCalledTimes(1)
        throw forbiddenError()
      })
    mocks.generate.mockImplementationOnce(
      async (_db, _context, _operation, _signal, work) =>
        work({ itemLimit: 2 }),
    )

    const response = await login.visit(request =>
      getCombinedReview(request, {
        params: Promise.resolve({ locale: 'sv' }),
      }),
    )
    expect(response.status).toBe(403)
    expect(mocks.authorize).toHaveBeenCalledTimes(2)
    expect(await login.terminal()).toEqual([
      [
        expect.any(Object),
        'terminal',
        expect.any(Number),
        {
          outcome: 'denied',
          accessMs: expect.any(Number),
          durationMs: expect.any(Number),
        },
      ],
    ])
  })
})
