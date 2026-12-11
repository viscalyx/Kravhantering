import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PATCH as updateConnection } from '@/app/api/admin/ai-connections/[connectionId]/route'
import { POST as createConnection } from '@/app/api/admin/ai-connections/route'
import { PATCH as saveProfile } from '@/app/api/admin/ai-run-profiles/[profileKey]/route'
import { setWriteOtelRecorder } from '@/lib/observability/write-attempt'
import { writeIngressStartedAtHeader } from '@/lib/observability/write-ingress'
import {
  makeRequestContext,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

const routeDatabase = vi.hoisted(() => vi.fn())
const auditContext = vi.hoisted(() => vi.fn())

vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: routeDatabase,
}))
vi.mock('@/lib/admin/privileged-audit', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/admin/privileged-audit')>()),
  createAdminPrivilegedAuditContext: auditContext,
}))

const connectionPath = '/api/admin/ai-connections'
const profileKey = 'generation_without_images'
const profilePath = `/api/admin/ai-run-profiles/${profileKey}`
const connection = {
  adapterKey: 'controlled_test',
  adapterVersion: '1',
  administrationName: 'Synthetic connection observation',
  authenticationType: 'none',
  dataPolicySummary: 'Synthetic data only.',
  egressPolicyKey: 'controlled',
  endpointUrl: 'https://controlled.invalid',
  maximumConcurrency: 2,
  publicName: 'Synthetic connection observation',
  tlsPolicyKey: 'controlled',
}

function request(path: string, method: 'PATCH' | 'POST', body: unknown) {
  return new NextRequest(`https://example.test${path}`, {
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      [writeIngressStartedAtHeader]: String(
        performance.timeOrigin + performance.now() - 200,
      ),
    },
    method,
  })
}

describe('AI configuration observations with SQL Server', () => {
  const database = useSqlIntegrationDatabase()
  const record = vi.fn()

  beforeEach(async () => {
    routeDatabase.mockResolvedValue(database())
    const ctx = await makeRequestContext()
    auditContext.mockResolvedValue({
      ...ctx,
      actor: { ...ctx.actor, roles: ['Admin'] },
    })
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    setWriteOtelRecorder(record)
  })

  afterEach(() => {
    setWriteOtelRecorder(undefined)
    vi.unstubAllEnvs()
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('observes a committed connection save and a rejected stale edit separately', async () => {
    const created = await createConnection(
      request(connectionPath, 'POST', connection),
    )
    expect(created.status).toBe(201)
    const { id, revisionToken } = await created.json()
    const path = `${connectionPath}/${id}`
    const params = { params: Promise.resolve({ connectionId: id }) }
    const edited = await updateConnection(
      request(path, 'PATCH', {
        ...connection,
        revisionToken,
        maximumConcurrency: 3,
      }),
      params,
    )
    expect(edited.status).toBe(200)
    expect(await edited.json()).toMatchObject({ maximumConcurrency: 3 })
    const stale = await updateConnection(
      request(path, 'PATCH', { ...connection, revisionToken }),
      params,
    )
    expect(stale.status).toBe(409)
    expect(record.mock.calls.map(([entry]) => entry)).toMatchObject([
      {
        operation: 'administration.ai_connection.create',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
      {
        operation: 'administration.ai_connection.update',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
      {
        operation: 'administration.ai_connection.update',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      },
    ])
    for (const [entry, intervals] of record.mock.calls.slice(0, 2)) {
      expect(entry.duration_ms).toBeGreaterThanOrEqual(200)
      expect(
        intervals.map((interval: { stage: string }) => interval.stage),
      ).toEqual(
        expect.arrayContaining(['authorization', 'write', 'readback', 'audit']),
      )
      expect(JSON.stringify(entry)).not.toContain('controlled.invalid')
    }
  })

  it('observes a run-profile save after its guarded SQL write and readback', async () => {
    await database().query(
      `INSERT INTO [ai_run_profiles] ([profile_key], [operational_status], [created_at], [updated_at])
       VALUES (@0, N'enabled', SYSUTCDATETIME(), SYSUTCDATETIME())`,
      [profileKey],
    )
    const [profile] = await database().query<Array<{ revisionToken: string }>>(
      'SELECT [revision_token] AS revisionToken FROM [ai_run_profiles] WHERE [profile_key] = @0',
      [profileKey],
    )
    const body = {
      inactivityTimeBudgetSeconds: 300,
      maximumBufferedEvents: 4,
      maximumOutputBytes: 4096,
      maximumOutputTokens: 128,
      maximumRetainedMemoryBytes: 8192,
      modelRevisionId: null,
      queueCapacity: 3,
      revisionToken: profile.revisionToken,
      totalTimeBudgetSeconds: 600,
    }
    const params = { params: Promise.resolve({ profileKey }) }
    const denied = await saveProfile(
      request(profilePath, 'PATCH', { ...body, revisionToken: randomUUID() }),
      params,
    )
    expect(denied.status).toBe(409)
    const saved = await saveProfile(request(profilePath, 'PATCH', body), params)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ queueCapacity: 3 })
    expect(record.mock.calls.map(([entry]) => entry)).toMatchObject([
      {
        operation: 'administration.ai_run_profile.save',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      },
      {
        operation: 'administration.ai_run_profile.save',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
    ])
    expect(record.mock.calls[1][1]).toEqual(
      expect.arrayContaining([expect.objectContaining({ stage: 'readback' })]),
    )
  })

  it.each([
    { failure: 'audit', writeOutcome: 'rolled_back', saved: 0 },
    { failure: 'acknowledgement', writeOutcome: 'unknown', saved: 1 },
  ])(
    'reports $writeOutcome after a save loses its $failure',
    async ({ failure, writeOutcome, saved }) => {
      const db = database()
      const runner = db.createQueryRunner()
      vi.spyOn(db, 'createQueryRunner').mockReturnValueOnce(runner)
      if (failure === 'audit') {
        const query = runner.manager.query.bind(runner.manager)
        vi.spyOn(runner.manager, 'query').mockImplementation(
          async (sql, params) => {
            if (sql.includes('action_audit_events'))
              throw new Error('Controlled failure before commit')
            return query(sql, params)
          },
        )
      } else {
        const commit = runner.commitTransaction.bind(runner)
        vi.spyOn(runner, 'commitTransaction').mockImplementationOnce(
          async () => {
            await commit()
            throw new Error('Controlled failure after commit')
          },
        )
      }
      const response = await createConnection(
        request(connectionPath, 'POST', connection),
      )
      expect(response.status).toBe(500)
      expect(await response.json()).toMatchObject({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
      })
      expect(record.mock.calls.map(([entry]) => entry)).toMatchObject([
        {
          operation: 'administration.ai_connection.create',
          response_outcome: 'technical_error',
          write_outcome: writeOutcome,
        },
      ])
      const connections = await db.query(
        'SELECT [id] FROM [ai_connections] WHERE [administration_name] = @0',
        [connection.administrationName],
      )
      expect(connections).toHaveLength(saved)
    },
  )
})
