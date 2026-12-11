import { NextResponse } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { CsrfError } from '@/lib/auth/csrf'
import { noStore } from '@/lib/http/cache-control'
import {
  adminMutationPolicy,
  authenticatedMutationPolicy,
  customMutationPolicy,
  requirementsMutationPolicy,
  secureLogoutMutationRoute,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import type { RequestContext } from '@/lib/requirements/auth'
import { forbiddenError } from '@/lib/requirements/errors'

const authState = vi.hoisted(() => ({
  assertAuthorized: vi.fn(),
  createRequestContext: vi.fn(),
}))

const adminAuditState = vi.hoisted(() => ({
  createAdminPrivilegedAuditContext: vi.fn(),
}))

const auditState = vi.hoisted(() => ({
  getRequestSqlServerDataSource: vi.fn(),
  query: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('@/lib/admin/privileged-audit', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/admin/privileged-audit')>()
  return {
    ...actual,
    createAdminPrivilegedAuditContext:
      adminAuditState.createAdminPrivilegedAuditContext,
  }
})

vi.mock('@/lib/requirements/auth', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/requirements/auth')>()
  return {
    ...actual,
    createDefaultAuthorizationService: () => ({
      assertAuthorized: authState.assertAuthorized,
    }),
    createRequestContext: authState.createRequestContext,
  }
})

vi.mock('@/lib/http/safe-errors', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/http/safe-errors')>()
  return {
    ...actual,
    logSanitizedError: vi.fn(),
  }
})

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: auditState.getRequestSqlServerDataSource,
}))

function context(roles: string[] = ['Admin']): RequestContext {
  return {
    actor: {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      id: 'admin-sub',
      isAuthenticated: true,
      roles,
      source: 'oidc',
    },
    correlationId: 'correlation-1',
    request: {
      method: 'POST',
      path: '/api/example',
      requestId: 'request-1',
    },
    requestId: 'request-1',
    source: 'rest',
  }
}

function jsonRequest(
  body: unknown,
  method = 'POST',
  url = 'http://localhost/api/example',
) {
  return new Request(url, {
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
    method,
  })
}

describe('secureMutationRoute', () => {
  let infoSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.clearAllMocks()
    infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    adminAuditState.createAdminPrivilegedAuditContext.mockResolvedValue(
      context(),
    )
    authState.createRequestContext.mockResolvedValue(context())
    auditState.query.mockResolvedValue([])
    auditState.transaction.mockImplementation(
      async (
        callback: (manager: {
          query: typeof auditState.query
        }) => Promise<unknown>,
      ) => callback({ query: auditState.query }),
    )
    auditState.getRequestSqlServerDataSource.mockResolvedValue({
      transaction: auditState.transaction,
    })
  })

  afterEach(() => {
    infoSpy.mockRestore()
  })

  it('passes parsed body, params and context to the handler', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodySchema: z.object({ name: z.string() }).strict(),
      decorateResponse: noStore,
      handler,
      paramsSchema: z.object({ id: z.string() }).strict(),
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({ name: 'Valid' }), {
      params: Promise.resolve({ id: '42' }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({
        body: { name: 'Valid' },
        context: expect.objectContaining({ requestId: 'request-1' }),
        params: { id: '42' },
      }),
    )
  })

  it.each([
    { extraBytes: 0, contentLength: undefined, status: 200 },
    { extraBytes: 1, contentLength: undefined, status: 413 },
    { extraBytes: 1, contentLength: '2', status: 413 },
  ])(
    'enforces the byte boundary for a streamed body ($extraBytes extra, length $contentLength)',
    async ({ extraBytes, contentLength, status }) => {
      const validate = vi.fn(() => true)
      const handler = vi.fn(() => NextResponse.json({ ok: true }))
      const route = secureMutationRoute({
        bodySchema: z.string().refine(validate),
        handler,
        policy: adminMutationPolicy(),
      })
      const bytes = new TextEncoder().encode(
        JSON.stringify(`å${'x'.repeat(256 * 1024 - 4 + extraBytes)}`),
      )
      const request = new Request('http://localhost/api/example', {
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes.subarray(0, -1))
            controller.enqueue(bytes.subarray(-1))
            controller.close()
          },
        }),
        duplex: 'half',
        headers: contentLength ? { 'Content-Length': contentLength } : {},
        method: 'POST',
      } as RequestInit)

      const response = await route(request)

      expect(response.status).toBe(status)
      expect(validate).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
      expect(handler).toHaveBeenCalledTimes(status === 200 ? 1 : 0)
    },
  )

  it('applies the declared operation limit before body-dependent authorization', async () => {
    const authorize = vi.fn(({ body }: { body: string }) => {
      if (body === 'denied')
        throw forbiddenError('Resource permission required')
    })
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodySchema: z.string().trim(),
      maxBodyBytes: 12,
      handler,
      policy: customMutationPolicy('example.update', authorize),
    })
    expect((await route(jsonRequest(' denied '))).status).toBe(403)
    expect(authorize).toHaveBeenCalledWith(
      expect.objectContaining({ body: 'denied' }),
    )
    const response = await route(jsonRequest('01234567890'))
    expect(response.status).toBe(413)
    expect(await response.json()).toMatchObject({
      code: 'request_bytes_exceeded',
      details: { maxBytes: 12 },
    })
    expect(authorize).toHaveBeenCalledTimes(1)
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects excessive JSON nesting before schema validation', async () => {
    const validate = vi.fn(() => true)
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodySchema: z.unknown().refine(validate),
      handler,
      policy: adminMutationPolicy(),
    })
    let nested: unknown = 'leaf'
    for (let depth = 0; depth < 32; depth++) nested = [nested]
    expect((await route(jsonRequest(nested))).status).toBe(200)
    const response = await route(jsonRequest({ nested }))
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      issues: [{ code: 'json_depth_exceeded', path: '$' }],
    })
    expect(validate).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('audits a missing admin role before consuming the request', async () => {
    adminAuditState.createAdminPrivilegedAuditContext.mockResolvedValue(
      context(['Reviewer']),
    )
    const handler = vi.fn()
    const route = secureMutationRoute({
      bodySchema: z.string(),
      handler,
      policy: adminMutationPolicy(),
    })
    const request = jsonRequest({})
    const response = await route(request)
    expect(response.status).toBe(403)
    expect(request.bodyUsed).toBe(false)
    expect(handler).not.toHaveBeenCalled()
    expect(auditState.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO action_audit_events'),
      expect.arrayContaining(['admin.authorization.denied', 'admin', 'denied']),
    )
  })

  it('denies access using the validated deviation ID before reading JSON', async () => {
    authState.assertAuthorized.mockRejectedValueOnce(
      forbiddenError('Forbidden'),
    )
    const handler = vi.fn()
    const route = secureMutationRoute({
      bodySchema: z.string(),
      handler,
      paramsSchema: z.object({ id: z.coerce.number().int().positive() }),
      policy: requirementsMutationPolicy<unknown, { id: number }>({
        fromParams: params => ({
          deviationId: params.id,
          deviationKind: 'library',
          kind: 'manage_deviation',
          operation: 'record_decision',
        }),
      }),
    })
    const request = new Request('http://localhost/api/deviations/42/decision', {
      body: '{',
      method: 'POST',
    })
    const response = await route(request, {
      params: Promise.resolve({ id: '42' }),
    })
    expect(response.status).toBe(403)
    expect(request.bodyUsed).toBe(false)
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      expect.objectContaining({ deviationId: 42 }),
      expect.anything(),
    )
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects a revoked assignment after reading a deviation update', async () => {
    let authorized = true
    const checkAssignment = async () => {
      if (!authorized) throw forbiddenError('Assignment revoked')
    }
    authState.assertAuthorized
      .mockImplementationOnce(checkAssignment)
      .mockImplementationOnce(checkAssignment)
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodyReader: async () => {
        authorized = false
        return { ok: true as const, data: { motivation: 'Updated' } }
      },
      handler,
      paramsSchema: z.object({ id: z.coerce.number() }),
      policy: requirementsMutationPolicy<unknown, { id: number }>({
        fromParams: params => ({
          deviationKind: 'library',
          deviationId: params.id,
          kind: 'manage_deviation',
          operation: 'edit',
        }),
      }),
    })
    const response = await route(jsonRequest({}), {
      params: Promise.resolve({ id: '42' }),
    })
    expect(response.status).toBe(403)
    expect(authState.assertAuthorized).toHaveBeenCalledTimes(2)
    expect(handler).not.toHaveBeenCalled()
  })

  it('authorizes a static requirements action before the route-owned reader', async () => {
    const order: string[] = []
    const bodyReader = vi.fn(async () => {
      order.push('body')
      return { data: { name: 'Bounded' }, ok: true as const }
    })
    authState.assertAuthorized.mockImplementationOnce(async () => {
      order.push('authorize')
    })
    const handler = vi.fn(() => {
      order.push('handler')
      return NextResponse.json({ ok: true })
    })
    const route = secureMutationRoute({
      bodyReader,
      handler,
      policy: requirementsMutationPolicy({ kind: 'get_import_schema' }),
    })

    const response = await route(jsonRequest({ ignored: true }))

    expect(response.status).toBe(200)
    expect(order).toEqual(['authorize', 'body', 'handler'])
    expect(handler).toHaveBeenCalledWith(
      expect.objectContaining({ body: { name: 'Bounded' } }),
    )
  })

  it('bounds unexpected route-owned body reader failures', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodyReader: async () => {
        throw new Error('database password must remain private')
      },
      handler,
      policy: requirementsMutationPolicy(() => ({ kind: 'get_import_schema' })),
    })

    const response = await route(jsonRequest({ ignored: true }))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.not.toEqual(
      expect.objectContaining({ error: expect.stringContaining('password') }),
    )
    expect(handler).not.toHaveBeenCalled()
    expect(authState.assertAuthorized).not.toHaveBeenCalled()
  })

  it('rejects unauthenticated actors before validation and handler work', async () => {
    adminAuditState.createAdminPrivilegedAuditContext.mockResolvedValueOnce({
      ...context([]),
      actor: { ...context([]).actor, isAuthenticated: false },
    })
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodySchema: z.object({ name: z.string() }).strict(),
      decorateResponse: noStore,
      handler,
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(401)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
    expect(auditState.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO action_audit_events'),
      expect.arrayContaining(['admin.authorization.denied', 'admin', 'denied']),
    )
  })

  it('runs pre-parse guards before body validation and handler work', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const preParse = vi.fn(() =>
      NextResponse.json(
        { error: 'Too many requests' },
        { headers: { 'Cache-Control': 'public, max-age=60' }, status: 429 },
      ),
    )
    const route = secureMutationRoute({
      bodySchema: z.object({ name: z.string() }).strict(),
      decorateResponse: noStore,
      handler,
      policy: adminMutationPolicy(),
      preParse,
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(429)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(preParse).toHaveBeenCalledWith(
      expect.objectContaining({
        context: expect.objectContaining({ requestId: 'request-1' }),
      }),
    )
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects invalid route params before the handler runs', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler,
      paramsSchema: z.object({ id: z.coerce.number().int() }).strict(),
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}), {
      params: Promise.resolve({ id: 'abc' }),
    })

    expect(response.status).toBe(400)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
  })

  it('rejects invalid JSON before body-dependent policy and handler work', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      bodySchema: z.object({ name: z.string() }).strict(),
      decorateErrorResponse: response => {
        response.headers.set('Cache-Control', 'public, max-age=60')
        response.headers.set('X-Error-Decorated', 'true')
        return response
      },
      decorateResponse: noStore,
      handler,
      policy: requirementsMutationPolicy(() => ({
        kind: 'generate_requirements',
      })),
    })

    const response = await route(
      new Request('http://localhost/api/example', {
        body: '{',
        method: 'POST',
      }),
    )

    expect(response.status).toBe(400)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Error-Decorated')).toBe('true')
    expect(authState.assertAuthorized).not.toHaveBeenCalled()
    expect(handler).not.toHaveBeenCalled()
  })

  it('runs requirements authorization before the handler', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      handler,
      policy: requirementsMutationPolicy({ kind: 'generate_requirements' }),
    })

    await route(jsonRequest({}))

    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      { kind: 'generate_requirements' },
      expect.objectContaining({ requestId: 'request-1' }),
    )
    expect(authState.assertAuthorized.mock.invocationCallOrder[0]).toBeLessThan(
      handler.mock.invocationCallOrder[0],
    )
  })

  it('does not fail successful mutations when background actor refresh fails', async () => {
    const refreshQuery = vi.fn(async () => {
      throw new Error('refresh failed')
    })
    auditState.getRequestSqlServerDataSource.mockResolvedValueOnce({
      query: refreshQuery,
    })
    authState.createRequestContext.mockResolvedValueOnce({
      ...context([]),
      actor: {
        ...context([]).actor,
        email: 'ada@example.test',
        familyName: 'Admin',
        givenName: 'Ada',
      },
    })
    const route = secureMutationRoute({
      handler: () => NextResponse.json({ ok: true }),
      policy: requirementsMutationPolicy({ kind: 'generate_requirements' }),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(200)
    await Promise.resolve()
    await Promise.resolve()
    expect(refreshQuery).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE person'),
      expect.arrayContaining(['SE5560000001-admin1', 'Ada', 'Admin']),
    )
  })

  it('decorates handler-returned 404 responses without scheduling background refresh', async () => {
    authState.createRequestContext.mockResolvedValueOnce({
      ...context([]),
      actor: {
        ...context([]).actor,
        email: 'ada@example.test',
        familyName: 'Admin',
        givenName: 'Ada',
      },
    })
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler: () =>
        NextResponse.json(
          { error: 'Not found' },
          { headers: { 'Cache-Control': 'public, max-age=60' }, status: 404 },
        ),
      policy: authenticatedMutationPolicy('example.missing'),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(404)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    await Promise.resolve()
    await Promise.resolve()
    expect(auditState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
  })

  it('allows a signed-in actor without roles under the session policy', async () => {
    authState.createRequestContext.mockResolvedValueOnce(context([]))
    const route = secureMutationRoute({
      bodySchema: z.object({ name: z.string() }),
      handler: ({ body }) => NextResponse.json({ saved: body.name }),
      policy: authenticatedMutationPolicy('example.update'),
    })

    const response = await route(jsonRequest({ name: 'Example' }))

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ saved: 'Example' })
    expect(authState.assertAuthorized).not.toHaveBeenCalled()
  })

  it('audits a missing session before reading the body or invoking the handler', async () => {
    const actorContext = context([])
    authState.createRequestContext.mockResolvedValueOnce({
      ...actorContext,
      actor: { ...actorContext.actor, isAuthenticated: false },
    })
    const bodyReader = vi.fn()
    const handler = vi.fn()
    const route = secureMutationRoute({
      bodyReader,
      handler,
      policy: authenticatedMutationPolicy('example.update'),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(401)
    expect(bodyReader).not.toHaveBeenCalled()
    expect(handler).not.toHaveBeenCalled()
    expect(auditState.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO action_audit_events'),
      expect.arrayContaining(['example.update.denied', 'session', 'denied']),
    )
  })

  it('returns policy denials without running the handler', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler,
      policy: customMutationPolicy('deny', () => {
        throw forbiddenError('Nope')
      }),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(403)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
    expect(auditState.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO action_audit_events'),
      expect.arrayContaining(['deny.denied', 'custom', 'denied']),
    )
  })

  it('returns a sanitized internal error when policy denial evidence cannot persist', async () => {
    auditState.query.mockRejectedValueOnce(
      new Error('DATABASE_URL password=supersecret rejected the audit insert'),
    )
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      handler,
      policy: customMutationPolicy('deny', () => {
        throw forbiddenError('Nope')
      }),
    })

    const response = await route(jsonRequest({}))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toEqual({
      code: 'internal',
      error: 'An internal error occurred',
    })
    expect(JSON.stringify(body)).not.toContain('supersecret')
    expect(handler).not.toHaveBeenCalled()

    const events = infoSpy.mock.calls.map(
      (call: unknown[]) =>
        JSON.parse(String(call[0])) as Record<string, unknown>,
    )
    expect(events).toEqual([
      expect.objectContaining({
        detail: expect.objectContaining({
          auditFailure: 'denied_action_audit_write_failed',
          policyKind: 'custom',
        }),
        event: 'auth.authorization.denied.audit_failed',
      }),
    ])
    expect(JSON.stringify(events)).not.toContain('supersecret')
  })

  it('retains a denied audit SQL failure reference while keeping the mutation blocked', async () => {
    auditState.query.mockRejectedValueOnce(
      Object.assign(
        new Error('Invalid object name action_audit_events password=private'),
        {
          name: 'QueryFailedError',
          driverError: { number: 208 },
        },
      ),
    )
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      handler,
      policy: customMutationPolicy('deny', () => {
        throw forbiddenError('Nope')
      }),
    })
    try {
      const response = await route(jsonRequest({}))
      const body = await response.json()
      expect(response.status).toBe(500)
      expect(body).toMatchObject({
        code: 'sql_failure',
        correlationId: 'correlation-1',
        timestamp: expect.any(String),
      })
      expect(handler).not.toHaveBeenCalled()
      expect(JSON.stringify(body)).not.toMatch(
        /action_audit_events|private|stack|cause/,
      )
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
        correlation_id: body.correlationId,
        timestamp: body.timestamp,
        error: { sql: { number: 208 } },
      })
      expect(JSON.stringify(log.mock.calls)).not.toContain('private')
      expect(
        infoSpy.mock.calls.map((call: unknown[]) =>
          JSON.parse(String(call[0])),
        ),
      ).toEqual([
        expect.objectContaining({
          event: 'auth.authorization.denied.audit_failed',
        }),
      ])
    } finally {
      log.mockRestore()
    }
  })

  it('returns a sanitized internal error when unauthenticated denial evidence cannot persist', async () => {
    adminAuditState.createAdminPrivilegedAuditContext.mockResolvedValueOnce({
      ...context([]),
      actor: { ...context([]).actor, isAuthenticated: false },
    })
    auditState.getRequestSqlServerDataSource.mockRejectedValueOnce(
      new Error('DATABASE_URL password=supersecret is unavailable'),
    )
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      handler,
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))
    const body = await response.json()

    expect(response.status).toBe(500)
    expect(body).toEqual({
      code: 'internal',
      error: 'An internal error occurred',
    })
    expect(JSON.stringify(body)).not.toContain('supersecret')
    expect(handler).not.toHaveBeenCalled()
  })

  it('maps CSRF failures from context creation', async () => {
    adminAuditState.createAdminPrivilegedAuditContext.mockRejectedValueOnce(
      new CsrfError('Cross-origin request rejected.'),
    )
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler,
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(403)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
  })

  it('decorates unexpected context-creation errors', async () => {
    adminAuditState.createAdminPrivilegedAuditContext.mockRejectedValueOnce(
      new Error('Context creation failed'),
    )
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler,
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
  })

  it('maps unexpected handler errors to sanitized 500 responses', async () => {
    const route = secureMutationRoute({
      decorateResponse: noStore,
      handler: () => {
        throw new Error('SELECT token FROM sessions')
      },
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it.each(['development', 'production'])(
    'keeps SQL details restricted and avoids repeating uncertain commits in %s',
    async environment => {
      vi.stubEnv('NODE_ENV', environment)
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      const handler = vi.fn(() => {
        throw Object.assign(
          new Error('COMMIT outcome unavailable password=private'),
          { name: 'TransactionError', code: 'EABORT' },
        )
      })
      try {
        const route = secureMutationRoute({
          handler,
          policy: adminMutationPolicy(),
        })
        const response = await route(jsonRequest({}))
        const body = await response.json()
        expect(response.status).toBe(500)
        expect(body).toMatchObject({
          code: 'sql_failure',
          correlationId: expect.any(String),
          timestamp: expect.any(String),
        })
        expect(JSON.stringify(body)).not.toMatch(/COMMIT|private|debugMessage/)
        expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
          correlation_id: body.correlationId,
          error: { sql: { code: 'EABORT' } },
        })
        expect(handler).toHaveBeenCalledTimes(1)
      } finally {
        log.mockRestore()
        vi.unstubAllEnvs()
      }
    },
  )

  it('exposes an explicit safe handler-error message without exposing internal details', async () => {
    const route = secureMutationRoute({
      errorMessage: 'Failed to perform action.',
      handler: () => {
        throw Object.assign(new Error('provider token=secret failed'), {
          safeMessage: 'The configured provider rejected the request.',
        })
      },
      policy: adminMutationPolicy(),
    })

    const response = await route(jsonRequest({}))

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      error: 'The configured provider rejected the request.',
    })
  })

  it('preserves framework-default cache behavior after route decoration', async () => {
    const route = secureMutationRoute({
      handler: () =>
        NextResponse.json(
          { ok: true },
          { headers: { 'Cache-Control': 'private, max-age=60' } },
        ),
      policy: adminMutationPolicy(),
    })

    const response = await route(
      jsonRequest({}, 'POST', 'http://localhost/api/requirements'),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=60')
  })

  it('applies a registered no-cache policy to unexpected wrapper exits', async () => {
    const route = secureMutationRoute({
      handler: () => {
        throw new Error('Provider failed')
      },
      policy: adminMutationPolicy(),
    })

    const response = await route(
      jsonRequest(
        {},
        'POST',
        'http://localhost/api/ai/generate-requirement-import',
      ),
    )

    expect(response.status).toBe(500)
    expect(response.headers.get('Cache-Control')).toBe('no-cache')
  })
})

describe('secureLogoutMutationRoute', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    adminAuditState.createAdminPrivilegedAuditContext.mockResolvedValue(
      context(),
    )
    authState.createRequestContext.mockResolvedValue(context())
  })

  it('requires request context before logout handler work', async () => {
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureLogoutMutationRoute(handler)

    const response = await route(
      jsonRequest({}, 'POST', 'http://localhost/api/auth/logout'),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(authState.createRequestContext).toHaveBeenCalled()
    expect(handler).toHaveBeenCalled()
  })

  it('applies logout response policy when context creation fails', async () => {
    authState.createRequestContext.mockRejectedValueOnce(
      new CsrfError('Cross-origin request rejected.'),
    )
    const handler = vi.fn(() => NextResponse.json({ ok: true }))
    const route = secureLogoutMutationRoute(handler)

    const response = await route(
      jsonRequest({}, 'POST', 'http://localhost/api/auth/logout'),
    )

    expect(response.status).toBe(403)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(handler).not.toHaveBeenCalled()
  })
})
