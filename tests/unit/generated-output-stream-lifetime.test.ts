import { unlinkSync } from 'node:fs'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import type { SqlServerDatabase } from '@/lib/db'
import { runWithExportActorQuota } from '@/lib/generated-output/actor-quota'
import {
  observeGeneratedOutputRequest,
  runObservedGeneratedOutput,
} from '@/lib/generated-output/observe'
import {
  acquireGeneratedOutputSpool,
  createGeneratedOutputFileResponse,
  generatedOutputCapacitySnapshot,
} from '@/lib/generated-output/spool'
import type { RequestContext } from '@/lib/requirements/auth'
import { parseCapacityEvents } from '@/tests/helpers/capacity-events'

const mocks = vi.hoisted(() => ({ release: vi.fn() }))
vi.mock('@/lib/dal/export-actor-quota', () => ({
  admitExportActor: async () => ({ allowed: true, id: 'admission' }),
  releaseExportActor: mocks.release,
}))
vi.mock('@/lib/requirements/responsibility-person-verification', () => ({
  requirementResponsibilityPersonTargetFingerprint: () => 'fingerprint',
}))
const roots: string[] = []
afterEach(async () => {
  vi.clearAllMocks()
  await Promise.all(
    roots.splice(0).map(path => rm(path, { recursive: true, force: true })),
  )
})

it.each([false, true])(
  'holds the actor slot until error cleanup settles (cancel race: %s)',
  async cancel => {
    const root = await mkdtemp(join(tmpdir(), 'quota-stream-'))
    roots.push(root)
    const filePath = join(root, 'output')
    await writeFile(filePath, 'payload')
    let finishCleanup!: () => void
    const cleanup = new Promise<void>(resolve => {
      finishCleanup = resolve
    })
    const releaseSpool = vi.fn(() => cleanup)
    const controller = new AbortController()
    const response = await runWithExportActorQuota(
      {} as SqlServerDatabase,
      {
        actor: { isAuthenticated: true, hsaId: 'person' },
        source: 'rest',
      } as RequestContext,
      'csv',
      controller.signal,
      async () =>
        createGeneratedOutputFileResponse(
          {
            filePath,
            directoryPath: root,
            releaseGeneration: () => unlinkSync(filePath),
            releaseSpool,
          },
          {},
        ),
    )
    const reading = response.text().catch(() => undefined)
    await vi.waitFor(() => expect(releaseSpool).toHaveBeenCalledTimes(1))
    if (cancel) controller.abort(new Error('client disconnected'))
    await new Promise(resolve => setImmediate(resolve))
    expect(mocks.release).not.toHaveBeenCalled()
    finishCleanup()
    await reading
    await vi.waitFor(() => expect(mocks.release).toHaveBeenCalledTimes(1))
    expect(releaseSpool).toHaveBeenCalledTimes(1)
  },
)

it('returns CSV metadata for HEAD and releases the spool and actor slot before responding', async () => {
  const root = await mkdtemp(join(tmpdir(), 'quota-stream-'))
  roots.push(root)
  const capacity = vi.spyOn(console, 'info').mockImplementation(() => {})
  const originalCapacity = generatedOutputCapacitySnapshot()
  const operation = 'requirements.library_csv_export'
  const handler = observeGeneratedOutputRequest(operation, request =>
    runObservedGeneratedOutput(
      {} as SqlServerDatabase,
      {
        actor: { isAuthenticated: true, hsaId: 'person' },
        source: 'rest',
      } as RequestContext,
      operation,
      request.signal,
      async () => {
        const spool = await acquireGeneratedOutputSpool(
          { concurrencyLimit: 1, maxFileBytes: 1024, output: 'csv' },
          { NODE_ENV: 'test', KRAVHANTERING_EXPORT_TEMP_DIR: root },
        )
        await writeFile(spool.filePath, 'payload')
        return createGeneratedOutputFileResponse(spool, {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="test.csv"',
        })
      },
    ),
  )
  try {
    const response = await handler(
      new Request('http://localhost/api/requirements/export', {
        method: 'HEAD',
      }),
    )
    expect(response.status).toBe(200)
    expect(response.body).toBeNull()
    expect(Object.fromEntries(response.headers)).toMatchObject({
      'cache-control': 'no-store',
      'content-disposition': 'attachment; filename="test.csv"',
      'content-length': '7',
      'content-type': 'text/csv',
      'x-generated-output-bytes': '7',
    })
    expect(await readdir(root)).toEqual([])
    expect(generatedOutputCapacitySnapshot()).toEqual(originalCapacity)
    expect(mocks.release).toHaveBeenCalledExactlyOnceWith({}, 'admission')
    expect(
      parseCapacityEvents(capacity).filter(
        event => event.operation === operation,
      ),
    ).toEqual([
      expect.objectContaining({
        byte_count: 7,
        client_receipt: 'unknown',
        generated_file: 'ready',
        output_outcome: 'success',
        output_stage: 'generation',
        server_transfer: 'not_started',
        status_code: 200,
      }),
    ])
  } finally {
    capacity.mockRestore()
  }
})
