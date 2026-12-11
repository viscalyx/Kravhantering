import { access, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-base'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_APPLICATION_SETTINGS } from '@/lib/application-settings'
import {
  actionAuditCsvHeaders,
  traverseActionAuditEventsForCsv,
} from '@/lib/audit/action-audit'
import { runBoundedCsvOutput } from '@/lib/generated-output/csv-runner'
import { setGeneratedOutputTracer } from '@/lib/generated-output/observation-context'
import { observeGeneratedOutputRequest } from '@/lib/generated-output/observe'
import {
  BoundedGeneratedOutputWriter,
  generatedOutputCapacitySnapshot,
} from '@/lib/generated-output/spool'
import { parseCapacityEvents } from '@/tests/helpers/capacity-events'

vi.mock('@/lib/generated-output/actor-quota', async () => ({
  runWithExportActorQuota: (
    await import('@/lib/__tests__/generated-output-admission')
  ).allowGeneratedOutput,
}))

const mocks = vi.hoisted(() => ({
  getApplicationSettings: vi.fn(),
}))

vi.mock('@/lib/dal/application-settings', () => ({
  getApplicationSettings: mocks.getApplicationSettings,
}))

const context = {
  actor: { id: 'csv-runner-test' },
  correlationId: 'csv-correlation',
  requestId: 'csv-request',
  source: 'rest',
} as never

let root: string
let previousTempDirectory: string | undefined

beforeEach(async () => {
  vi.clearAllMocks()
  previousTempDirectory = process.env.KRAVHANTERING_EXPORT_TEMP_DIR
  root = await mkdtemp(join(tmpdir(), 'csv-runner-test-'))
  process.env.KRAVHANTERING_EXPORT_TEMP_DIR = root
  mocks.getApplicationSettings.mockResolvedValue({
    ...DEFAULT_APPLICATION_SETTINGS,
    csvExportConcurrencyPerNode: 2,
    csvExportMaxFileBytes: 1024,
    csvExportMaxItems: 2,
    csvExportTimeoutSeconds: 120,
  })
})

afterEach(async () => {
  if (previousTempDirectory == null) {
    delete process.env.KRAVHANTERING_EXPORT_TEMP_DIR
  } else {
    process.env.KRAVHANTERING_EXPORT_TEMP_DIR = previousTempDirectory
  }
  await rm(root, { force: true, recursive: true })
})

function run(
  generateRows: Parameters<typeof runBoundedCsvOutput>[0]['generateRows'],
  requestSignal?: AbortSignal,
): Promise<Response> {
  return runBoundedCsvOutput({
    context,
    db: {} as never,
    generateRows,
    headers: ['Krav;ID'],
    operation: 'requirements.specification_csv_export',
    requestSignal,
    responseHeaders: {
      'Content-Disposition': 'attachment; filename="test.csv"',
      'Content-Type': 'text/csv; charset=utf-8',
    },
  })
}

describe('bounded CSV runner', () => {
  it('records one terminal transfer and leaves client receipt unknown', async () => {
    const capacity = vi.spyOn(console, 'info').mockImplementation(() => {})
    try {
      const response = await run(async writer => {
        await writer.writeRow(() => 'Öppen')
      })
      const decoded = await response.arrayBuffer()
      expect(response.headers.get('X-Generated-Output-Bytes')).toBe(
        String(decoded.byteLength),
      )
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          operation: 'requirements.specification_csv_export',
          report_family: 'specification_requirements',
          output_format: 'csv',
          generated_file: 'ready',
          server_transfer: 'completed',
          client_receipt: 'unknown',
          outcome: 'success',
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('times source reads and CSV formatting and writes separately with two stage spans', async () => {
    const spanExporter = new InMemorySpanExporter()
    const provider = new BasicTracerProvider({
      spanProcessors: [new SimpleSpanProcessor(spanExporter)],
    })
    setGeneratedOutputTracer(provider.getTracer('csv-runner-test'))
    let elapsed = 0
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => elapsed)
    const capacity = vi.spyOn(console, 'info').mockImplementation(() => {})
    const actualWrite = BoundedGeneratedOutputWriter.prototype.write
    const write = vi
      .spyOn(BoundedGeneratedOutputWriter.prototype, 'write')
      .mockImplementation(async function (
        this: BoundedGeneratedOutputWriter,
        chunk,
      ) {
        await actualWrite.call(this, chunk)
        elapsed += 10
      })
    try {
      const response = await run(async ({ writeRow }) => {
        elapsed += 20
        await writeRow(() => {
          elapsed += 5
          return 'BEH0001'
        })
        elapsed += 30
        await writeRow(() => {
          elapsed += 7
          return 'BEH0002'
        })
      })
      expect(response.status).toBe(200)
      expect(await response.text()).toBe('"Krav;ID"\r\nBEH0001\r\nBEH0002')
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          data_ms: 50,
          generation_ms: 52,
          item_count: 2,
          server_transfer: 'completed',
        }),
      ])
      expect(
        spanExporter
          .getFinishedSpans()
          .filter(span =>
            ['generated_output.data', 'generated_output.generation'].includes(
              span.name,
            ),
          ),
      ).toEqual([
        expect.objectContaining({
          name: 'generated_output.generation',
          attributes: { active_duration_ms: 52 },
        }),
        expect.objectContaining({
          name: 'generated_output.data',
          attributes: { active_duration_ms: 50 },
        }),
      ])
    } finally {
      write.mockRestore()
      clock.mockRestore()
      capacity.mockRestore()
      setGeneratedOutputTracer(undefined)
      await provider.shutdown()
    }
  })

  it('returns a localized header-only action-log CSV for zero matches', async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce([{ anchorId: '42' }])
      .mockResolvedValueOnce([])
    const db = { query } as never
    const headers = actionAuditCsvHeaders('sv')

    const response = await runBoundedCsvOutput({
      context,
      db,
      generateRows: async output => {
        await traverseActionAuditEventsForCsv(
          db,
          { action: 'no.matching.action' },
          { ...output, locale: 'sv' },
        )
      },
      headers,
      operation: 'admin.action_log_csv_export',
      responseHeaders: {
        'Content-Disposition': 'attachment; filename="atgardslogg.csv"',
        'Content-Type': 'text/csv; charset=utf-8',
      },
    })
    const bytes = new Uint8Array(await response.arrayBuffer())
    const csv = new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)

    expect(response.status).toBe(200)
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf])
    expect(csv).toBe(`\uFEFF${headers.join(';')}`)
    expect(query).toHaveBeenCalledTimes(2)
    expect(query.mock.calls[1]?.[0]).toContain('action = @0')
  })

  it('streams the completed file and cleans it when delivery is cancelled', async () => {
    const response = await run(async ({ writeRow }) => {
      await writeRow(() => 'BEH0001')
    })
    const [spoolDirectory] = await readdir(root)

    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Length')).toBe('21')
    await response.body?.cancel()
    if (spoolDirectory) {
      await expect(access(join(root, spoolDirectory))).rejects.toThrow()
    }
  })

  it('enforces the item limit even when a callback does not bound traversal', async () => {
    mocks.getApplicationSettings.mockResolvedValueOnce({
      csvExportConcurrencyPerNode: 2,
      csvExportMaxFileBytes: 1024,
      csvExportMaxItems: 1,
      csvExportTimeoutSeconds: 120,
    })

    const response = await run(async ({ writeRow }) => {
      await writeRow(() => 'BEH0001')
      await writeRow(() => 'BEH0002')
    })

    expect(response.status).toBe(422)
    await expect(response.json()).resolves.toMatchObject({
      code: 'output_limit_exceeded',
      details: { limit: 1, limitKind: 'items', output: 'csv' },
    })
  })

  it('keeps the item-limit reason on the route terminal observation', async () => {
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      mocks.getApplicationSettings.mockResolvedValueOnce({
        ...DEFAULT_APPLICATION_SETTINGS,
        csvExportMaxItems: 1,
      })
      const handler = observeGeneratedOutputRequest(
        'requirements.specification_csv_export',
        request =>
          run(async ({ writeRow }) => {
            await writeRow(() => 'BEH0001')
            await writeRow(() => 'BEH0002')
          }, request.signal),
      )
      const response = await handler(new Request('http://localhost/exports'))

      expect(response.status).toBe(422)
      await expect(response.json()).resolves.toMatchObject({
        code: 'output_limit_exceeded',
      })
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          event: 'capacity.threshold_exceeded',
          output_outcome: 'rejected',
          output_reason: 'item_limit_exceeded',
          output_stage: 'data',
          server_transfer: 'not_started',
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('attributes a row exceeding the file byte limit to generation', async () => {
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await run(async ({ writeRow }) => {
        await writeRow(() => 'A'.repeat(1024))
      })
      expect(response.status).toBe(422)
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          byte_limit: 1024,
          item_count: 0,
          output_reason: 'byte_limit_exceeded',
          output_stage: 'generation',
          server_transfer: 'not_started',
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('attributes a header exceeding the file byte limit to generation before reading rows', async () => {
    mocks.getApplicationSettings.mockResolvedValueOnce({
      ...DEFAULT_APPLICATION_SETTINGS,
      csvExportMaxFileBytes: 3,
    })
    const generateRows = vi.fn()
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await run(generateRows)
      expect(response.status).toBe(422)
      expect(generateRows).not.toHaveBeenCalled()
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          byte_count: 3,
          byte_limit: 3,
          output_reason: 'byte_limit_exceeded',
          output_stage: 'generation',
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('attributes a source lock timeout after a write to data', async () => {
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    const lockTimeout = {
      name: 'QueryFailedError',
      driverError: { number: 1222 },
    }
    try {
      await expect(
        run(async ({ writeRow }) => {
          await writeRow(() => 'BEH0001')
          throw lockTimeout
        }),
      ).rejects.toBe(lockTimeout)
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          item_count: 1,
          output_reason: 'sql_lock_timeout',
          output_stage: 'data',
          server_transfer: 'not_started',
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('maps request cancellation before a row write to status 499', async () => {
    const request = new AbortController()
    request.abort(new Error('private cancellation detail'))

    const response = await run(async ({ writeRow }) => {
      await writeRow(() => 'BEH0001')
    }, request.signal)

    expect(response.status).toBe(499)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('maps the generation deadline and records the timeout reason', async () => {
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      mocks.getApplicationSettings.mockResolvedValueOnce({
        csvExportConcurrencyPerNode: 2,
        csvExportMaxFileBytes: 1024,
        csvExportMaxItems: 2,
        csvExportTimeoutSeconds: 0,
      })

      const handler = observeGeneratedOutputRequest(
        'requirements.specification_csv_export',
        request =>
          run(
            ({ signal }) =>
              new Promise((_, reject) => {
                const rejectFromAbort = () => reject(signal.reason)
                signal.addEventListener('abort', rejectFromAbort, {
                  once: true,
                })
                if (signal.aborted) rejectFromAbort()
              }),
            request.signal,
          ),
      )
      const response = await handler(new Request('http://localhost/exports'))

      expect(response.status).toBe(503)
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      await expect(response.json()).resolves.toMatchObject({
        code: 'generation_timeout',
        details: { output: 'csv', timeoutSeconds: 0 },
      })
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          event: 'capacity.operation.failed',
          output_reason: 'generation_timeout',
          server_transfer: 'not_started',
          status_code: 503,
        }),
      ])
    } finally {
      capacity.mockRestore()
    }
  })

  it('cleans the spool and rethrows unexpected generation failures', async () => {
    await expect(
      run(async () => {
        throw new Error('unexpected generation failure')
      }),
    ).rejects.toThrow('unexpected generation failure')
    expect(await readdir(root)).toEqual([])
  })

  it('retains configured CSV telemetry and releases capacity after a storage failure', async () => {
    const storage = join(root, 'unavailable')
    await writeFile(storage, '')
    process.env.KRAVHANTERING_EXPORT_TEMP_DIR = storage
    const generateRows = vi.fn()
    const capacity = vi.spyOn(console, 'error').mockImplementation(() => {})
    const cleanup = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const response = await run(generateRows)
      expect(response.status).toBe(503)
      await expect(response.json()).resolves.toMatchObject({
        code: 'temporary_storage_unavailable',
        details: { output: 'csv' },
      })
      expect(generateRows).not.toHaveBeenCalled()
      expect(generatedOutputCapacitySnapshot()).toEqual({
        activeCsv: 0,
        activePdf: 0,
        reservedBytes: 0,
      })
      expect(parseCapacityEvents(capacity)).toEqual([
        expect.objectContaining({
          active_count: 0,
          concurrency_limit: 2,
          item_limit: 2,
          operation: 'requirements.specification_csv_export',
          output_reason: 'temporary_storage_unavailable',
          output_stage: 'admission',
          timeout_ms: 120_000,
        }),
      ])
    } finally {
      capacity.mockRestore()
      cleanup.mockRestore()
    }
  })
})
