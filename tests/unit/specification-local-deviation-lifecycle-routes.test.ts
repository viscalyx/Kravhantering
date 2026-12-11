import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forbiddenError, validationError } from '@/lib/requirements/errors'

const routeState = vi.hoisted(() => ({
  assertAuthorized: vi.fn(),
  createDefaultAuthorizationService: vi.fn(),
  createRequestContext: vi.fn(),
  getRequestSqlServerDataSource: vi.fn(),
  recordSpecificationLocalDecision: vi.fn(),
  recordDeniedActionAuditEvent: vi.fn(),
  requestSpecificationLocalReview: vi.fn(),
  requireHumanActorSnapshot: vi.fn(),
  revertSpecificationLocalToDraft: vi.fn(),
}))

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: routeState.getRequestSqlServerDataSource,
}))

vi.mock('@/lib/audit/action-audit', () => ({
  recordDeniedActionAuditEvent: routeState.recordDeniedActionAuditEvent,
}))

vi.mock('@/lib/dal/deviations', () => ({
  DEVIATION_APPROVED: 1,
  DEVIATION_REJECTED: 2,
  recordSpecificationLocalDecision: routeState.recordSpecificationLocalDecision,
  requestSpecificationLocalReview: routeState.requestSpecificationLocalReview,
  revertSpecificationLocalToDraft: routeState.revertSpecificationLocalToDraft,
}))

vi.mock('@/lib/requirements/auth', () => ({
  createDefaultAuthorizationService:
    routeState.createDefaultAuthorizationService,
  createRequestContext: routeState.createRequestContext,
  requireHumanActorSnapshot: routeState.requireHumanActorSnapshot,
}))

import { POST as postDecision } from '@/app/api/specification-local-deviations/[id]/decision/route'
import { POST as postRequestReview } from '@/app/api/specification-local-deviations/[id]/request-review/route'
import { POST as postRevertToDraft } from '@/app/api/specification-local-deviations/[id]/revert-to-draft/route'
import { RequirementsServiceError } from '@/lib/requirements/errors'

const mockDb = {}

function makeParams(id: string) {
  return { params: Promise.resolve({ id }) }
}

async function expectInvalidRequest(
  response: Response,
  path?: string,
): Promise<void> {
  const body = (await response.json()) as {
    error: string
    issues: Array<{ path: string }>
  }
  expect(body.error).toBe('Invalid request')
  expect(body.issues.length).toBeGreaterThan(0)
  if (path) {
    expect(body.issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ path })]),
    )
  }
}

describe('specification-local deviation lifecycle routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeState.assertAuthorized.mockResolvedValue(undefined)
    routeState.createDefaultAuthorizationService.mockReturnValue({
      assertAuthorized: routeState.assertAuthorized,
    })
    routeState.getRequestSqlServerDataSource.mockResolvedValue(mockDb)
    routeState.createRequestContext.mockResolvedValue({
      actor: {
        displayName: 'Reviewer',
        hsaId: 'SE5560000001-reviewer1',
        id: 'reviewer-sub',
        isAuthenticated: true,
        roles: ['Reviewer'],
        source: 'oidc',
      },
      correlationId: 'corr-1',
      requestId: 'req-1',
      source: 'rest',
    })
    routeState.requireHumanActorSnapshot.mockReturnValue({
      displayName: 'Reviewer',
      hsaId: 'SE5560000001-reviewer1',
    })
  })

  it('request-review returns JSON 500 when DB acquisition fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    routeState.getRequestSqlServerDataSource.mockRejectedValueOnce(
      new Error('db offline'),
    )

    try {
      const response = await postRequestReview(
        new Request(
          'https://example.test/api/specification-local-deviations/1/request-review',
          {
            method: 'POST',
          },
        ),
        makeParams('1'),
      )

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
        error:
          'The operation could not be confirmed. Check saved state before repeating the operation.',
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('accepts an empty streamed review request from the HTTP transport', async () => {
    const response = await postRequestReview(
      new Request(
        'https://example.test/api/specification-local-deviations/1/request-review',
        {
          method: 'POST',
          body: new ReadableStream({
            start(controller) {
              controller.close()
            },
          }),
          duplex: 'half',
        } as RequestInit,
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.requestSpecificationLocalReview).toHaveBeenCalledWith(
      mockDb,
      1,
      { agreementId: undefined },
    )
  })

  it('request-review propagates requirements service errors', async () => {
    routeState.requestSpecificationLocalReview.mockRejectedValueOnce(
      new RequirementsServiceError('conflict', 'Already requested'),
    )

    const response = await postRequestReview(
      new Request(
        'https://example.test/api/specification-local-deviations/1/request-review',
        {
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      code: 'conflict',
      error: 'Already requested',
    })
  })

  it('decision returns JSON 500 when DB acquisition fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    routeState.getRequestSqlServerDataSource.mockRejectedValueOnce(
      new Error('db offline'),
    )

    try {
      const response = await postDecision(
        new NextRequest(
          'https://example.test/api/specification-local-deviations/1/decision',
          {
            body: JSON.stringify({
              decision: 1,
              decisionMotivation: 'Looks good',
            }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          },
        ),
        makeParams('1'),
      )

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
        error:
          'The operation could not be confirmed. Check saved state before repeating the operation.',
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('decision returns 200 and delegates to the DAL on success', async () => {
    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({
            decision: 1,
            decisionMotivation: 'Looks good',
            conditions: 'Review access weekly',
            validThrough: '2099-09-30',
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.assertAuthorized).toHaveBeenCalledWith(
      {
        deviationId: 1,
        deviationKind: 'specification-local',
        kind: 'manage_deviation',
        operation: 'record_decision',
      },
      expect.any(Object),
    )
    expect(routeState.recordSpecificationLocalDecision).toHaveBeenCalledWith(
      mockDb,
      1,
      {
        decision: 1,
        decisionMotivation: 'Looks good',
        conditions: 'Review access weekly',
        validThrough: '2099-09-30',
        decidedBy: 'Reviewer',
        decidedByHsaId: 'SE5560000001-reviewer1',
      },
    )
  })

  it('decision rejects non-reviewers before delegating to the DAL', async () => {
    routeState.assertAuthorized.mockRejectedValueOnce(
      forbiddenError('Reviewer role is required for this decision', {
        reason: 'reviewer_required',
        requiredRoles: ['Reviewer'],
      }),
    )

    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({
            decision: 1,
            decisionMotivation: 'Looks good',
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
  })

  it('decision rejects missing human actors before delegating to the DAL', async () => {
    routeState.requireHumanActorSnapshot.mockImplementationOnce(() => {
      throw validationError(
        'Authenticated actor with a verified HSA-id is required for this write',
        { reason: 'missing_actor_hsa_id' },
      )
    })

    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({
            decision: 1,
            decisionMotivation: 'Looks good',
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
  })

  it('decision propagates requirements service errors', async () => {
    routeState.recordSpecificationLocalDecision.mockRejectedValueOnce(
      new RequirementsServiceError('conflict', 'Already decided'),
    )

    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({
            decision: 2,
            decisionMotivation: 'Rejected',
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      code: 'conflict',
      error: 'Already decided',
    })
  })

  it('decision returns 400 for invalid ids before opening the DB', async () => {
    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/abc/decision',
        {
          body: JSON.stringify({
            decision: 1,
            decisionMotivation: 'Looks good',
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('abc'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'id')
    expect(routeState.getRequestSqlServerDataSource).not.toHaveBeenCalled()
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
  })

  it('decision returns 400 for invalid JSON bodies', async () => {
    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: '{',
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, '$')
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
  })

  it('decision returns 400 when required fields are missing', async () => {
    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({ decision: 1 }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'decisionMotivation')
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
  })

  it('decision returns 400 when required fields have invalid types', async () => {
    const response = await postDecision(
      new NextRequest(
        'https://example.test/api/specification-local-deviations/1/decision',
        {
          body: JSON.stringify({
            decision: 'approve',
            decisionMotivation: ['Looks good'],
            decidedBy: 123,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'decision')
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
  })

  it('revert-to-draft returns JSON 500 when DB acquisition fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    routeState.getRequestSqlServerDataSource.mockRejectedValueOnce(
      new Error('db offline'),
    )

    try {
      const response = await postRevertToDraft(
        new Request(
          'https://example.test/api/specification-local-deviations/1/revert-to-draft',
          {
            method: 'POST',
          },
        ),
        makeParams('1'),
      )

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
        error:
          'The operation could not be confirmed. Check saved state before repeating the operation.',
      })
      expect(consoleErrorSpy).toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('revert-to-draft returns 200 and delegates to the DAL on success', async () => {
    const response = await postRevertToDraft(
      new Request(
        'https://example.test/api/specification-local-deviations/1/revert-to-draft',
        {
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(routeState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(routeState.revertSpecificationLocalToDraft).toHaveBeenCalledWith(
      mockDb,
      1,
      { agreementId: undefined },
    )
  })

  it('revert-to-draft propagates requirements service errors', async () => {
    routeState.revertSpecificationLocalToDraft.mockRejectedValueOnce(
      new RequirementsServiceError('conflict', 'Not in review'),
    )

    const response = await postRevertToDraft(
      new Request(
        'https://example.test/api/specification-local-deviations/1/revert-to-draft',
        {
          method: 'POST',
        },
      ),
      makeParams('1'),
    )

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      code: 'conflict',
      error: 'Not in review',
    })
  })

  it.each([
    {
      failureMock: routeState.requestSpecificationLocalReview,
      invoke: () =>
        postRequestReview(
          new Request(
            'https://example.test/api/specification-local-deviations/1/request-review',
            { method: 'POST' },
          ),
          makeParams('1'),
        ),
    },
    {
      failureMock: routeState.recordSpecificationLocalDecision,
      invoke: () =>
        postDecision(
          new NextRequest(
            'https://example.test/api/specification-local-deviations/1/decision',
            {
              body: JSON.stringify({
                decision: 1,
                decisionMotivation: 'Looks good',
              }),
              headers: { 'Content-Type': 'application/json' },
              method: 'POST',
            },
          ),
          makeParams('1'),
        ),
    },
    {
      failureMock: routeState.revertSpecificationLocalToDraft,
      invoke: () =>
        postRevertToDraft(
          new Request(
            'https://example.test/api/specification-local-deviations/1/revert-to-draft',
            { method: 'POST' },
          ),
          makeParams('1'),
        ),
    },
  ])(
    'sanitizes unexpected lifecycle persistence failures',
    async ({ failureMock, invoke }) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => undefined)
      failureMock.mockRejectedValueOnce(new Error('database secret'))

      const response = await invoke()

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
        error:
          'The operation could not be confirmed. Check saved state before repeating the operation.',
      })
      expect(consoleError).toHaveBeenCalled()
    },
  )
  it.each([{ conditions: 'x'.repeat(10001) }, { validThrough: '2099-02-30' }])(
    'rejects malformed local approval terms before the DAL',
    async invalid => {
      const response = await postDecision(
        new NextRequest(
          'https://example.test/api/specification-local-deviations/1/decision',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              decision: 1,
              decisionMotivation: 'Permission',
              ...invalid,
            }),
          },
        ),
        makeParams('1'),
      )
      expect(response.status).toBe(400)
      expect(routeState.recordSpecificationLocalDecision).not.toHaveBeenCalled()
    },
  )
})
