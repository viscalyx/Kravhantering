import { NextRequest } from 'next/server'
import { describe, expect, it, vi } from 'vitest'
import { GET as readActionLog } from '@/app/api/admin/audit-events/route'
import { GET as readRequirementTypes } from '@/app/api/requirement-types/route'
import {
  GET as readRequirement,
  PUT as saveRequirement,
} from '@/app/api/requirements/[id]/route'
import {
  POST as createRequirement,
  GET as listRequirements,
} from '@/app/api/requirements/route'
import { readResponseMessage } from '@/lib/http/response-message'
import { type ActorContext, attachVerifiedActor } from '@/lib/requirements/auth'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsLogger } from '@/lib/requirements/logging'
import { withLogging } from '@/lib/requirements/service-shared'
import { AiVerificationSqlLogger } from '@/lib/typeorm/ai-verification-sql-logger'
import {
  createArea,
  makeRequestContext,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

const { getDataSource } = vi.hoisted(() => ({ getDataSource: vi.fn() }))

vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: getDataSource,
}))

function asActor(
  path: string,
  actor: ActorContext,
  init?: ConstructorParameters<typeof NextRequest>[1],
) {
  const request = new NextRequest(`https://example.test${path}`, init)
  attachVerifiedActor(request, actor)
  return request
}

describe('SQL failure diagnostic linkage', () => {
  const database = useSqlIntegrationDatabase()

  it('links real requirement save failures to restricted SQL diagnostics and preserves the Action log boundary', async () => {
    const db = database()
    getDataSource.mockResolvedValue(db)
    const { actor } = await makeRequestContext()
    const { id: areaId } = await createArea(db)
    const mutatingRequest = (
      path: string,
      method: 'POST' | 'PUT',
      body: Record<string, unknown>,
    ) =>
      asActor(path, actor, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

    const createPath = '/api/requirements'
    const initialDescription = 'Existing test requirement'
    const created = await createRequirement(
      mutatingRequest(createPath, 'POST', {
        areaId,
        description: initialDescription,
      }),
    )
    expect(created.status).toBe(201)
    const { requirement, version } = await created.json()
    const params = Promise.resolve({ id: requirement.uniqueId as string })
    const editPath = `${createPath}/${requirement.uniqueId}`
    const fixtureError = 'Controlled requirement Action log test failure'
    const createDescription = 'Uncommitted test requirement'
    await db.query(`CREATE TRIGGER [fail_requirement_save_audit]
      ON [action_audit_events] AFTER INSERT AS
      BEGIN
        SET NOCOUNT ON;
        IF EXISTS (SELECT 1 FROM inserted WHERE action IN
          (N'requirement.create', N'requirement.edit'))
          THROW 51021, '${fixtureError}', 1;
      END`)
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const responses = [
        await createRequirement(
          mutatingRequest(createPath, 'POST', {
            areaId,
            description: createDescription,
          }),
        ),
        await saveRequirement(
          mutatingRequest(editPath, 'PUT', {
            areaId,
            baseRevisionToken: version.revisionToken,
            baseVersionId: version.id,
            description: 'Uncommitted test edit',
          }),
          { params },
        ),
      ]
      const entries = log.mock.calls.flatMap(([value]) => {
        if (typeof value !== 'string' || !value.startsWith('{')) return []
        const entry = JSON.parse(value)
        return entry.event === 'sql.operation.failed' ? [entry] : []
      })
      expect(entries).toHaveLength(responses.length)
      for (const [index, response] of responses.entries()) {
        expect(response.status).toBe(500)
        const body = await response.clone().json()
        expect(body).toMatchObject({
          code: 'sql_failure',
          correlationId: expect.any(String),
          timestamp: expect.any(String),
        })
        expect(entries[index]).toMatchObject({
          correlation_id: body.correlationId,
          timestamp: body.timestamp,
          error: {
            message: expect.stringContaining(fixtureError),
            sql: { number: 51021 },
          },
        })
        expect(await response.clone().text()).not.toContain(fixtureError)
        const notice = await readResponseMessage(response, 'sv')
        expect(notice).toContain(body.correlationId)
        expect(notice).toContain(body.timestamp)
        expect(notice).not.toContain(fixtureError)
      }
      expect(entries[0].correlation_id).not.toBe(entries[1].correlation_id)

      const detail = await readRequirement(asActor(editPath, actor), {
        params,
      })
      expect(detail.status).toBe(200)
      expect(await detail.json()).toMatchObject({
        versions: [{ description: initialDescription }],
      })

      const list = await listRequirements(
        asActor(
          `${createPath}?descriptionSearch=${encodeURIComponent(createDescription)}`,
          actor,
        ),
      )
      expect(list.status).toBe(200)
      expect(await list.json()).toMatchObject({ requirements: [] })

      const auditPath = '/api/admin/audit-events'
      const actionLog = await readActionLog(asActor(auditPath, actor))
      expect(actionLog.status).toBe(200)
      const audit = await actionLog.json()
      expect(audit.events).toEqual([
        expect.objectContaining({ action: 'requirement.create' }),
      ])
      expect(JSON.stringify(audit)).not.toContain(fixtureError)
      const unauthorizedAudit = await readActionLog(
        asActor(auditPath, { ...actor, roles: [] }),
      )
      expect(unauthorizedAudit.status).toBe(403)
    } finally {
      log.mockRestore()
      await db.query('DROP TRIGGER [fail_requirement_save_audit]')
    }
  })

  it('reports a failed catalog read independently of the empty catalog contract', async () => {
    const db = database()
    getDataSource.mockResolvedValue(db)
    const request = new Request('https://example.test/api/requirement-types')
    const query = db.query.bind(db)
    const failCatalog = vi
      .spyOn(db, 'query')
      .mockImplementationOnce(() =>
        query('SELECT * FROM [missing_catalog_reference_fixture]'),
      )
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await readRequirementTypes(request)
      const body = await response.clone().json()
      expect(response.status).toBe(500)
      expect(body).toMatchObject({
        code: 'sql_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
      })
      expect(await readResponseMessage(response, 'sv')).toContain(
        body.timestamp,
      )
      expect(log).toHaveBeenCalledTimes(1)
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
        event: 'sql.operation.failed',
        correlation_id: body.correlationId,
        timestamp: body.timestamp,
        error: { sql: { number: 208 } },
      })
      const valid = await readRequirementTypes(request)
      expect(valid.status).toBe(200)
      expect(await valid.json()).toMatchObject({ types: expect.any(Array) })
    } finally {
      failCatalog.mockRestore()
      log.mockRestore()
    }
  })

  it.each([false, true])(
    'links a real service SQL failure to HTTP and displayed references with database logging %s',
    async enabled => {
      const db = database()
      const previousLogger = db.logger
      db.logger = new AiVerificationSqlLogger(enabled ? ['error'] : false)
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      try {
        let caught: unknown
        try {
          await withLogging(
            createRequirementsLogger(),
            await makeRequestContext(),
            'requirements.read',
            {},
            () => db.query('SELECT * FROM [missing_sql_reference_fixture]'),
          )
        } catch (error) {
          caught = error
        }
        expect(caught).toBeInstanceOf(Error)
        const payload = toHttpErrorPayload(caught)
        expect(payload.status).toBe(500)
        const entries = log.mock.calls
          .map(call => JSON.parse(call[0]))
          .filter(entry => entry.event === 'sql.operation.failed')
        expect(entries).toHaveLength(1)
        expect(entries[0]).toMatchObject({
          correlation_id: payload.body.correlationId,
          timestamp: payload.body.timestamp,
          error: {
            message: expect.stringContaining('missing_sql_reference_fixture'),
            stack: expect.any(String),
            sql: { number: 208 },
          },
        })
        expect(
          await readResponseMessage(Response.json(payload.body), 'en'),
        ).toContain(payload.body.correlationId)
        expect(JSON.stringify(payload)).not.toContain(
          'missing_sql_reference_fixture',
        )
        expect(await db.query('SELECT 1 AS usable')).toEqual([{ usable: 1 }])
      } finally {
        log.mockRestore()
        db.logger = previousLogger
      }
    },
  )
})
