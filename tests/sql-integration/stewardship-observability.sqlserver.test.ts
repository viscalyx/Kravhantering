import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET as readActionLog } from '@/app/api/admin/audit-events/route'
import { POST as lock } from '@/app/api/requirements-specifications/[id]/rfi-list/lock/route'
import { GET as readRfiList } from '@/app/api/requirements-specifications/[id]/rfi-list/route'
import { setWriteOtelRecorder } from '@/lib/observability/write-attempt'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import {
  createSpecificationFixture,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

const routeDatabase = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: routeDatabase,
}))

function asActor(path: string, method = 'GET', roles = ['Admin']) {
  const request = new NextRequest(`https://example.test${path}`, { method })
  attachVerifiedActor(request, {
    displayName: 'RFI integration actor',
    hsaId: 'SE5560000001-rfiauthor',
    id: 'rfi-integration-actor',
    isAuthenticated: true,
    roles,
    source: 'oidc',
  })
  return request
}

describe('Stewardship observations with SQL Server', () => {
  const database = useSqlIntegrationDatabase()
  afterEach(() => {
    setWriteOtelRecorder(undefined)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('keeps the locked revision and Action log entry after a readback failure', async () => {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const specification = await createSpecificationFixture(
      db,
      'SQL-RFI-READBACK',
    )
    const path = `/api/requirements-specifications/${specification.id}/rfi-list`
    const params = { params: Promise.resolve({ id: String(specification.id) }) }
    const record = vi.fn()
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    setWriteOtelRecorder(record)

    // The readback owns a separate read transaction. Fail that boundary once.
    vi.spyOn(db, 'transaction').mockRejectedValueOnce(
      new Error('Readback unavailable'),
    )
    const failed = await lock(asActor(`${path}/lock`, 'POST'), params)

    expect(failed.status).toBe(500)
    expect(await failed.json()).toMatchObject({
      code: 'write_failure',
      correlationId: expect.any(String),
      timestamp: expect.any(String),
    })
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'rfi_list.lock',
        response_outcome: 'technical_error',
        write_outcome: 'committed',
        stage: 'readback',
      }),
      expect.arrayContaining([
        expect.objectContaining({ stage: 'write' }),
        expect.objectContaining({ stage: 'audit' }),
        expect.objectContaining({ stage: 'readback' }),
      ]),
      null,
    )
    const saved = await readRfiList(asActor(path), params)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({
      list: { isLocked: true, lockRevision: 1 },
    })
    const auditPath = '/api/admin/audit-events'
    const audit = await readActionLog(asActor(auditPath))
    expect(audit.status).toBe(200)
    expect(await audit.json()).toMatchObject({
      events: expect.arrayContaining([
        expect.objectContaining({
          action: 'specification_rfi_list.lock',
          targetId: String(specification.id),
          detailsJson: '{"lockRevision":1}',
        }),
      ]),
    })
    expect((await readActionLog(asActor(auditPath, 'GET', []))).status).toBe(
      403,
    )
  })

  it('rolls back the lock and revision when the Action log entry cannot be saved', async () => {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const specification = await createSpecificationFixture(db, 'SQL-RFI-AUDIT')
    const path = `/api/requirements-specifications/${specification.id}/rfi-list`
    const params = { params: Promise.resolve({ id: String(specification.id) }) }
    const record = vi.fn()
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    setWriteOtelRecorder(record)

    const original = db.createQueryRunner.bind(db)
    vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
      const runner = original(mode)
      const query = runner.manager.query.bind(runner.manager)
      vi.spyOn(runner.manager, 'query').mockImplementation(
        (sql, parameters) => {
          if (sql.includes('INSERT INTO action_audit_events')) {
            return Promise.reject(new Error('Action log unavailable'))
          }
          return query(sql, parameters)
        },
      )
      return runner
    })

    const failed = await lock(asActor(`${path}/lock`, 'POST'), params)
    expect(failed.status).toBe(500)
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'rfi_list.lock',
        write_outcome: 'rolled_back',
        response_outcome: 'technical_error',
        stage: 'audit',
      }),
      expect.any(Array),
      null,
    )
    const saved = await readRfiList(asActor(path), params)
    expect(await saved.json()).toMatchObject({
      list: { isLocked: false, lockRevision: 0 },
    })
    const audit = await readActionLog(
      asActor('/api/admin/audit-events?action=specification_rfi_list.lock'),
    )
    const { events } = await audit.json()
    expect(events).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ targetId: String(specification.id) }),
      ]),
    )
  })
})
