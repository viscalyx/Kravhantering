import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPLICATION_SETTINGS } from '@/lib/application-settings'
import type { RequestContext } from '@/lib/requirements/auth'
import { jsonRequest } from '@/tests/unit/helpers/route-handler-test-helpers'

const routeMocks = vi.hoisted(() => ({
  assertAuthorized: vi.fn(),
  createRequestContext: vi.fn(),
  createRequirementsRestRuntime: vi.fn(),
  deniedAudit: vi.fn(),
  executeLibraryImport: vi.fn(),
  getApplicationSettings: vi.fn(),
  getImportSchema: vi.fn(),
  logSanitizedError: vi.fn(),
  previewLibraryImport: vi.fn(),
}))

const db = { query: vi.fn() }

vi.mock('@/lib/db', () => ({
  getRequestSqlServerDataSource: vi.fn(async () => db),
}))

vi.mock('@/lib/dal/application-settings', () => ({
  getApplicationSettings: routeMocks.getApplicationSettings,
}))

vi.mock('@/lib/requirements/auth', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/requirements/auth')>()),
  createDefaultAuthorizationService: () => ({
    assertAuthorized: routeMocks.assertAuthorized,
  }),
  createRequestContext: routeMocks.createRequestContext,
}))

vi.mock('@/lib/audit/action-audit', () => ({
  recordDeniedActionAuditEvent: routeMocks.deniedAudit,
}))

vi.mock('@/lib/http/safe-errors', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/http/safe-errors')>()),
  logSanitizedError: routeMocks.logSanitizedError,
}))

vi.mock('@/lib/requirements/server', () => ({
  createRequirementsRestRuntime: routeMocks.createRequirementsRestRuntime,
}))

import { POST as executePost } from '@/app/api/requirements/import/execute/route'
import { POST as previewPost } from '@/app/api/requirements/import/preview/route'
import { GET as schemaGet } from '@/app/api/requirements/import/schema/route'
import { getRouteHandlerBrand } from '@/lib/http/response-policy'
import { forbiddenError, unauthorizedError } from '@/lib/requirements/errors'

function makeContext(isAuthenticated: boolean): RequestContext {
  return {
    actor: {
      displayName: isAuthenticated ? 'Import Tester' : '',
      hsaId: isAuthenticated ? 'SE5560000001-import' : null,
      id: isAuthenticated ? 'import-test' : null,
      isAuthenticated,
      roles: isAuthenticated ? ['RequirementsEditor'] : [],
      source: isAuthenticated ? 'oidc' : 'anonymous',
    },
    correlationId: 'correlation-import-route',
    requestId: 'request-import-route',
    source: 'rest',
  }
}

describe('requirements-library import routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeMocks.getApplicationSettings.mockResolvedValue(
      DEFAULT_APPLICATION_SETTINGS,
    )
    routeMocks.createRequestContext.mockResolvedValue(makeContext(true))
    routeMocks.previewLibraryImport.mockResolvedValue({
      previewToken: 'preview-token',
      rows: [],
      summary: { errorCount: 0, rowCount: 0, warningCount: 0 },
    })
    routeMocks.executeLibraryImport.mockResolvedValue({
      createdRows: [],
      mode: 'library',
      summary: { createdCount: 0 },
    })
    routeMocks.getImportSchema.mockResolvedValue({
      properties: { requirements: {} },
      type: 'object',
    })
    routeMocks.createRequirementsRestRuntime.mockResolvedValue({
      context: makeContext(true),
      service: {
        executeLibraryImport: routeMocks.executeLibraryImport,
        getImportSchema: routeMocks.getImportSchema,
        previewLibraryImport: routeMocks.previewLibraryImport,
      },
    })
  })

  it('keeps import mutations behind the secure route wrapper', () => {
    expect(getRouteHandlerBrand(previewPost)).toBe('mutation')
    expect(getRouteHandlerBrand(executePost)).toBe('mutation')
  })

  it('previews a library import and derives area authorization from its body', async () => {
    const payload = {
      requirements: [{ description: 'Requirement' }],
      schemaVersion: 'requirement-import.v4',
    }
    const response = await previewPost(
      jsonRequest('/api/requirements/import/preview', {
        areaId: 7,
        locale: 'sv',
        payload,
      }),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      previewToken: 'preview-token',
    })
    expect(routeMocks.previewLibraryImport).toHaveBeenCalledWith(
      makeContext(true),
      { areaId: 7, locale: 'sv', payload },
    )
    expect(routeMocks.assertAuthorized).toHaveBeenCalledWith(
      { areaId: 7, kind: 'manage_requirement', operation: 'create' },
      makeContext(true),
    )
  })

  it('rejects a preview without an area before runtime work', async () => {
    const response = await previewPost(
      jsonRequest('/api/requirements/import/preview', {
        locale: 'en',
        payload: {
          requirements: [{ description: 'Requirement' }],
          schemaVersion: 'requirement-import.v4',
        },
      }),
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({ code: 'validation' })
    expect(routeMocks.createRequirementsRestRuntime).not.toHaveBeenCalled()
  })

  it('maps preview service failures to the public HTTP error', async () => {
    routeMocks.previewLibraryImport.mockRejectedValueOnce(forbiddenError())

    const response = await previewPost(
      jsonRequest('/api/requirements/import/preview', {
        areaId: 3,
        locale: 'en',
        payload: {
          requirements: [{ description: 'Requirement' }],
          schemaVersion: 'requirement-import.v4',
        },
      }),
    )

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toMatchObject({ code: 'forbidden' })
  })

  it('records the denied import once at the authorization stage', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    routeMocks.assertAuthorized.mockRejectedValueOnce(forbiddenError())
    try {
      const response = await previewPost(
        jsonRequest('/api/requirements/import/preview', {
          areaId: 3,
          locale: 'en',
          payload: {
            requirements: [{ description: 'Requirement' }],
            schemaVersion: 'requirement-import.v4',
          },
        }),
      )
      expect(response.status).toBe(403)
      const attempts = info.mock.calls
        .flatMap(([entry]) =>
          typeof entry === 'string' && entry.startsWith('{')
            ? [JSON.parse(entry)]
            : [],
        )
        .filter(entry => entry.event === 'write.attempt.completed')
      expect(attempts).toEqual([
        expect.objectContaining({
          operation: 'import.library.preview',
          response_outcome: 'rejected',
          source: 'rest',
          stage: 'authorization',
          write_outcome: 'not_started',
        }),
      ])
    } finally {
      info.mockRestore()
    }
  })

  it('rejects preview authorization before runtime work', async () => {
    routeMocks.assertAuthorized.mockRejectedValueOnce(forbiddenError())

    const response = await previewPost(
      jsonRequest('/api/requirements/import/preview', {
        areaId: 3,
        locale: 'en',
        payload: {
          requirements: [{ description: 'Requirement' }],
          schemaVersion: 'requirement-import.v4',
        },
      }),
    )

    expect(response.status).toBe(403)
    expect(routeMocks.createRequirementsRestRuntime).not.toHaveBeenCalled()
  })

  it('executes an approved library preview and returns a created response', async () => {
    const rows = [
      {
        description: 'Requirement',
        normReferenceIds: [],
        requirementPackageIds: [],
        reviewRowId: 'row-0',
        sourceIndex: 0,
        verifiable: false,
      },
    ]
    const response = await executePost(
      jsonRequest('/api/requirements/import/execute', {
        areaId: 7,
        locale: 'en',
        previewToken: 'preview-token',
        rows,
      }),
    )

    expect(response.status).toBe(201)
    await expect(response.json()).resolves.toMatchObject({
      mode: 'library',
      summary: { createdCount: 0 },
    })
    expect(routeMocks.executeLibraryImport).toHaveBeenCalledWith(
      makeContext(true),
      { areaId: 7, locale: 'en', previewToken: 'preview-token', rows },
    )
    expect(routeMocks.assertAuthorized).toHaveBeenCalledWith(
      { areaId: 7, kind: 'manage_requirement', operation: 'create' },
      makeContext(true),
    )
  })

  it.each([
    {
      invoke: (count: number) =>
        previewPost(
          jsonRequest('/api/requirements/import/preview', {
            areaId: 7,
            locale: 'en',
            payload: {
              requirements: Array.from({ length: count }, (_, index) => ({
                description: `Requirement ${index}`,
              })),
              schemaVersion: 'requirement-import.v4',
            },
          }),
        ),
      service: routeMocks.previewLibraryImport,
      variant: 'preview',
    },
    {
      invoke: (count: number) =>
        executePost(
          jsonRequest('/api/requirements/import/execute', {
            areaId: 7,
            locale: 'en',
            previewToken: 'preview-token',
            rows: Array.from({ length: count }, (_, index) => ({
              description: `Requirement ${index}`,
              reviewRowId: `row-${index}`,
              sourceIndex: index,
            })),
          }),
        ),
      service: routeMocks.executeLibraryImport,
      variant: 'execute',
    },
  ])(
    'accepts the exact live row budget and rejects one over before $variant mutation',
    async testCase => {
      routeMocks.getApplicationSettings.mockResolvedValue({
        ...DEFAULT_APPLICATION_SETTINGS,
        requirementImportMaxRows: 2,
      })

      expect((await testCase.invoke(2)).status).toBeLessThan(300)
      expect(testCase.service).toHaveBeenCalledOnce()
      testCase.service.mockClear()

      const over = await testCase.invoke(3)
      expect(over.status).toBe(422)
      await expect(over.json()).resolves.toMatchObject({
        code: 'import_row_count_cap_exceeded',
      })
      expect(testCase.service).not.toHaveBeenCalled()
    },
  )

  it('maps execute failures without leaking the internal exception', async () => {
    routeMocks.executeLibraryImport.mockRejectedValueOnce(
      new Error('database secret'),
    )

    const response = await executePost(
      jsonRequest('/api/requirements/import/execute', {
        areaId: 7,
        locale: 'en',
        previewToken: 'preview-token',
        rows: [
          { description: 'Requirement', reviewRowId: 'row-0', sourceIndex: 0 },
        ],
      }),
    )

    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain(
      'database secret',
    )
  })

  it('serves the localized import schema to authenticated callers', async () => {
    const response = await schemaGet(
      new Request('http://localhost/api/requirements/import/schema?locale=sv'),
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe(
      'application/schema+json; charset=utf-8',
    )
    await expect(response.json()).resolves.toMatchObject({
      properties: { requirements: expect.any(Object) },
    })
    expect(routeMocks.getImportSchema).toHaveBeenCalledWith(
      expect.objectContaining({ source: 'rest' }),
      { locale: 'sv' },
    )
  })

  it('defaults the import schema locale and rejects anonymous callers', async () => {
    const english = await schemaGet(
      new Request('http://localhost/api/requirements/import/schema?locale=de'),
    )
    expect(english.status).toBe(200)
    expect(routeMocks.getImportSchema).toHaveBeenLastCalledWith(
      expect.any(Object),
      { locale: 'en' },
    )

    routeMocks.createRequirementsRestRuntime.mockResolvedValueOnce({
      context: makeContext(false),
      service: {
        getImportSchema: vi.fn().mockRejectedValueOnce(unauthorizedError()),
      },
    })
    const anonymous = await schemaGet(
      new Request('http://localhost/api/requirements/import/schema'),
    )
    expect(anonymous.status).toBe(401)
    await expect(anonymous.json()).resolves.toMatchObject({
      code: 'unauthorized',
    })
  })

  it('maps schema runtime failures to a sanitized response', async () => {
    routeMocks.createRequirementsRestRuntime.mockRejectedValueOnce(
      new Error('runtime secret'),
    )
    const response = await schemaGet(
      new Request('http://localhost/api/requirements/import/schema'),
    )

    expect(response.status).toBe(500)
    expect(JSON.stringify(await response.json())).not.toContain(
      'runtime secret',
    )
  })
})
