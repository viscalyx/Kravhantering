import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, PATCH, POST } from '@/app/api/admin/logging/route'

const { createContext, platformRequest, recordEvent } = vi.hoisted(() => ({
  createContext: vi.fn(),
  platformRequest: vi.fn(),
  recordEvent: vi.fn(),
}))
vi.mock('@/lib/admin/privileged-audit', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/admin/privileged-audit')>()),
  createAdminPrivilegedAuditContext: createContext,
}))
vi.mock('@/lib/requirements/auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/requirements/auth')>()),
  createRequestContext: createContext,
}))
vi.mock('@/lib/observability/platform-logging-client', () => ({
  requestPlatformLogging: platformRequest,
}))
vi.mock('@/lib/auth/audit', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/auth/audit')>()),
  recordSecurityEvent: recordEvent,
}))

function login(roles: string[], isAuthenticated = true) {
  createContext.mockReturnValue({
    actor: {
      isAuthenticated,
      roles,
      id: 'test-operator',
      source: 'oidc',
    },
  })
}

function mutation(method: 'POST' | 'PATCH', body: unknown) {
  return new NextRequest('http://localhost:3000/api/admin/logging', {
    method,
    headers: {
      'Content-Type': 'application/json',
      Origin: 'http://localhost:3000',
      'X-Requested-With': 'XMLHttpRequest',
    },
    body: JSON.stringify(body),
  })
}

describe('Admin Logging API', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    login(['Admin'])
    platformRequest.mockResolvedValue({ status: 200, data: {} })
  })

  it('requires authentication before reading the protected journal', async () => {
    login([], false)
    const response = await GET(
      new NextRequest('http://localhost:3000/api/admin/logging?view=journal'),
    )

    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ error: 'Authentication required' })
    expect(platformRequest).not.toHaveBeenCalled()
  })

  it('keeps platform settings and raw records private to authorized admins', async () => {
    login(['PrivacyOfficer'])
    const request = new NextRequest(
      `http://localhost:3000/api/admin/logging?record=${'a'.repeat(64)}`,
    )
    const denied = await GET(request)
    expect(denied.status).toBe(403)
    expect(denied.headers.get('Cache-Control')).toBe('no-store')
    expect(await denied.json()).toEqual({ error: 'Access denied' })
    expect(platformRequest).not.toHaveBeenCalled()
    login(['Admin'])
    const allowed = await GET(request)
    expect(allowed.status).toBe(200)
    expect(allowed.headers.get('Cache-Control')).toBe('no-store')
    expect(platformRequest).toHaveBeenCalledWith(
      `/records/protected-journal/${'a'.repeat(64)}`,
      undefined,
      undefined,
    )
  })

  it('forwards a protected journal cursor to the collector', async () => {
    const before = `2026-12-10T18:00:00.000Z~${'a'.repeat(64)}`
    const cursorQuery = `before=${encodeURIComponent(before)}`
    const request = new NextRequest(
      `http://localhost:3000/api/admin/logging?view=journal&${cursorQuery}`,
    )
    const page = { rows: [], next: null }
    platformRequest.mockResolvedValue({ status: 200, data: page })

    const response = await GET(request)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(page)
    expect(platformRequest).toHaveBeenCalledWith(
      `/records/protected-journal?${cursorQuery}`,
      undefined,
      undefined,
    )
  })

  it.each(['', `2026-12-10T18:00:00.000Z~${'A'.repeat(64)}`])(
    'rejects an invalid protected journal cursor %j',
    async before => {
      const request = new NextRequest(
        `http://localhost:3000/api/admin/logging?view=journal&before=${encodeURIComponent(before)}`,
      )

      const response = await GET(request)

      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({ error: 'Invalid request' })
      expect(platformRequest).not.toHaveBeenCalled()
    },
  )

  it('sends an authorized retention preview and audits the confirmed change', async () => {
    const retention = { id: 'web~security-audit', days: 7 }
    expect((await POST(mutation('POST', retention))).status).toBe(200)
    expect(platformRequest).toHaveBeenCalledWith(
      '/retention/preview',
      'POST',
      retention,
    )
    expect(recordEvent).not.toHaveBeenCalled()
    expect(
      (
        await PATCH(
          mutation('PATCH', { ...retention, confirmation: 'invalid' }),
        )
      ).status,
    ).toBe(400)
    expect((await PATCH(mutation('PATCH', retention))).status).toBe(200)
    expect(recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'admin.privileged_action.succeeded',
        detail: expect.objectContaining({ stream: retention.id, days: 7 }),
      }),
    )
  })
})
