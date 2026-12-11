import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CsrfError } from '@/lib/auth/csrf'
import { conflictError, validationError } from '@/lib/requirements/errors'

const routeState = vi.hoisted(() => ({
  createRequestContext: vi.fn(),
  executePrivacyErasure: vi.fn(),
  getRequestSqlServerDataSource: vi.fn(() => ({ db: true })),
  previewPrivacyErasure: vi.fn(),
  recordAllowedActionAuditEventWithExecutor: vi.fn(),
  recordDeniedActionAuditEvent: vi.fn(),
  recordSecurityEvent: vi.fn(),
  requireHumanActorSnapshot: vi.fn(() => ({
    displayName: 'Disa PrivacyOfficer',
    hsaId: 'SE5560000001-privacy1',
  })),
}))

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: routeState.getRequestSqlServerDataSource,
}))

vi.mock('@/lib/auth/audit', () => ({
  recordSecurityEvent: routeState.recordSecurityEvent,
}))

vi.mock('@/lib/audit/action-audit', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/audit/action-audit')>()
  return {
    ...actual,
    recordAllowedActionAuditEventWithExecutor:
      routeState.recordAllowedActionAuditEventWithExecutor,
    recordDeniedActionAuditEvent: routeState.recordDeniedActionAuditEvent,
  }
})

vi.mock('@/lib/http/safe-errors', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/http/safe-errors')>()
  return {
    ...actual,
    logSanitizedError: vi.fn(),
  }
})

vi.mock('@/lib/privacy/erasure', () => ({
  executePrivacyErasure: routeState.executePrivacyErasure,
  previewPrivacyErasure: routeState.previewPrivacyErasure,
}))

vi.mock('@/lib/requirements/auth', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/requirements/auth')>()
  return {
    ...actual,
    createRequestContext: routeState.createRequestContext,
    requireHumanActorSnapshot: routeState.requireHumanActorSnapshot,
  }
})

function privacyContext(roles: string[] = ['PrivacyOfficer']) {
  return {
    actor: {
      displayName: 'Disa PrivacyOfficer',
      hsaId: 'SE5560000001-privacy1',
      id: 'privacy-sub',
      isAuthenticated: true,
      roles,
      source: 'session',
    },
    correlationId: 'correlation-1',
    request: new Request('http://localhost/api/privacy/erasure-preview'),
    requestId: 'request-1',
    source: 'rest',
  }
}

function jsonPost(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
): Request {
  return new Request(url, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...headers },
    method: 'POST',
  })
}

async function responseJson(response: Response) {
  return (await response.json()) as Record<string, unknown>
}

describe('privacy erasure routes', () => {
  it.each(['false', 'error'])(
    'returns a traceable SQL failure from a local catch with DB_LOGGING=%s',
    async logging => {
      vi.stubEnv('DB_LOGGING', logging)
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      const failure = Object.assign(
        new Error('Database unavailable password=private'),
        {
          name: 'QueryFailedError',
          query: 'SELECT id FROM requirement_areas',
          parameters: ['private-payload'],
          driverError: { number: 1205, code: 'EREQUEST' },
        },
      )
      routeState.previewPrivacyErasure.mockRejectedValueOnce(failure)
      try {
        const { POST } = await import('@/app/api/privacy/erasure-preview/route')
        const response = await POST(
          jsonPost('http://localhost/api/privacy/erasure-preview', {
            target: { hsaId: 'SE5560000001-kalle1' },
          }) as never,
        )
        expect(response.status).toBe(500)
        const body = await responseJson(response)
        expect(body).toMatchObject({
          code: 'sql_failure',
          correlationId: expect.any(String),
          timestamp: expect.any(String),
          error: expect.stringContaining('Check saved state'),
        })
        expect(
          log.mock.calls
            .map(call => call[0])
            .filter(value => typeof value === 'string')
            .map(value => JSON.parse(value)),
        ).toContainEqual(
          expect.objectContaining({
            channel: 'restricted-governance-diagnostics',
            event: 'sql.operation.failed',
            correlation_id: body.correlationId,
            timestamp: body.timestamp,
            error: expect.objectContaining({
              message: 'Protected SQL operation failed',
              sql: { number: 1205, code: 'EREQUEST' },
            }),
          }),
        )
        expect(JSON.stringify(body)).not.toMatch(
          /private|SELECT|requirement_areas/,
        )
        expect(JSON.stringify(log.mock.calls)).not.toMatch(
          /private|private-payload/,
        )
      } finally {
        log.mockRestore()
        vi.unstubAllEnvs()
      }
    },
  )

  beforeEach(() => {
    vi.clearAllMocks()
    routeState.createRequestContext.mockResolvedValue(privacyContext())
    routeState.previewPrivacyErasure.mockResolvedValue({
      groups: [],
      previewToken: 'preview-token',
      targetFingerprint: 'fingerprint',
      totalCount: 0,
    })
    routeState.executePrivacyErasure.mockResolvedValue({
      actions: { anonymize: 1, delete: 0, skip: 0, switch: 0 },
      groups: [],
      requestId: 'erasure-request-1',
      targetFingerprint: 'fingerprint',
      totalCount: 1,
    })
  })

  it('previews erasure for PrivacyOfficer and redacts target identity from audit detail', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        actions: { 'requirement_versions.created_by': 'skip' },
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(routeState.previewPrivacyErasure).toHaveBeenCalledWith(
      { db: true },
      {
        replacement: null,
        actions: { 'requirement_versions.created_by': 'skip' },
        target: { hsaId: 'SE5560000001-kalle1' },
      },
    )
    expect(routeState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.not.objectContaining({
          targetHsaId: 'SE5560000001-kalle1',
        }),
        event: 'privacy.erasure.previewed',
      }),
    )
    const auditArg = routeState.recordSecurityEvent.mock.calls[0][0]
    expect(JSON.stringify(auditArg.detail)).not.toContain('SE5560000001-kalle1')
  })

  it('maps expected and unexpected preview failures without leaking identity', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    routeState.previewPrivacyErasure.mockRejectedValueOnce(
      validationError('Invalid replacement', { reason: 'invalid_replacement' }),
    )
    const expected = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )
    routeState.previewPrivacyErasure.mockRejectedValueOnce(
      new Error('database failure for SE5560000001-kalle1'),
    )
    const unexpected = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(expected.status).toBe(400)
    expect(unexpected.status).toBe(500)
    await expect(unexpected.json()).resolves.toEqual({
      error: 'Failed to preview privacy erasure',
    })
  })

  it('rejects erasure preview when CSRF validation fails before previewing', async () => {
    routeState.createRequestContext.mockRejectedValueOnce(
      new CsrfError('Missing X-Requested-With header.'),
    )
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(routeState.previewPrivacyErasure).not.toHaveBeenCalled()
    expect(routeState.recordDeniedActionAuditEvent).not.toHaveBeenCalled()
  })

  it('accepts erasure preview when the request context passes CSRF validation', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const response = await POST(
      jsonPost(
        'http://localhost/api/privacy/erasure-preview',
        { target: { hsaId: 'SE5560000001-kalle1' } },
        {
          Origin: 'http://localhost',
          'X-Requested-With': 'XMLHttpRequest',
        },
      ) as never,
    )

    expect(response.status).toBe(200)
    expect(routeState.previewPrivacyErasure).toHaveBeenCalledTimes(1)
    expect(routeState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'privacy.erasure.previewed' }),
    )
  })

  it('accepts a replacement HSA-id and display name that are not seeded', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        replacement: {
          displayName: 'John Levi',
          email: 'john.levi@example.com',
          firstName: 'John Carl',
          hsaId: 'SE5560000001-johlju',
          lastName: 'Levi',
        },
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(200)
    expect(routeState.previewPrivacyErasure).toHaveBeenCalledWith(
      { db: true },
      {
        replacement: {
          displayName: 'John Levi',
          email: 'john.levi@example.com',
          firstName: 'John Carl',
          hsaId: 'SE5560000001-johlju',
          lastName: 'Levi',
        },
        target: { hsaId: 'SE5560000001-kalle1' },
      },
    )
  })

  it('rejects preview without PrivacyOfficer', async () => {
    routeState.createRequestContext.mockResolvedValueOnce(privacyContext([]))
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const request = jsonPost('http://localhost/api/privacy/erasure-preview', {})
    const response = await POST(request as never)
    expect(request.bodyUsed).toBe(false)

    expect(response.status).toBe(403)
    expect(routeState.previewPrivacyErasure).not.toHaveBeenCalled()
    expect(routeState.recordDeniedActionAuditEvent).toHaveBeenCalledWith(
      { db: true },
      expect.objectContaining({ requestId: 'request-1' }),
      expect.objectContaining({ action: 'privacy.erasure.preview.denied' }),
    )
  })

  it('rejects name-only preview requests before opening the database', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-preview/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-preview', {
        target: { name: 'Kalle Svensson' },
      }) as never,
    )
    const body = (await response.json()) as {
      error: string
      issues: Array<{ path: string }>
    }

    expect(response.status).toBe(400)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(body.error).toBe('Invalid request')
    expect(body.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'target.hsaId' }),
      ]),
    )
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it.each(['stale_privacy_preview', 'active_export_actor_quota'])(
    'returns a safe conflict reason for %s',
    async reason => {
      routeState.executePrivacyErasure.mockRejectedValueOnce(
        conflictError('Privacy erasure preview is stale', {
          reason,
          hsaId: 'SE5560000001-private',
        }),
      )
      const { POST } = await import('@/app/api/privacy/erasure-requests/route')
      const response = await POST(
        jsonPost('http://localhost/api/privacy/erasure-requests', {
          previewToken: 'preview-token',
          target: { hsaId: 'SE5560000001-kalle1' },
        }) as never,
      )

      expect(response.status).toBe(409)
      expect((await response.json()).details).toEqual({ reason })
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(routeState.recordSecurityEvent).not.toHaveBeenCalled()
    },
  )

  it('rejects erasure execution when CSRF validation fails before executing', async () => {
    routeState.createRequestContext.mockRejectedValueOnce(
      new CsrfError('Invalid X-Requested-With header.'),
    )
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(403)
    expect(routeState.executePrivacyErasure).not.toHaveBeenCalled()
  })

  it('accepts erasure execution when the request context passes CSRF validation', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost(
        'http://localhost/api/privacy/erasure-requests',
        {
          previewToken: 'preview-token',
          target: { hsaId: 'SE5560000001-kalle1' },
        },
        {
          Origin: 'http://localhost',
          'X-Requested-With': 'XMLHttpRequest',
        },
      ) as never,
    )

    expect(response.status).toBe(201)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(routeState.executePrivacyErasure).toHaveBeenCalledTimes(1)
    expect(routeState.recordSecurityEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'privacy.erasure.executed' }),
    )
  })

  it('rejects execution without PrivacyOfficer', async () => {
    routeState.createRequestContext.mockResolvedValueOnce(privacyContext([]))
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(403)
    expect(routeState.executePrivacyErasure).not.toHaveBeenCalled()
    expect(routeState.recordSecurityEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        event: 'auth.access.observed',
        detail: {
          operation: 'rest',
          reason: 'permission_denied',
          stage: 'permission',
        },
        outcome: 'failure',
      }),
    )
    expect(routeState.recordDeniedActionAuditEvent).toHaveBeenCalledWith(
      { db: true },
      expect.objectContaining({ requestId: 'request-1' }),
      expect.objectContaining({ action: 'privacy.erasure.execute.denied' }),
    )
  })

  it('returns safe row details for privacy execution validation errors', async () => {
    routeState.executePrivacyErasure.mockRejectedValueOnce(
      validationError('Unsupported privacy erasure action', {
        action: 'delete',
        groupKey: 'requirement_areas.owner',
        reason: 'unsupported_privacy_action',
        targetHsaId: 'SE5560000001-kalle1',
      }),
    )
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        actions: { 'requirement_areas.owner': 'delete' },
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )
    const body = await responseJson(response)

    expect(response.status).toBe(400)
    expect(body.details).toEqual({
      groupKey: 'requirement_areas.owner',
      reason: 'unsupported_privacy_action',
    })
    expect(JSON.stringify(body)).not.toContain('SE5560000001-kalle1')
    expect(routeState.recordSecurityEvent).not.toHaveBeenCalled()
  })

  it('omits privacy error details when no safe row key is available', async () => {
    routeState.executePrivacyErasure.mockRejectedValueOnce(
      validationError(
        'Replacement requires both a valid HSA-id and display name',
        {
          reason: 'invalid_replacement',
          targetHsaId: 'SE5560000001-kalle1',
        },
      ),
    )
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        previewToken: 'preview-token',
        replacement: {
          displayName: 'John Levi',
          hsaId: 'SE5560000001-johlju',
        },
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )
    const body = await responseJson(response)

    expect(response.status).toBe(400)
    expect(body).not.toHaveProperty('details')
    expect(JSON.stringify(body)).not.toContain('SE5560000001-kalle1')
  })

  it('sanitizes unexpected privacy execution failures', async () => {
    routeState.executePrivacyErasure.mockRejectedValueOnce(
      new Error('database failure for SE5560000001-kalle1'),
    )
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )
    const body = await responseJson(response)

    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(body).toEqual({ error: 'Failed to execute privacy erasure' })
    expect(JSON.stringify(body)).not.toContain('SE5560000001-kalle1')
  })

  it('includes sanitized development debug details for unexpected privacy execution failures', async () => {
    vi.stubEnv('NODE_ENV', 'development')
    try {
      routeState.executePrivacyErasure.mockRejectedValueOnce(
        new Error(
          'SQL failed for SE5560000001-kalle1 while running SELECT token FROM requirement_areas',
        ),
      )
      const { POST } = await import('@/app/api/privacy/erasure-requests/route')
      const response = await POST(
        jsonPost('http://localhost/api/privacy/erasure-requests', {
          previewToken: 'preview-token',
          target: { hsaId: 'SE5560000001-kalle1' },
        }) as never,
      )
      const body = await responseJson(response)

      expect(response.status).toBe(500)
      expect(body.error).toBe('Failed to execute privacy erasure')
      expect(body.debugMessage).toContain('[HSA_ID_REDACTED]')
      expect(body.debugMessage).toContain('[SQL_REDACTED]')
      expect(JSON.stringify(body)).not.toContain('SE5560000001-kalle1')
      expect(JSON.stringify(body)).not.toContain(
        'SELECT token FROM requirement_areas',
      )
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('executes erasure and audits counts without raw target HSA-id', async () => {
    const requestlessContext = privacyContext()
    delete (requestlessContext as { request?: Request }).request
    routeState.createRequestContext.mockResolvedValueOnce(requestlessContext)
    routeState.executePrivacyErasure.mockImplementationOnce(async (...args) => {
      const input = args[1] as {
        audit?: (executor: unknown, result: unknown) => Promise<void>
      }
      const result = {
        actions: { anonymize: 1, delete: 0, skip: 0, switch: 0 },
        groups: [],
        requestId: 'erasure-request-1',
        targetFingerprint: 'fingerprint',
        totalCount: 1,
      }
      await input.audit?.({ query: vi.fn() }, result)
      return result
    })
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        actions: { 'requirement_versions.created_by': 'anonymize' },
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(201)
    expect(routeState.executePrivacyErasure).toHaveBeenCalledWith(
      { db: true },
      expect.objectContaining({
        previewToken: 'preview-token',
        target: { hsaId: 'SE5560000001-kalle1' },
      }),
    )
    const auditArg = routeState.recordSecurityEvent.mock.calls[0][0]
    expect(auditArg).toEqual(
      expect.objectContaining({
        detail: expect.objectContaining({
          anonymizeCount: 1,
          erasureRequestId: 'erasure-request-1',
          targetFingerprint: 'fingerprint',
        }),
        event: 'privacy.erasure.executed',
      }),
    )
    expect(JSON.stringify(auditArg.detail)).not.toContain('SE5560000001-kalle1')
    expect(
      routeState.recordAllowedActionAuditEventWithExecutor,
    ).toHaveBeenCalled()
  })

  it('executes erasure with explicit replacement owner names', async () => {
    const { POST } = await import('@/app/api/privacy/erasure-requests/route')
    const response = await POST(
      jsonPost('http://localhost/api/privacy/erasure-requests', {
        actions: { 'requirement_packages.owner': 'switch' },
        previewToken: 'preview-token',
        replacement: {
          displayName: 'Anna Maria Eriksson',
          email: 'anna.maria.eriksson@example.com',
          firstName: 'Anna Maria',
          hsaId: 'SE5560000001-johlju',
          lastName: 'Eriksson',
        },
        target: { hsaId: 'SE5560000001-kalle1' },
      }) as never,
    )

    expect(response.status).toBe(201)
    expect(routeState.executePrivacyErasure).toHaveBeenCalledWith(
      { db: true },
      expect.objectContaining({
        replacement: {
          displayName: 'Anna Maria Eriksson',
          email: 'anna.maria.eriksson@example.com',
          firstName: 'Anna Maria',
          hsaId: 'SE5560000001-johlju',
          lastName: 'Eriksson',
        },
      }),
    )
  })
})
