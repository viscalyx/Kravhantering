import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GET, POST } from '@/app/api/admin/logging/tests/route'
import { assertSameOriginRequest } from '@/lib/auth/csrf'

const { context, status, send } = vi.hoisted(() => ({
  context: vi.fn(),
  status: vi.fn(),
  send: vi.fn(),
}))
vi.mock('@/lib/admin/privileged-audit', async original => ({
  ...(await original<typeof import('@/lib/admin/privileged-audit')>()),
  createAdminPrivilegedAuditContext: (request: Request) => {
    assertSameOriginRequest(request)
    return context(request)
  },
}))
vi.mock('@/lib/db', async original => ({
  ...(await original<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: async () => ({}),
}))
vi.mock('@/lib/audit/action-audit', async original => ({
  ...(await original<typeof import('@/lib/audit/action-audit')>()),
  recordDeniedActionAuditEvent: async () => {},
}))
vi.mock('@/lib/requirements/auth', async original => ({
  ...(await original<typeof import('@/lib/requirements/auth')>()),
  createRequestContext: context,
}))
vi.mock('@/lib/observability/telemetry-delivery', () => ({
  deliveryStatus: status,
  sendDeliveryProbe: send,
}))

const path = 'http://localhost:3000/api/admin/logging/tests'
const manualReference = '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb'
function actor(roles: string[], isAuthenticated = true) {
  context.mockReturnValue({
    actor: {
      isAuthenticated,
      roles,
      id: 'platform-test',
      source: 'oidc',
    },
  })
}

function mutation(origin = 'http://localhost:3000', body = '{}') {
  return new NextRequest(path, {
    method: 'POST',
    body,
    headers: {
      'Content-Type': 'application/json',
      Origin: origin,
      'X-Requested-With': 'XMLHttpRequest',
    },
  })
}

describe('Admin telemetry tests routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    actor(['Admin'])
  })

  it('requires authentication before reading receipt evidence', async () => {
    actor([], false)
    const response = await GET(new NextRequest(path))

    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ error: 'Authentication required' })
    expect(status).not.toHaveBeenCalled()
  })

  it('prevents a PrivacyOfficer from viewing receipt evidence or emitting probes', async () => {
    actor(['PrivacyOfficer'])
    const denied = await GET(new NextRequest(path))
    expect(denied.status).toBe(403)
    expect(denied.headers.get('Cache-Control')).toBe('no-store')
    expect(await denied.json()).toEqual({ error: 'Access denied' })
    expect((await POST(mutation())).status).toBe(403)
    expect(status).not.toHaveBeenCalled()
    expect(send).not.toHaveBeenCalled()
  })

  it('requires same-origin requests and preserves the default probe', async () => {
    expect((await POST(mutation('https://outside.example'))).status).toBe(403)
    expect(
      (await POST(mutation(undefined, '{"receiver":"invalid"}'))).status,
    ).toBe(400)
    send.mockResolvedValue({ reference: manualReference })
    const response = await POST(mutation())
    expect(response.status).toBe(202)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual({ reference: manualReference })
    expect(send).toHaveBeenCalledExactlyOnceWith('manual')
  })

  it.each(['security-log', 'capacity-log'])(
    'accepts the %s choice',
    async type => {
      send.mockResolvedValue({ reference: manualReference, type })
      const response = await POST(mutation(undefined, JSON.stringify({ type })))
      expect(response.status).toBe(202)
      expect(await response.json()).toEqual({
        reference: manualReference,
        type,
      })
      expect(send).toHaveBeenCalledExactlyOnceWith('manual', type)
    },
  )

  it('rejects unknown probe types', async () => {
    expect((await POST(mutation(undefined, '{"type":"custom"}'))).status).toBe(
      400,
    )
    expect(send).not.toHaveBeenCalled()
  })

  it('validates references and reports missing and unavailable evidence', async () => {
    expect((await GET(new NextRequest(`${path}?reference=wrong`))).status).toBe(
      400,
    )
    status.mockResolvedValueOnce(null)
    expect(
      (await GET(new NextRequest(`${path}?reference=${manualReference}`)))
        .status,
    ).toBe(404)
    status.mockRejectedValueOnce(new Error('private endpoint'))
    const failure = await GET(new NextRequest(path))
    expect(failure.status).toBe(503)
    expect(await failure.json()).toEqual({ error: 'delivery_unavailable' })
  })

  it('allows an Admin to read receipt evidence for a test reference', async () => {
    const evidence = { environment: 'development', rows: [] }
    status.mockResolvedValueOnce(evidence)

    const response = await GET(
      new NextRequest(`${path}?reference=${manualReference}`),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(await response.json()).toEqual(evidence)
    expect(status).toHaveBeenCalledExactlyOnceWith(manualReference)
  })
})
