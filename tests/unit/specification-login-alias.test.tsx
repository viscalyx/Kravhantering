// @vitest-environment node

import { NextRequest, NextResponse } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const observation = vi.hoisted(() => ({
  after: vi.fn<(task: () => Promise<void>) => void>(),
  advance: vi.fn(),
  headers: vi.fn(),
}))

vi.mock('next/headers', () => ({ headers: observation.headers }))
vi.mock('next/server', async importOriginal => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: observation.after,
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
  advanceLoginObservation: observation.advance,
}))

import {
  observeLoginPageIngress,
  observeLoginSessionSaved,
} from '@/lib/auth/interactive-login-observation'

vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`)
  },
}))

vi.mock('@/i18n/routing', () => ({
  routing: { defaultLocale: 'sv', locales: ['sv', 'en'] },
}))

vi.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
}))

vi.mock('@/lib/auth/session', () => ({
  getSession: vi.fn(async () => ({ name: 'Signed-in actor' })),
  isSignedIn: vi.fn(() => true),
}))

vi.mock('@/lib/specifications/preload', () => ({
  loadRequirementsSpecificationDetailInitialData: vi.fn(),
  resolveRequirementsSpecificationRouteParam: vi.fn(async (value: string) => ({
    fromCode: false,
    id: Number(value),
  })),
}))

vi.mock(
  '@/app/[locale]/specifications/[specificationId]/requirements-specification-detail-client',
  () => ({ default: () => null }),
)

describe('signing in to a specification alias', () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(['allowed', 'denied', 'technical_error'] as const)(
    'records %s only after the actual canonical specification access',
    async outcome => {
      const { default: page } = await import(
        '@/app/[locale]/specifications/[specificationId]/page'
      )
      const {
        loadRequirementsSpecificationDetailInitialData: loadDetails,
        resolveRequirementsSpecificationRouteParam: resolveRoute,
      } = await import('@/lib/specifications/preload')
      const startedAt = Date.now() - 100
      const key = { id: 'attempt', startedAt, statePreparedAt: startedAt }
      const response = new NextResponse()
      await observeLoginSessionSaved(
        response,
        key,
        '/sv/specifications/ABC-8',
        {},
      )
      const cookie = response.cookies.get('session_login_access')
      if (!cookie) throw new Error('Missing login diagnostics cookie')

      const visit = async (locale: string, specificationId: string) => {
        const request = new NextRequest(
          `https://app.example.test/${locale}/specifications/${specificationId}`,
          { headers: { cookie: `${cookie.name}=${cookie.value}` } },
        )
        const headers = new Headers(request.headers)
        await observeLoginPageIngress(request, headers, Date.now())
        observation.headers.mockResolvedValue(headers)
        return page({ params: Promise.resolve({ locale, specificationId }) })
      }

      const sqlError = new Error('Co-author query failed')
      vi.mocked(resolveRoute).mockResolvedValueOnce({ fromCode: true, id: 8 })
      vi.mocked(loadDetails).mockRejectedValueOnce(sqlError)
      await expect(visit('sv', 'ABC-8')).rejects.toThrow(
        'NEXT_REDIRECT:/sv/specifications/8',
      )
      expect(loadDetails).not.toHaveBeenCalled()
      expect(observation.after).toHaveBeenCalledTimes(1)

      await expect(visit('sv', '9')).rejects.toThrow(sqlError)
      vi.mocked(loadDetails).mockRejectedValueOnce(sqlError)
      await expect(visit('en', '8')).rejects.toThrow(sqlError)
      expect(observation.after).toHaveBeenCalledTimes(1)

      vi.mocked(resolveRoute).mockResolvedValueOnce({
        fromCode: false,
        id: 8,
        matchesExpectedCode: true,
      })
      expect(resolveRoute).toHaveBeenNthCalledWith(1, 'ABC-8', undefined)
      expect(resolveRoute).toHaveBeenNthCalledWith(2, '9', 'ABC-8')
      expect(resolveRoute).toHaveBeenNthCalledWith(3, '8', undefined)
      if (outcome === 'technical_error') {
        vi.mocked(loadDetails).mockRejectedValueOnce(sqlError)
        await expect(visit('sv', '8')).rejects.toThrow(sqlError)
      } else {
        vi.mocked(loadDetails).mockResolvedValueOnce(
          (outcome === 'allowed'
            ? { spec: { id: 8 } }
            : { forbidden: { responsible: {}, specification: {} } }) as never,
        )
        await visit('sv', '8')
      }

      expect(resolveRoute).toHaveBeenNthCalledWith(4, '8', 'ABC-8')

      for (const [task] of observation.after.mock.calls) await task()
      expect(observation.advance.mock.calls).toEqual([
        [key, 'session_saved', expect.any(Number), {}],
        [
          key,
          'terminal',
          expect.any(Number),
          expect.objectContaining({ outcome, accessMs: expect.any(Number) }),
        ],
      ])
    },
  )
})
