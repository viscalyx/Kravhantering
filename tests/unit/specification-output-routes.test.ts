import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { NextRequest } from 'next/server'
import { QueryFailedError } from 'typeorm'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPLICATION_SETTINGS } from '@/lib/application-settings'

vi.mock('@/lib/generated-output/actor-quota', async () => ({
  runWithExportActorQuota: (
    await import('@/lib/__tests__/generated-output-admission')
  ).allowGeneratedOutput,
}))

const routeState = vi.hoisted(() => ({
  authorize: vi.fn(),
  buildSpecificationProfileReport: vi.fn(),
  collectCompleteSpecificationOutputData: vi.fn(),
  collectSpecificationTraceabilityData: vi.fn(),
  createSpecificationCsvFormatter: vi.fn(),
  createRequirementsRestRuntime: vi.fn(),
  getApplicationSettings: vi.fn(),
  getSpecificationById: vi.fn(),
  recordCapacityEvent: vi.fn(),
  visitSpecificationOutputPages: vi.fn(),
}))

vi.mock('@/lib/observability/capacity', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/observability/capacity')>()),
  recordCapacityEvent: routeState.recordCapacityEvent,
}))

vi.mock('@/lib/requirements/server', () => ({
  createRequirementsRestRuntime: routeState.createRequirementsRestRuntime,
}))

vi.mock('@/lib/requirements/service-shared', () => ({
  authorize: routeState.authorize,
}))

vi.mock('@/lib/dal/requirements-specifications', () => ({
  getSpecificationById: routeState.getSpecificationById,
}))

vi.mock('@/lib/dal/application-settings', () => ({
  getApplicationSettings: routeState.getApplicationSettings,
}))

vi.mock('@/lib/reports/data/specification-output', () => ({
  collectCompleteSpecificationOutputData:
    routeState.collectCompleteSpecificationOutputData,
  visitSpecificationOutputPages: routeState.visitSpecificationOutputPages,
}))

vi.mock('@/lib/reports/data/specification-traceability', () => ({
  collectSpecificationTraceabilityData:
    routeState.collectSpecificationTraceabilityData,
}))

vi.mock('@/lib/reports/specification-csv', () => ({
  createSpecificationCsvFormatter: routeState.createSpecificationCsvFormatter,
}))

vi.mock('@/lib/reports/templates/specification-profile-template', () => ({
  buildSpecificationProfileReport: routeState.buildSpecificationProfileReport,
}))

function specification(lifecycleStatusId = 1) {
  return {
    id: 42,
    name: 'IAM',
    specificationCode: 'SPEC-1',
    specificationLifecycleStatusId: lifecycleStatusId,
  }
}

function outputData(lifecycleStatusId = 1) {
  return {
    items: [],
    specification: {
      ...specification(lifecycleStatusId),
      businessNeedsReference: null,
      governanceObjectType: null,
      implementationType: null,
      lifecycleStatus: null,
    },
  }
}

describe('specification output routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeState.createRequirementsRestRuntime.mockResolvedValue({
      authorization: { assertAuthorized: vi.fn() },
      context: {
        actor: { isAuthenticated: true },
        correlationId: 'corr',
        requestId: 'req',
        source: 'rest',
      },
      db: { db: true },
    })
    routeState.authorize.mockResolvedValue(undefined)
    routeState.getSpecificationById.mockResolvedValue(specification())
    routeState.collectCompleteSpecificationOutputData.mockResolvedValue(
      outputData(),
    )
    routeState.collectSpecificationTraceabilityData.mockResolvedValue({
      items: [{ itemRef: 'lib:31', uniqueId: 'BEH0001' }],
      specification: outputData().specification,
    })
    routeState.buildSpecificationProfileReport.mockReturnValue({
      sections: [{ type: 'notice', message: 'ok', severity: 'info' }],
    })
    routeState.getApplicationSettings.mockResolvedValue({
      ...DEFAULT_APPLICATION_SETTINGS,
      csvExportConcurrencyPerNode: 5,
      csvExportMaxFileBytes: 100 * 1024 * 1024,
      csvExportMaxItems: 1000,
      csvExportTimeoutSeconds: 120,
    })
    routeState.createSpecificationCsvFormatter.mockReturnValue({
      headers: ['Krav-ID'],
      serializeRow: (item: { uniqueId: string }) => item.uniqueId,
    })
    routeState.visitSpecificationOutputPages.mockImplementation(
      async (_db, _id, visitPage) => {
        await visitPage([{ uniqueId: 'BEH0001' }], 1)
        return {
          itemCount: 1,
          pageCount: 1,
          specification: outputData().specification,
        }
      },
    )
  })

  it('returns a profile report model after specification authorization', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/report-output/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/report-output?profile=procurement&locale=sv',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      sections: [{ type: 'notice', message: 'ok', severity: 'info' }],
    })
    expect(routeState.recordCapacityEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        statusCode: 200,
        operation: 'requirements.specification_procurement_json',
        generatedOutput: expect.objectContaining({
          output_outcome: 'success',
          output_stage: 'transfer',
          generated_file: 'ready',
          server_transfer: 'completed',
        }),
      }),
    )
    expect(routeState.authorize).toHaveBeenCalledWith(
      expect.anything(),
      { kind: 'get_specification_items', specificationId: 42 },
      expect.anything(),
    )
    expect(
      routeState.collectCompleteSpecificationOutputData,
    ).toHaveBeenCalledWith(
      { db: true },
      42,
      expect.objectContaining({
        maxItems: 1000,
        signal: expect.any(AbortSignal),
        createItemLimitError: expect.any(Function),
      }),
    )
    expect(routeState.buildSpecificationProfileReport).toHaveBeenCalledWith(
      outputData(),
      'procurement',
      'sv',
    )
  })

  it('returns full CSV export for every lifecycle status', async () => {
    routeState.getSpecificationById.mockResolvedValueOnce(specification(3))
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/exports/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/exports?profile=full&locale=sv',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toContain('text/csv')
    expect(response.headers.get('Content-Disposition')).toBe(
      'attachment; filename="Full CSV-export IAM SPEC-1.csv"',
    )
    expect(response.headers.get('Content-Length')).toBe('19')
    expect(response.headers.get('Cache-Control')).toBe('no-store')
    expect(response.headers.get('X-Accel-Buffering')).toBe('no')
    expect(response.headers.get('X-Request-Id')).toBe('req')
    expect(response.headers.get('X-Correlation-Id')).toBe('corr')
    const bytes = new Uint8Array(await response.arrayBuffer())
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    expect(new TextDecoder().decode(bytes.slice(3))).toBe('Krav-ID\r\nBEH0001')
    expect(routeState.createSpecificationCsvFormatter).toHaveBeenCalledWith(
      'full',
      'sv',
    )
    expect(routeState.visitSpecificationOutputPages).toHaveBeenCalledWith(
      { db: true },
      42,
      expect.any(Function),
      expect.objectContaining({ maxItems: 1000 }),
    )
  })

  it('streams procurement CSV pages in stable visitor order', async () => {
    routeState.visitSpecificationOutputPages.mockImplementationOnce(
      async (_db, _id, visitPage) => {
        await visitPage([{ uniqueId: 'BEH0001' }], 1)
        await visitPage([{ uniqueId: 'BEH0101' }], 2)
        return {
          itemCount: 2,
          pageCount: 2,
          specification: outputData().specification,
        }
      },
    )
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/exports/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/exports?profile=procurement&locale=en',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(200)
    const csvBytes = new Uint8Array(await response.arrayBuffer())
    const csv = new TextDecoder('utf-8').decode(csvBytes.slice(3))
    expect(csv).toBe('Krav-ID\r\nBEH0001\r\nBEH0101')
    expect(routeState.createSpecificationCsvFormatter).toHaveBeenCalledWith(
      'procurement',
      'en',
    )
  })

  it.each([
    { lifecycleStatusId: 1, profile: 'procurement' },
    { lifecycleStatusId: 3, profile: 'full' },
  ])(
    'allows $profile at the exact configured item limit',
    async ({ lifecycleStatusId, profile }) => {
      routeState.getSpecificationById.mockResolvedValueOnce(
        specification(lifecycleStatusId),
      )
      routeState.getApplicationSettings.mockResolvedValueOnce({
        csvExportConcurrencyPerNode: 5,
        csvExportMaxFileBytes: 100 * 1024 * 1024,
        csvExportMaxItems: 2,
        csvExportTimeoutSeconds: 120,
      })
      routeState.visitSpecificationOutputPages.mockImplementationOnce(
        async (_db, _id, visitPage) => {
          await visitPage([{ uniqueId: 'BEH0001' }, { uniqueId: 'BEH0002' }], 1)
          return {
            itemCount: 2,
            pageCount: 1,
            specification: outputData().specification,
          }
        },
      )
      const { GET } = await import(
        '@/app/api/requirements-specifications/[id]/exports/route'
      )

      const response = await GET(
        new NextRequest(
          `http://localhost/api/requirements-specifications/42/exports?profile=${profile}&locale=en`,
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(200)
      const csvBytes = new Uint8Array(await response.arrayBuffer())
      expect(new TextDecoder('utf-8').decode(csvBytes.slice(3))).toBe(
        'Krav-ID\r\nBEH0001\r\nBEH0002',
      )
    },
  )

  it.each([
    { lifecycleStatusId: 1, profile: 'procurement' },
    { lifecycleStatusId: 3, profile: 'full' },
  ])(
    'rejects $profile at limit plus one before delivery',
    async ({ lifecycleStatusId, profile }) => {
      routeState.getSpecificationById.mockResolvedValueOnce(
        specification(lifecycleStatusId),
      )
      routeState.getApplicationSettings.mockResolvedValueOnce({
        csvExportConcurrencyPerNode: 5,
        csvExportMaxFileBytes: 100 * 1024 * 1024,
        csvExportMaxItems: 2,
        csvExportTimeoutSeconds: 120,
      })
      routeState.visitSpecificationOutputPages.mockImplementationOnce(
        async (_db, _id, _visitPage, options) => {
          throw options.createItemLimitError(options.maxItems)
        },
      )
      const { GET } = await import(
        '@/app/api/requirements-specifications/[id]/exports/route'
      )

      const response = await GET(
        new NextRequest(
          `http://localhost/api/requirements-specifications/42/exports?profile=${profile}&locale=en`,
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(422)
      expect(response.headers.get('Content-Disposition')).toBeNull()
      await expect(response.json()).resolves.toMatchObject({
        code: 'output_limit_exceeded',
        details: { limit: 2, limitKind: 'items', output: 'csv' },
      })
    },
  )

  it.each([
    { lifecycleStatusId: 1, profile: 'procurement' },
    { lifecycleStatusId: 3, profile: 'full' },
  ])(
    'rejects $profile when the bounded file exceeds its byte limit',
    async ({ lifecycleStatusId, profile }) => {
      routeState.getSpecificationById.mockResolvedValueOnce(
        specification(lifecycleStatusId),
      )
      routeState.getApplicationSettings.mockResolvedValueOnce({
        csvExportConcurrencyPerNode: 5,
        csvExportMaxFileBytes: 8,
        csvExportMaxItems: 1000,
        csvExportTimeoutSeconds: 120,
      })
      const { GET } = await import(
        '@/app/api/requirements-specifications/[id]/exports/route'
      )

      const response = await GET(
        new NextRequest(
          `http://localhost/api/requirements-specifications/42/exports?profile=${profile}&locale=en`,
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(422)
      expect(response.headers.get('Content-Disposition')).toBeNull()
      await expect(response.json()).resolves.toMatchObject({
        code: 'output_limit_exceeded',
        details: { limit: 8, limitKind: 'bytes', output: 'csv' },
      })
    },
  )

  it('removes the private spool after a successful specification download', async () => {
    const spoolBase = await mkdtemp(join(tmpdir(), 'specification-csv-test-'))
    const previousTempDirectory = process.env.KRAVHANTERING_EXPORT_TEMP_DIR
    process.env.KRAVHANTERING_EXPORT_TEMP_DIR = spoolBase
    try {
      const { GET } = await import(
        '@/app/api/requirements-specifications/[id]/exports/route'
      )
      const response = await GET(
        new NextRequest(
          'http://localhost/api/requirements-specifications/42/exports?profile=procurement&locale=en',
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect((await readdir(spoolBase)).length).toBe(1)
      await response.arrayBuffer()
      expect(await readdir(spoolBase)).toEqual([])
    } finally {
      if (previousTempDirectory == null) {
        delete process.env.KRAVHANTERING_EXPORT_TEMP_DIR
      } else {
        process.env.KRAVHANTERING_EXPORT_TEMP_DIR = previousTempDirectory
      }
      await rm(spoolBase, { force: true, recursive: true })
    }
  })

  it('returns a stable storage failure without falling back to memory', async () => {
    const previousTempDirectory = process.env.KRAVHANTERING_EXPORT_TEMP_DIR
    process.env.KRAVHANTERING_EXPORT_TEMP_DIR = join(
      tmpdir(),
      'missing-specification-csv-spool',
    )
    try {
      const { GET } = await import(
        '@/app/api/requirements-specifications/[id]/exports/route'
      )
      const response = await GET(
        new NextRequest(
          'http://localhost/api/requirements-specifications/42/exports?profile=procurement&locale=en',
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(503)
      expect(response.headers.get('Content-Disposition')).toBeNull()
      await expect(response.json()).resolves.toMatchObject({
        code: 'temporary_storage_unavailable',
        details: { output: 'csv' },
      })
      expect(routeState.visitSpecificationOutputPages).not.toHaveBeenCalled()
    } finally {
      if (previousTempDirectory == null) {
        delete process.env.KRAVHANTERING_EXPORT_TEMP_DIR
      } else {
        process.env.KRAVHANTERING_EXPORT_TEMP_DIR = previousTempDirectory
      }
    }
  })

  it('blocks tender CSV outside procurement before collecting export data', async () => {
    routeState.getSpecificationById.mockResolvedValueOnce(specification(3))
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/exports/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/exports?profile=procurement&locale=en',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(409)
    expect(routeState.recordCapacityEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        statusCode: 409,
        operation: 'requirements.specification_csv_export',
        generatedOutput: expect.objectContaining({
          output_outcome: 'rejected',
          output_stage: 'admission',
        }),
      }),
    )
    expect(routeState.getApplicationSettings).not.toHaveBeenCalled()
    expect(routeState.visitSpecificationOutputPages).not.toHaveBeenCalled()
  })

  it.each([
    {
      route: 'exports' as const,
      url: 'http://localhost/api/requirements-specifications/not-an-id/exports?profile=full',
    },
    {
      route: 'report-output' as const,
      url: 'http://localhost/api/requirements-specifications/not-an-id/report-output?profile=procurement',
    },
  ])(
    'rejects malformed $route route parameters before runtime creation',
    async testCase => {
      const { GET } =
        testCase.route === 'exports'
          ? await import(
              '@/app/api/requirements-specifications/[id]/exports/route'
            )
          : await import(
              '@/app/api/requirements-specifications/[id]/report-output/route'
            )

      const response = await GET(new NextRequest(testCase.url), {
        params: Promise.resolve({ id: 'not-an-id' }),
      })

      expect(response.status).toBe(400)
      expect(routeState.createRequirementsRestRuntime).not.toHaveBeenCalled()
    },
  )

  it.each([
    {
      route: 'exports' as const,
      url: 'http://localhost/api/requirements-specifications/42/exports?profile=full&unexpected=true',
    },
    {
      route: 'report-output' as const,
      url: 'http://localhost/api/requirements-specifications/42/report-output?profile=procurement&unexpected=true',
    },
  ])(
    'rejects unknown $route query keys before runtime creation',
    async testCase => {
      const { GET } =
        testCase.route === 'exports'
          ? await import(
              '@/app/api/requirements-specifications/[id]/exports/route'
            )
          : await import(
              '@/app/api/requirements-specifications/[id]/report-output/route'
            )

      const response = await GET(new NextRequest(testCase.url), {
        params: Promise.resolve({ id: '42' }),
      })

      expect(response.status).toBe(400)
      expect(routeState.createRequirementsRestRuntime).not.toHaveBeenCalled()
    },
  )

  it.each(['exports', 'report-output'] as const)(
    'returns 404 from %s when the specification no longer exists',
    async route => {
      routeState.getSpecificationById.mockResolvedValueOnce(null)
      const { GET } =
        route === 'exports'
          ? await import(
              '@/app/api/requirements-specifications/[id]/exports/route'
            )
          : await import(
              '@/app/api/requirements-specifications/[id]/report-output/route'
            )
      const profile = route === 'exports' ? 'full' : 'procurement'

      const response = await GET(
        new NextRequest(
          `http://localhost/api/requirements-specifications/42/${route}?profile=${profile}`,
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(404)
      await expect(response.json()).resolves.toEqual({
        error: 'Specification not found: 42',
      })
      expect(routeState.authorize).not.toHaveBeenCalled()
    },
  )

  it('rejects a report model profile that does not match lifecycle status', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/report-output/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/report-output?profile=management&locale=en',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(409)
    await expect(response.json()).resolves.toEqual({
      error:
        'Report profile is not available for this specification lifecycle status',
    })
    expect(routeState.getApplicationSettings).not.toHaveBeenCalled()
    expect(routeState.recordCapacityEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        statusCode: 409,
        requestId: 'req',
        operation: 'requirements.specification_management_json',
        durationMs: expect.any(Number),
        metrics: expect.objectContaining({ admission_ms: expect.any(Number) }),
        generatedOutput: {
          client_receipt: 'unknown',
          generated_file: 'not_ready',
          output_format: 'json',
          output_outcome: 'rejected',
          output_reason: 'request_rejected',
          output_stage: 'admission',
          report_family: 'management',
          server_transfer: 'not_started',
        },
      }),
    )
    expect(
      routeState.collectCompleteSpecificationOutputData,
    ).not.toHaveBeenCalled()
  })

  it('observes a SQL lock timeout during report admission', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/report-output/route'
    )
    routeState.getSpecificationById.mockRejectedValueOnce(
      new QueryFailedError(
        'SELECT id FROM specifications',
        [],
        Object.assign(new Error('Lock request time out period exceeded'), {
          number: 1222,
        }),
      ),
    )
    const sqlLog = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await GET(
        new NextRequest(
          'http://localhost/api/requirements-specifications/42/report-output?profile=procurement',
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(500)
      expect(response.headers.get('X-Request-Id')).toBe('req')
      await expect(response.json()).resolves.toMatchObject({
        code: 'sql_failure',
      })
      expect(routeState.getApplicationSettings).not.toHaveBeenCalled()
      expect(routeState.recordCapacityEvent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          statusCode: 500,
          operation: 'requirements.specification_procurement_json',
          generatedOutput: expect.objectContaining({
            output_outcome: 'technical_error',
            output_reason: 'sql_lock_timeout',
            output_stage: 'admission',
            server_transfer: 'not_started',
          }),
        }),
      )
    } finally {
      sqlLog.mockRestore()
    }
  })

  it.each(['exports', 'report-output'] as const)(
    'returns the safe error envelope when %s authorization fails unexpectedly',
    async route => {
      routeState.authorize.mockRejectedValueOnce(new Error('database secret'))
      const { GET } =
        route === 'exports'
          ? await import(
              '@/app/api/requirements-specifications/[id]/exports/route'
            )
          : await import(
              '@/app/api/requirements-specifications/[id]/report-output/route'
            )
      const profile = route === 'exports' ? 'full' : 'procurement'

      const response = await GET(
        new NextRequest(
          `http://localhost/api/requirements-specifications/42/${route}?profile=${profile}`,
        ),
        { params: Promise.resolve({ id: '42' }) },
      )

      expect(response.status).toBe(500)
      const body = (await response.json()) as { error: string }
      expect(body.error).not.toContain('database secret')
      expect(response.headers.get('X-Request-Id')).toBe('req')
    },
  )

  it('returns traceability items after specification authorization', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/traceability-items/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/traceability-items?descriptionSearch=access&sortBy=priorityLevel&sortDirection=desc&locale=sv',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      items: [{ itemRef: 'lib:31', uniqueId: 'BEH0001' }],
      specification: outputData().specification,
    })
    expect(routeState.authorize).toHaveBeenCalledWith(
      expect.anything(),
      { kind: 'get_specification_items', specificationId: 42 },
      expect.anything(),
    )
    expect(
      routeState.collectSpecificationTraceabilityData,
    ).toHaveBeenCalledWith(
      { db: true },
      specification(),
      expect.objectContaining({
        descriptionSearch: 'access',
        locale: 'sv',
        sortBy: 'priorityLevel',
        sortDirection: 'desc',
      }),
    )
  })

  it('rejects unsupported traceability query keys before creating the route runtime', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/traceability-items/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/traceability-items?refs=lib:31',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(400)
    expect(routeState.createRequirementsRestRuntime).not.toHaveBeenCalled()
    expect(
      routeState.collectSpecificationTraceabilityData,
    ).not.toHaveBeenCalled()
  })

  it('rejects invalid traceability specification ids before creating runtime', async () => {
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/traceability-items/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/not-an-id/traceability-items',
      ),
      { params: Promise.resolve({ id: 'not-an-id' }) },
    )

    expect(response.status).toBe(400)
    expect(routeState.createRequirementsRestRuntime).not.toHaveBeenCalled()
  })

  it('returns a correlated not-found response for missing traceability scope', async () => {
    routeState.getSpecificationById.mockResolvedValueOnce(null)
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/traceability-items/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/404/traceability-items',
      ),
      { params: Promise.resolve({ id: '404' }) },
    )

    expect(response.status).toBe(404)
    await expect(response.json()).resolves.toEqual({
      error: 'Specification not found: 404',
    })
    expect(response.headers.get('X-Request-Id')).toBe('req')
    expect(response.headers.get('X-Correlation-Id')).toBe('corr')
  })

  it('maps unexpected traceability collection failures without leaking details', async () => {
    routeState.collectSpecificationTraceabilityData.mockRejectedValueOnce(
      new Error('database secret'),
    )
    const { GET } = await import(
      '@/app/api/requirements-specifications/[id]/traceability-items/route'
    )

    const response = await GET(
      new NextRequest(
        'http://localhost/api/requirements-specifications/42/traceability-items',
      ),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect(response.status).toBe(500)
    await expect(response.json()).resolves.toEqual({
      code: 'internal',
      error: 'An internal error occurred',
    })
    expect(response.headers.get('X-Request-Id')).toBe('req')
  })
})
