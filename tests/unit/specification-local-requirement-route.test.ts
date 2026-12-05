import { NextRequest } from 'next/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockDb = {}
const authState = vi.hoisted(() => ({
  assertAuthorized: vi.fn(),
  createRequestContext: vi.fn(),
  getRequestSqlServerDataSource: vi.fn(),
  recordDeniedActionAuditEvent: vi.fn(),
}))
const mockContext = {
  actor: {
    displayName: 'Route Tester',
    hsaId: 'SE5560000001-route',
    id: 'route-test',
    isAuthenticated: true,
    roles: ['RequirementsEditor'],
    source: 'oidc',
  },
  correlationId: 'correlation-1',
  requestId: 'request-1',
  source: 'rest',
}

const mocks = {
  createSpecificationLocalRequirement: vi.fn(),
  deleteSpecificationLocalRequirement: vi.fn(),
  getSpecificationById: vi.fn(),
  getSpecificationLocalRequirementDetail: vi.fn(),
  updateSpecificationLocalRequirement: vi.fn(),
}

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: authState.getRequestSqlServerDataSource,
}))

vi.mock('@/lib/audit/action-audit', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/audit/action-audit')>()
  return {
    ...actual,
    recordDeniedActionAuditEvent: authState.recordDeniedActionAuditEvent,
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

vi.mock('@/lib/dal/requirements-specifications', () => ({
  createSpecificationLocalRequirement: (...args: unknown[]) =>
    mocks.createSpecificationLocalRequirement(...args),
  deleteSpecificationLocalRequirement: (...args: unknown[]) =>
    mocks.deleteSpecificationLocalRequirement(...args),
  getSpecificationById: (...args: unknown[]) =>
    mocks.getSpecificationById(...args),
  getSpecificationLocalRequirementDetail: (...args: unknown[]) =>
    mocks.getSpecificationLocalRequirementDetail(...args),
  updateSpecificationLocalRequirement: (...args: unknown[]) =>
    mocks.updateSpecificationLocalRequirement(...args),
}))

import {
  DELETE,
  GET,
  PUT,
} from '@/app/api/requirements-specifications/[id]/local-requirements/[localRequirementId]/route'
import { POST as postLocalRequirement } from '@/app/api/requirements-specifications/[id]/local-requirements/route'
import {
  forbiddenError,
  notFoundError,
  RequirementsServiceError,
} from '@/lib/requirements/errors'

function makeParams(id: string, localRequirementId: string) {
  return { params: Promise.resolve({ id, localRequirementId }) }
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

describe('requirements-specifications/[id]/local-requirements/[localRequirementId] route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    authState.assertAuthorized.mockResolvedValue(undefined)
    authState.createRequestContext.mockResolvedValue(mockContext)
    authState.getRequestSqlServerDataSource.mockResolvedValue(mockDb)
    mocks.getSpecificationById.mockResolvedValue({ id: 5 })
    mocks.getSpecificationLocalRequirementDetail.mockResolvedValue({
      description: 'Local requirement',
      id: 41,
      itemRef: 'local:41',
    })
    mocks.updateSpecificationLocalRequirement.mockResolvedValue({
      description: 'Updated local requirement',
      id: 41,
      itemRef: 'local:41',
    })
  })

  it.each([
    { method: 'POST', route: postLocalRequirement },
    { method: 'PUT', route: PUT },
    { method: 'DELETE', route: DELETE },
  ])(
    'rejects a revoked assignment after reading local-requirement $method',
    async ({ method, route }) => {
      authState.assertAuthorized
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(forbiddenError('Assignment revoked'))
      const base =
        'http://localhost/api/requirements-specifications/5/local-requirements'
      const request = new NextRequest(method === 'POST' ? base : base + '/41', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          method === 'DELETE'
            ? {}
            : { description: 'Local requirement', verifiable: true },
        ),
      })
      const params =
        method === 'POST'
          ? { params: Promise.resolve({ id: '5' }) }
          : makeParams('5', '41')
      const response = await route(request, params)
      expect(response.status).toBe(403)
      expect(request.bodyUsed).toBe(true)
      expect(authState.recordDeniedActionAuditEvent).toHaveBeenCalledOnce()
      expect(mocks.createSpecificationLocalRequirement).not.toHaveBeenCalled()
      expect(mocks.updateSpecificationLocalRequirement).not.toHaveBeenCalled()
      expect(mocks.deleteSpecificationLocalRequirement).not.toHaveBeenCalled()
    },
  )

  it('returns an existing specification-local requirement detail', async () => {
    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      description: 'Local requirement',
      id: 41,
    })
    expect(mocks.getSpecificationLocalRequirementDetail).toHaveBeenCalledWith(
      mockDb,
      5,
      41,
    )
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      {
        childId: 41,
        childKind: 'specification_local_requirement',
        kind: 'get_specification_child',
        specificationId: 5,
      },
      expect.objectContaining({ requestId: 'request-1' }),
    )
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('denies a foreign local requirement before any child payload is read', async () => {
    authState.assertAuthorized.mockRejectedValueOnce(
      forbiddenError('Specification read denied'),
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(403)
    expect(mocks.getSpecificationById).not.toHaveBeenCalled()
    expect(mocks.getSpecificationLocalRequirementDetail).not.toHaveBeenCalled()
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rethrows unexpected authorization failures before reading local requirement details', async () => {
    authState.assertAuthorized.mockRejectedValueOnce(
      new Error('database offline'),
    )

    await expect(
      GET(
        new NextRequest(
          'http://localhost/api/requirements-specifications/5/local-requirements/41',
        ),
        makeParams('5', '41'),
      ),
    ).rejects.toThrow('database offline')
    expect(mocks.getSpecificationLocalRequirementDetail).not.toHaveBeenCalled()
  })

  it('returns not found when the detail or owning specification is missing', async () => {
    mocks.getSpecificationLocalRequirementDetail.mockResolvedValueOnce(null)
    const missingDetail = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )
    authState.assertAuthorized.mockRejectedValueOnce(notFoundError('Not found'))
    const missingSpecification = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/404/local-requirements/41',
      ),
      makeParams('404', '41'),
    )

    expect(missingDetail.status).toBe(404)
    await expect(missingDetail.json()).resolves.toEqual({ error: 'Not found' })
    expect(missingSpecification.status).toBe(404)
    await expect(missingSpecification.json()).resolves.toEqual({
      code: 'not_found',
      error: 'Not found',
    })
  })

  it('rejects invalid detail route parameters before querying', async () => {
    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/x/local-requirements/41',
      ),
      makeParams('x', '41'),
    )

    expect(response.status).toBe(400)
    expect(mocks.getSpecificationById).not.toHaveBeenCalled()
  })

  it('returns a JSON 500 when deleting a specification-local requirement fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    mocks.deleteSpecificationLocalRequirement.mockRejectedValue(
      new Error('delete failed'),
    )

    try {
      const response = await DELETE(
        new NextRequest(
          'http://localhost/api/requirements-specifications/5/local-requirements/41',
        ),
        makeParams('5', '41'),
      )

      expect(response.status).toBe(500)
      await expect(response.json()).resolves.toEqual({
        error: 'Failed to delete specification-local requirement',
      })
      expect(mocks.deleteSpecificationLocalRequirement).toHaveBeenCalledWith(
        mockDb,
        5,
        41,
        {
          actorHsaId: mockContext.actor.hsaId,
          authorizeDeviationEndings: undefined,
        },
      )
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Failed to delete specification-local requirement',
        expect.objectContaining({
          error: expect.objectContaining({
            message: 'delete failed',
          }),
        }),
      )
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('maps requirements service errors when deleting a specification-local requirement fails', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    mocks.deleteSpecificationLocalRequirement.mockRejectedValue(
      new RequirementsServiceError('conflict', 'Requirement is still linked'),
    )

    try {
      const response = await DELETE(
        new NextRequest(
          'http://localhost/api/requirements-specifications/5/local-requirements/41',
        ),
        makeParams('5', '41'),
      )

      expect(response.status).toBe(409)
      await expect(response.json()).resolves.toEqual({
        code: 'conflict',
        error: 'Requirement is still linked',
      })
      expect(mocks.deleteSpecificationLocalRequirement).toHaveBeenCalledWith(
        mockDb,
        5,
        41,
        {
          actorHsaId: mockContext.actor.hsaId,
          authorizeDeviationEndings: undefined,
        },
      )
      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('rejects requirement package links when updating a specification-local requirement', async () => {
    const response = await PUT(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
        {
          body: JSON.stringify({
            description: 'Updated local requirement',
            requirementPackageIds: [13],
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'PUT',
        },
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, '$')
    expect(mocks.updateSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('updates a specification-local requirement and applies nullable defaults', async () => {
    const response = await PUT(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
        {
          body: JSON.stringify({
            description: 'Updated local requirement',
            normReferenceIds: [3],
            verifiable: false,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'PUT',
        },
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({ ok: true })
    expect(mocks.updateSpecificationLocalRequirement).toHaveBeenCalledWith(
      mockDb,
      5,
      41,
      expect.objectContaining({
        acceptanceCriteria: null,
        needsReferenceId: null,
        normReferenceIds: [3],
        priorityLevelId: null,
        qualityCharacteristicId: null,
        requirementCategoryId: null,
        requirementTypeId: null,
      }),
      mockContext.actor.hsaId,
      { authorizeDeviationEndings: undefined },
    )
  })

  it.each([
    new RequirementsServiceError('conflict', 'Update conflict'),
    new Error('update failed'),
  ])('maps update failure %s to a stable response', async error => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    mocks.updateSpecificationLocalRequirement.mockRejectedValueOnce(error)

    try {
      const response = await PUT(
        new NextRequest(
          'http://localhost/api/requirements-specifications/5/local-requirements/41',
          {
            body: JSON.stringify({
              description: 'Updated local requirement',
              normReferenceIds: [],
              verifiable: true,
            }),
            headers: { 'Content-Type': 'application/json' },
            method: 'PUT',
          },
        ),
        makeParams('5', '41'),
      )

      expect(response.status).toBe(
        error instanceof RequirementsServiceError ? 409 : 500,
      )
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('returns not found when update ownership no longer exists', async () => {
    mocks.getSpecificationById.mockResolvedValueOnce(null)

    const response = await PUT(
      new NextRequest(
        'http://localhost/api/requirements-specifications/404/local-requirements/41',
        {
          body: JSON.stringify({
            description: 'Updated local requirement',
            normReferenceIds: [],
            verifiable: true,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'PUT',
        },
      ),
      makeParams('404', '41'),
    )

    expect(response.status).toBe(404)
    expect(mocks.updateSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('creates a specification-local requirement using the authorized route DB', async () => {
    const createdLocalRequirement = {
      description: 'New local requirement',
      id: 41,
      itemRef: 'local:41',
      uniqueId: 'LOCAL-001',
    }
    mocks.createSpecificationLocalRequirement.mockResolvedValueOnce(
      createdLocalRequirement,
    )

    const response = await postLocalRequirement(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements',
        {
          body: JSON.stringify({
            description: 'New local requirement',
            verifiable: true,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      { params: Promise.resolve({ id: '5' }) },
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toEqual({
      localRequirement: createdLocalRequirement,
      ok: true,
    })
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      {
        kind: 'manage_specification_local_requirement',
        operation: 'create',
        specificationId: 5,
      },
      expect.objectContaining({ requestId: 'request-1' }),
    )
    expect(mocks.getSpecificationById).toHaveBeenCalledWith(mockDb, 5)
    expect(mocks.createSpecificationLocalRequirement).toHaveBeenCalledWith(
      mockDb,
      5,
      expect.objectContaining({
        description: 'New local requirement',
        normReferenceIds: [],
        verifiable: true,
      }),
    )
  })

  it('rejects requirement package links when creating a specification-local requirement', async () => {
    const response = await postLocalRequirement(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements',
        {
          body: JSON.stringify({
            description: 'New local requirement',
            requirementPackageIds: [13],
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      { params: Promise.resolve({ id: '5' }) },
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, '$')
    expect(mocks.createSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it.each([
    new RequirementsServiceError('conflict', 'Create conflict'),
    new Error('create failed'),
  ])('maps create failure %s to a stable response', async error => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)
    mocks.createSpecificationLocalRequirement.mockRejectedValueOnce(error)

    try {
      const response = await postLocalRequirement(
        new NextRequest(
          'http://localhost/api/requirements-specifications/5/local-requirements',
          {
            body: JSON.stringify({
              description: 'New local requirement',
              normReferenceIds: [],
              verifiable: true,
            }),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
          },
        ),
        { params: Promise.resolve({ id: '5' }) },
      )

      expect(response.status).toBe(
        error instanceof RequirementsServiceError ? 409 : 500,
      )
    } finally {
      consoleErrorSpy.mockRestore()
    }
  })

  it('returns not found when create ownership no longer exists', async () => {
    mocks.getSpecificationById.mockResolvedValueOnce(null)

    const response = await postLocalRequirement(
      new NextRequest(
        'http://localhost/api/requirements-specifications/404/local-requirements',
        {
          body: JSON.stringify({
            description: 'New local requirement',
            normReferenceIds: [],
            verifiable: true,
          }),
          headers: { 'Content-Type': 'application/json' },
          method: 'POST',
        },
      ),
      { params: Promise.resolve({ id: '404' }) },
    )

    expect(response.status).toBe(404)
    expect(mocks.createSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('returns 400 when localRequirementId is not a positive integer', async () => {
    const response = await DELETE(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/abc',
      ),
      makeParams('5', 'abc'),
    )

    expect(response.status).toBe(400)
    await expectInvalidRequest(response, 'localRequirementId')
    expect(mocks.deleteSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('returns 404 when the specification id does not resolve', async () => {
    mocks.getSpecificationById.mockResolvedValueOnce(null)

    const response = await DELETE(
      new NextRequest(
        'http://localhost/api/requirements-specifications/404/local-requirements/41',
      ),
      makeParams('404', '41'),
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Not found' })
    expect(mocks.deleteSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('returns 404 when the requirement was not deleted', async () => {
    mocks.deleteSpecificationLocalRequirement.mockResolvedValueOnce(false)

    const response = await DELETE(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({ error: 'Not found' })
    expect(mocks.deleteSpecificationLocalRequirement).toHaveBeenCalledWith(
      mockDb,
      5,
      41,
      {
        actorHsaId: mockContext.actor.hsaId,
        authorizeDeviationEndings: undefined,
      },
    )
  })

  it('returns 403 and records an audit denial when specification-local requirement deletion is not authorized', async () => {
    authState.assertAuthorized.mockRejectedValueOnce(
      forbiddenError('Missing specification-local requirement permission'),
    )

    const response = await DELETE(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({
      code: 'forbidden',
      error: 'Forbidden',
    })
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      {
        kind: 'manage_specification_local_requirement',
        localRequirementId: 41,
        operation: 'delete',
        specificationId: 5,
      },
      expect.objectContaining({ requestId: 'request-1' }),
    )
    expect(authState.getRequestSqlServerDataSource).toHaveBeenCalledTimes(1)
    expect(authState.recordDeniedActionAuditEvent).toHaveBeenCalledWith(
      mockDb,
      expect.objectContaining({ requestId: 'request-1' }),
      expect.objectContaining({
        action: 'requirements.authorization.denied',
        targetKind: 'requirements',
      }),
    )
    expect(mocks.deleteSpecificationLocalRequirement).not.toHaveBeenCalled()
  })

  it('returns 200 when the requirement was deleted', async () => {
    mocks.deleteSpecificationLocalRequirement.mockResolvedValueOnce(true)

    const response = await DELETE(
      new NextRequest(
        'http://localhost/api/requirements-specifications/5/local-requirements/41',
      ),
      makeParams('5', '41'),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({ ok: true })
    expect(authState.assertAuthorized).toHaveBeenCalledWith(
      {
        kind: 'manage_specification_local_requirement',
        localRequirementId: 41,
        operation: 'delete',
        specificationId: 5,
      },
      expect.objectContaining({ requestId: 'request-1' }),
    )
    expect(mocks.deleteSpecificationLocalRequirement).toHaveBeenCalledWith(
      mockDb,
      5,
      41,
      {
        actorHsaId: mockContext.actor.hsaId,
        authorizeDeviationEndings: undefined,
      },
    )
  })
})
