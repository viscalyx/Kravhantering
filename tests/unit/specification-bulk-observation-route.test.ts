import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/telemetry/specification-deviations/route'
import { getAuthConfig } from '@/lib/auth/config'
import { attachVerifiedActor } from '@/lib/requirements/auth'

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: vi.fn(async () => ({})),
}))

vi.mock('@/lib/audit/action-audit', () => ({
  recordDeniedActionAuditEvent: vi.fn(async () => undefined),
}))

const complete = {
  coverage: 'complete',
  sent: 3,
  confirmed: 1,
  rejected: 1,
  uncertain: 1,
  refresh: 'failed',
  durationMs: 400,
}

function request(body: unknown, signedIn = true) {
  const req = new NextRequest(
    'http://localhost/api/telemetry/specification-deviations',
    {
      body: JSON.stringify(body),
      headers: {
        'Content-Type': 'application/json',
        Origin: new URL(getAuthConfig().redirectUri).origin,
        'X-Requested-With': 'XMLHttpRequest',
      },
      method: 'POST',
    },
  )
  attachVerifiedActor(req, {
    displayName: 'Observer',
    hsaId: null,
    id: 'observer',
    isAuthenticated: signedIn,
    roles: [],
    source: signedIn ? 'oidc' : 'anonymous',
  })
  return req
}

afterEach(() => vi.restoreAllMocks())

describe('specification bulk deviation observations', () => {
  it('reports mixed outcomes and a separate failed refresh after complete coverage', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect((await POST(request(complete))).status).toBe(204)
    expect(info.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
      expect.objectContaining({
        operation: 'specification.create_deviations',
        bulk_outcome: 'mixed',
        response_outcome: 'technical_error',
        write_outcome: 'unknown',
        duration_ms: 400,
        refresh_outcome: 'failed',
        requests_sent: 3,
        requests_confirmed: 1,
        requests_rejected: 1,
        requests_uncertain: 1,
      }),
    ])
  })

  it('keeps interrupted coverage unknown even if observed requests include success and rejection', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(
      (
        await POST(
          request({
            ...complete,
            coverage: 'incomplete',
            uncertain: 0,
            refresh: 'unknown',
          }),
        )
      ).status,
    ).toBe(204)
    expect(info.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
      expect.objectContaining({
        bulk_outcome: 'unknown',
        response_outcome: 'unknown',
        write_outcome: 'unknown',
        refresh_outcome: 'unknown',
      }),
    ])
  })

  it.each([
    { uncertain: 0 },
    { sent: 201 },
    { refresh: 'not_attempted' },
    { refresh: 'unknown' },
    { correlationId: 'private-reference' },
    { motivation: 'private-content' },
  ])(
    'rejects invalid or unsupported observation fields (%j)',
    async override => {
      expect((await POST(request({ ...complete, ...override }))).status).toBe(
        400,
      )
    },
  )

  it('requires a signed-in session', async () => {
    expect((await POST(request(complete, false))).status).toBe(401)
  })

  it('rejects an oversized body before recording a bulk deviation report', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const response = await POST(
      request({ ...complete, padding: 'x'.repeat(512) }),
    )

    expect(response.status).toBe(413)
    expect(await response.json()).toMatchObject({
      code: 'request_bytes_exceeded',
      details: { maxBytes: 512 },
    })
    expect(info).not.toHaveBeenCalled()
  })
})
