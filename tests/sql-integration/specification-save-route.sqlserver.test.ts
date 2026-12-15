import { setTimeout as delay } from 'node:timers/promises'
import { NextResponse } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PATCH, PUT } from '@/app/api/requirements-specifications/[id]/route'
import { recordAllowedActionAuditEvent } from '@/lib/audit/action-audit'
import {
  canAuthorSpecification,
  getSpecificationById,
} from '@/lib/dal/requirements-specifications'
import { getRequestSqlServerDataSource, type SqlServerDatabase } from '@/lib/db'
import { readResponseMessage } from '@/lib/http/response-message'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import {
  createSpecificationFixture,
  makeRequestContext,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: vi.fn(),
}))

vi.mock('@/lib/dal/requirements-specifications', async importOriginal => {
  const actual =
    await importOriginal<
      typeof import('@/lib/dal/requirements-specifications')
    >()
  return {
    ...actual,
    canAuthorSpecification: vi.fn(actual.canAuthorSpecification),
  }
})

vi.mock('@/lib/audit/action-audit', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/audit/action-audit')>()
  return {
    ...actual,
    recordAllowedActionAuditEvent: vi.fn(actual.recordAllowedActionAuditEvent),
  }
})

function events(spy: ReturnType<typeof vi.spyOn>, event: string) {
  return spy.mock.calls.flatMap((call: unknown[]) => {
    try {
      const entry = JSON.parse(String(call[0]))
      return entry.event === event ? [entry] : []
    } catch {
      return []
    }
  })
}

async function saveSpecification(
  method: 'PUT' | 'PATCH',
  id: number,
  body: Record<string, unknown>,
  denied = false,
) {
  const request = new Request(
    `https://example.test/api/requirements-specifications/${id}`,
    {
      body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' },
      method,
    },
  )
  const { actor } = await makeRequestContext()
  attachVerifiedActor(request, {
    ...actor,
    ...(denied ? { hsaId: 'SE5560000001-outsider', roles: ['Reviewer'] } : {}),
  })
  const handler = method === 'PUT' ? PUT : PATCH
  return handler(request, { params: Promise.resolve({ id: String(id) }) })
}

async function updateAuditCount(db: SqlServerDatabase, id: number) {
  const rows: Array<{ count: number }> = await db.query(
    'SELECT COUNT(*) AS count FROM action_audit_events WHERE action = @0 AND target_id = @1',
    ['specification.update', String(id)],
  )
  return rows[0]?.count
}

describe('specification metadata save observations', () => {
  const database = useSqlIntegrationDatabase()
  let info: ReturnType<typeof vi.spyOn>
  let error: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    vi.mocked(getRequestSqlServerDataSource).mockResolvedValue(database())
    info = vi.spyOn(console, 'info').mockImplementation(() => {})
    error = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('counts PUT and a no-op PATCH once each, including pre-write authorization time', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(db, 'OBSERVED-SAVE')
    const minimumWaitMs = 40
    vi.mocked(canAuthorSpecification).mockImplementationOnce(async () => {
      await delay(minimumWaitMs)
      return true
    })

    const put = await saveSpecification('PUT', id, { name: 'Private name' })
    expect(put.status).toBe(200)
    expect(await put.json()).toMatchObject({ name: 'Private name' })
    const patch = await saveSpecification('PATCH', id, { name: 'Private name' })
    expect(patch.status).toBe(200)
    expect(await patch.json()).toMatchObject({ name: 'Private name' })
    expect(await updateAuditCount(db, id)).toBe(2)

    const completed = events(info, 'write.attempt.completed')
    expect(completed).toHaveLength(2)
    expect(completed).toMatchObject([
      {
        duration_ms: expect.any(Number),
        method: 'put',
        operation: 'specification.save_metadata',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
      {
        method: 'patch',
        operation: 'specification.save_metadata',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
    ])
    expect(completed[0].duration_ms).toBeGreaterThanOrEqual(minimumWaitMs)
    expect(JSON.stringify(completed)).not.toMatch(
      /Private name|OBSERVED-SAVE|sqltest1/,
    )
  })

  it('separates denied access from a code conflict without a successful write', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(db, 'OBSERVED-ORIGINAL')
    await createSpecificationFixture(db, 'OBSERVED-TAKEN')

    const denied = await saveSpecification(
      'PUT',
      id,
      { name: 'Rejected' },
      true,
    )
    expect(denied.status).toBe(403)
    const taken = await saveSpecification('PATCH', id, {
      specificationCode: 'OBSERVED-TAKEN',
    })
    expect(taken.status).toBe(409)
    expect(await taken.json()).toEqual({ error: 'specification_code_taken' })
    expect(await getSpecificationById(db, id)).toMatchObject({
      name: 'OBSERVED-ORIGINAL specification',
      specificationCode: 'OBSERVED-ORIGINAL',
    })
    expect(await updateAuditCount(db, id)).toBe(0)

    expect(events(info, 'write.attempt.completed')).toMatchObject([
      {
        reason: 'access_denied',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      },
      {
        reason: 'specification_code_taken',
        response_outcome: 'rejected',
        write_outcome: 'unknown',
      },
    ])
  })

  it('links a SQL error reference without a trace and reports an unconfirmed rollback', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(db, 'OBSERVED-ROLLBACK')
    vi.mocked(recordAllowedActionAuditEvent).mockImplementationOnce(manager =>
      manager.query('SELECT 1 FROM [missing_specification_audit_fixture]'),
    )

    const response = await saveSpecification('PUT', id, { name: 'Uncommitted' })
    expect(response.status).toBe(500)
    const failure = await response.clone().json()
    expect(failure).toMatchObject({ code: 'sql_failure' })
    expect(await readResponseMessage(response, 'sv')).toContain(
      failure.timestamp,
    )
    expect(await getSpecificationById(db, id)).toMatchObject({
      name: 'OBSERVED-ROLLBACK specification',
    })
    expect(await updateAuditCount(db, id)).toBe(0)
    expect(events(info, 'write.attempt.completed')).toMatchObject([
      { response_outcome: 'technical_error', write_outcome: 'unknown' },
    ])
    const reference = {
      correlation_id: failure.correlationId,
      timestamp: failure.timestamp,
    }
    expect(events(error, 'write.attempt.failed')).toMatchObject([
      { ...reference, write_outcome: 'unknown' },
    ])
    expect(events(error, 'sql.operation.failed')).toMatchObject([reference])
    expect(JSON.stringify(failure)).not.toContain(
      'missing_specification_audit_fixture',
    )
  })

  it('confirms a rollback when an audit failure is followed by a successful rollback', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(
      db,
      'OBSERVED-EXPLICIT-ROLLBACK',
    )
    vi.mocked(recordAllowedActionAuditEvent).mockRejectedValueOnce(
      new Error('Controlled audit failure'),
    )

    const response = await saveSpecification('PUT', id, { name: 'Uncommitted' })
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ code: 'write_failure' })
    expect(await getSpecificationById(db, id)).toMatchObject({
      name: 'OBSERVED-EXPLICIT-ROLLBACK specification',
    })
    expect(await updateAuditCount(db, id)).toBe(0)
    expect(events(info, 'write.attempt.completed')).toMatchObject([
      { response_outcome: 'technical_error', write_outcome: 'rolled_back' },
    ])
  })

  it('keeps an unacknowledged commit unknown even if the write later proves durable', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(db, 'OBSERVED-UNKNOWN')
    const createQueryRunner = db.createQueryRunner.bind(db)
    vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
      const runner = createQueryRunner(mode)
      const commit = runner.commitTransaction.bind(runner)
      runner.commitTransaction = async () => {
        await commit()
        throw new Error('Controlled loss of commit acknowledgement')
      }
      return runner
    })

    const response = await saveSpecification('PATCH', id, {
      name: 'Saved with unknown acknowledgement',
    })
    expect(response.status).toBe(500)
    expect(await response.json()).toMatchObject({ code: 'write_failure' })
    expect(events(info, 'write.attempt.completed')).toMatchObject([
      { response_outcome: 'technical_error', write_outcome: 'unknown' },
    ])
    expect(await getSpecificationById(db, id)).toMatchObject({
      name: 'Saved with unknown acknowledgement',
    })
    expect(await updateAuditCount(db, id)).toBe(1)
  })

  it('preserves a committed change and provides a reference for a response error', async () => {
    const db = database()
    const { id } = await createSpecificationFixture(db, 'OBSERVED-RESPONSE')
    vi.spyOn(NextResponse, 'json').mockImplementationOnce(() => {
      throw new Error('Controlled response failure')
    })

    const response = await saveSpecification('PUT', id, { name: 'Committed' })
    expect(response.status).toBe(500)
    const failure = await response.clone().json()
    expect(failure).toMatchObject({ code: 'write_failure' })
    const message = await readResponseMessage(response, 'sv')
    expect(message).toContain(failure.correlationId)
    expect(message).toContain(failure.timestamp)
    expect(await getSpecificationById(db, id)).toMatchObject({
      name: 'Committed',
    })
    expect(await updateAuditCount(db, id)).toBe(1)
    expect(events(info, 'write.attempt.completed')).toMatchObject([
      {
        reason: 'response_after_write',
        response_outcome: 'technical_error',
        write_outcome: 'committed',
      },
    ])
    expect(events(error, 'write.attempt.failed')).toMatchObject([
      {
        correlation_id: failure.correlationId,
        timestamp: failure.timestamp,
        write_outcome: 'committed',
      },
    ])
    expect(
      JSON.stringify(events(info, 'write.attempt.completed')),
    ).not.toContain(failure.correlationId)
  })
})
