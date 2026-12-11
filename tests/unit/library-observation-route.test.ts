import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/telemetry/library/route'
import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import { attachVerifiedActor } from '@/lib/requirements/auth'

const valid = {
  durationMs: 21,
  outcome: 'read_error',
  view: 'requirements_library',
}

function request(body: unknown) {
  const req = new NextRequest('http://localhost/api/telemetry/library', {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  attachVerifiedActor(req, {
    displayName: 'Observer',
    hsaId: null,
    id: 'observer',
    isAuthenticated: true,
    roles: [],
    source: 'oidc',
  })
  return req
}

afterEach(() => vi.restoreAllMocks())

describe('authenticated library reports', () => {
  it('accepts a fixed observation and applies a server-owned timestamp', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const req = request(valid)
    expect(resolveRestPolicy(req)).toMatchObject({
      auth: 'session',
      csrf: 'same-origin',
      contract: 'focused',
    })
    expect((await POST(req)).status).toBe(204)
    const entries = log.mock.calls.map(([entry]) => JSON.parse(entry))
    expect(entries).toContainEqual(
      expect.objectContaining({
        duration_ms: 21,
        event: 'library.attempt.completed',
        ts: expect.stringMatching(/^\d{4}-/),
        view: 'requirements_library',
      }),
    )
  })

  it('rejects an oversized body before reporting', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(
      (await POST(request({ ...valid, padding: 'x'.repeat(512) }))).status,
    ).toBe(413)
    expect(log).not.toHaveBeenCalled()
  })

  it('rejects a cross-origin request before recording a library report', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const response = await POST(
      new NextRequest('http://localhost/api/telemetry/library', {
        body: JSON.stringify(valid),
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://other-origin.example',
          'X-Requested-With': 'XMLHttpRequest',
        },
        method: 'POST',
      }),
    )

    expect(response.status).toBe(403)
    const events = log.mock.calls.map(([entry]) => JSON.parse(entry).event)
    expect(events).toContain('auth.csrf.rejected')
    expect(events).not.toContain('library.attempt.completed')
  })

  it.each([
    { durationMs: 600_001 },
    { view: '/requirements/PRIVATE-ID' },
    { afterOpening: true },
    { outcome: 'custom' },
    { release: 'forged' },
    { timestamp: '2026-12-10T12:00:00Z' },
  ])('rejects a report outside the fixed schema (%j)', async override => {
    expect((await POST(request({ ...valid, ...override }))).status).toBe(400)
  })
})
