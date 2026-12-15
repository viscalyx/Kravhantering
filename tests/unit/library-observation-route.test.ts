import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/telemetry/library/route'
import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import { attachVerifiedActor } from '@/lib/requirements/auth'

vi.mock('@/lib/build-metadata', () => ({
  readBuildMetadata: () => build,
}))

const build = vi.hoisted(() => ({ version: '2.4.0' }))

const valid = {
  durationMs: 21,
  outcome: 'read_error',
  view: 'requirements_library',
}

function request(body: unknown, attachActor = attachVerifiedActor) {
  const req = new NextRequest('http://localhost/api/telemetry/library', {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  attachActor(req, {
    displayName: 'Observer',
    hsaId: null,
    id: 'observer',
    isAuthenticated: true,
    roles: [],
    source: 'oidc',
  })
  return req
}

afterEach(() => {
  build.version = '2.4.0'
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('authenticated library reports', () => {
  it('accepts a legacy report with unknown browser release and a server-owned timestamp', async () => {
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
        release: 'unknown',
        ts: expect.stringMatching(/^\d{4}-/),
        view: 'requirements_library',
      }),
    )
  })

  it('records a timed detail opening that ends at a server render fallback', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(
      (
        await POST(
          request({
            durationMs: 250,
            outcome: 'server_render_error',
            view: 'requirement_history',
          }),
        )
      ).status,
    ).toBe(204)
    expect(log).toHaveBeenCalledOnce()
    expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
      duration_ms: 250,
      operation: 'open',
      outcome: 'server_render_error',
      population: 'browser',
      reason: 'render_failed',
      source: 'browser',
      view: 'requirement_history',
    })
  })

  it('keeps the served browser release across upgrades and groups unverified proofs as unknown', async () => {
    vi.stubEnv(
      'OTEL_RESOURCE_ATTRIBUTES',
      'deployment.environment.name=development',
    )
    build.version = '2.3.0'
    vi.resetModules()
    const { issueLibraryReleaseProof } = await import(
      '@/lib/observability/library-release'
    )
    const oldReleaseProof = issueLibraryReleaseProof()
    expect(oldReleaseProof).toBeDefined()

    build.version = '2.4.0'
    vi.resetModules()
    const { POST: receive } = await import('@/app/api/telemetry/library/route')
    const { attachVerifiedActor: attachActor } = await import(
      '@/lib/requirements/auth'
    )
    const { observeLibraryRead, setLibraryRecorder } = await import(
      '@/lib/observability/library-observation'
    )
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const record = vi.fn()
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    setLibraryRecorder(record)

    try {
      const body = { ...valid, outcome: 'render_error' }
      const genuine = await receive(
        request({ ...body, releaseProof: oldReleaseProof }, attachActor),
      )
      const forged = await receive(
        request(
          {
            ...body,
            releaseProof: oldReleaseProof?.replace('2.3.0:', '2.4.0:'),
          },
          attachActor,
        ),
      )
      await observeLibraryRead(
        new Request('http://localhost/api/requirements'),
        'list',
        async () => new Response('{}'),
      )
      vi.stubEnv(
        'OTEL_RESOURCE_ATTRIBUTES',
        'deployment.environment.name=test-other',
      )
      const otherEnvironment = await receive(
        request({ ...body, releaseProof: oldReleaseProof }, attachActor),
      )

      expect([genuine.status, forged.status, otherEnvironment.status]).toEqual([
        204, 204, 204,
      ])
      const records = record.mock.calls.map(([event]) => event)
      expect(records).toMatchObject([
        {
          environment: 'development',
          outcome: 'render_error',
          population: 'browser',
          release: '2.3.0',
        },
        {
          environment: 'development',
          population: 'browser',
          release: 'unknown',
        },
        { environment: 'development', population: 'server', release: '2.4.0' },
        {
          environment: 'test-other',
          population: 'browser',
          release: 'unknown',
        },
      ])
      expect(log.mock.calls.map(([entry]) => JSON.parse(entry))).toEqual(
        records,
      )
      expect(JSON.stringify(records)).not.toContain(oldReleaseProof)
    } finally {
      setLibraryRecorder()
    }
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
    { opening_failure: true },
    { outcome: 'custom' },
    { outcome: 'server_render_error' },
    {
      outcome: 'server_render_error',
      view: 'requirement_detail',
      durationMs: undefined,
    },
    {
      outcome: 'server_render_error',
      view: 'requirement_detail',
      digest: 'secret',
    },
    { release: 'forged' },
    { releaseProof: 'x'.repeat(125) },
    { timestamp: '2026-12-10T12:00:00Z' },
  ])('rejects a report outside the fixed schema (%j)', async override => {
    expect((await POST(request({ ...valid, ...override }))).status).toBe(400)
  })
})
