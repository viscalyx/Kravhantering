import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET as readActionLog } from '@/app/api/admin/audit-events/route'
import { POST as decideLibrary } from '@/app/api/deviations/[id]/decision/route'
import { GET as readLibrary } from '@/app/api/deviations/[id]/route'
import { POST as decideLocal } from '@/app/api/specification-local-deviations/[id]/decision/route'
import { GET as readLocal } from '@/app/api/specification-local-deviations/[id]/route'
import {
  createDeviation,
  createSpecificationLocalDeviation,
  requestReview,
  requestSpecificationLocalReview,
} from '@/lib/dal/deviations'
import {
  createSpecificationLocalRequirement,
  linkRequirementsToSpecificationAtomically,
} from '@/lib/dal/requirements-specifications'
import { setWriteOtelRecorder } from '@/lib/observability/write-attempt'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import { requireTestValue } from '@/tests/helpers/require-test-value'
import {
  createArea,
  createPublishedRequirement,
  createSpecificationFixture,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

const routeDatabase = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: routeDatabase,
}))

function asActor(path: string, role: string, body?: object) {
  const request = new NextRequest(`https://example.test${path}`, {
    body: body && JSON.stringify(body),
    headers: body && { 'Content-Type': 'application/json' },
    method: body ? 'POST' : 'GET',
  })
  attachVerifiedActor(request, {
    displayName: 'Decision integration actor',
    hsaId: 'SE5560000001-sqlreviewer',
    id: 'sql-reviewer',
    isAuthenticated: true,
    roles: [role],
    source: 'oidc',
  })
  return request
}

describe('Review decision observations with SQL Server', () => {
  const database = useSqlIntegrationDatabase()
  afterEach(() => {
    setWriteOtelRecorder(undefined)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  async function pendingDeviation(kind: 'library' | 'local') {
    const db = database()
    const specification = await createSpecificationFixture(db, 'REVIEW-OBS')
    if (kind === 'local') {
      const requirement = await createSpecificationLocalRequirement(
        db,
        specification.id,
        { description: 'Review decision observation' },
      )
      const deviation = await createSpecificationLocalDeviation(db, {
        specificationLocalRequirementId: requirement.id,
        motivation: 'Change request',
      })
      await requestSpecificationLocalReview(db, deviation.id)
      return deviation
    }
    const area = await createArea(db, { prefix: 'REVIEW-OBS' })
    const requirement = await createPublishedRequirement(
      db,
      area.id,
      'Review decision observation',
    )
    await linkRequirementsToSpecificationAtomically(db, specification.id, {
      requirementIds: [requirement.requirementId],
    })
    const [item] = await db.query<Array<{ id: number }>>(
      'SELECT id FROM requirements_specification_items WHERE requirements_specification_id = @0 AND requirement_id = @1',
      [specification.id, requirement.requirementId],
    )
    const deviation = await createDeviation(db, {
      specificationItemId: requireTestValue(item).id,
      motivation: 'Change request',
    })
    await requestReview(db, deviation.id)
    return deviation
  }

  it.each(['library', 'local'] as const)(
    'keeps a saved %s decision visible when acknowledgement fails after commit',
    async kind => {
      const db = database()
      routeDatabase.mockResolvedValue(db)
      const { id } = await pendingDeviation(kind)
      const library = kind === 'library'
      const path = `/api/${library ? 'deviations' : 'specification-local-deviations'}/${id}`
      const params = { params: Promise.resolve({ id: String(id) }) }
      const record = vi.fn()
      vi.stubEnv('OTEL_SDK_ENABLED', 'true')
      vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
      setWriteOtelRecorder(record)

      const createRunner = db.createQueryRunner.bind(db)
      vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
        const runner = createRunner(mode)
        const commit = runner.commitTransaction.bind(runner)
        const release = runner.release.bind(runner)
        let committed = false
        vi.spyOn(runner, 'commitTransaction').mockImplementation(async () => {
          await commit()
          committed = true
        })
        vi.spyOn(runner, 'release').mockImplementation(async () => {
          await release()
          if (committed) throw new Error('Acknowledgement unavailable')
        })
        return runner
      })
      const response = await (library ? decideLibrary : decideLocal)(
        asActor(`${path}/decision`, 'Reviewer', {
          decision: 2,
          decisionMotivation: 'Reviewed decision',
        }),
        params,
      )
      expect(response.status).toBe(500)
      expect(await response.json()).toMatchObject({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
      })
      expect(record).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          operation: `deviation.${kind}.reject`,
          response_outcome: 'technical_error',
          write_outcome: 'committed',
        }),
        expect.arrayContaining([expect.objectContaining({ stage: 'write' })]),
        null,
      )
      vi.restoreAllMocks()
      const saved = await (library ? readLibrary : readLocal)(
        asActor(path, 'Reviewer'),
        params,
      )
      expect(saved.status).toBe(200)
      expect(await saved.json()).toMatchObject({
        decision: 2,
        decisionMotivation: 'Reviewed decision',
      })
      if (library) {
        const audit = await readActionLog(
          asActor('/api/admin/audit-events?action=deviation.decision', 'Admin'),
        )
        expect(audit.status).toBe(200)
        const { events } = await audit.json()
        expect(
          events.filter(
            (event: { targetId: string }) => event.targetId === String(id),
          ),
        ).toEqual([expect.objectContaining({ action: 'deviation.decision' })])
      }
    },
  )
  it('rolls back the library decision when the Action log write fails', async () => {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const { id } = await pendingDeviation('library')
    const path = `/api/deviations/${id}`
    const params = { params: Promise.resolve({ id: String(id) }) }
    const record = vi.fn()
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    setWriteOtelRecorder(record)

    const createRunner = db.createQueryRunner.bind(db)
    vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
      const runner = createRunner(mode)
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
    const response = await decideLibrary(
      asActor(`${path}/decision`, 'Reviewer', {
        decision: 2,
        decisionMotivation: 'Reviewed decision',
      }),
      params,
    )
    expect(response.status).toBe(500)
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'deviation.library.reject',
        response_outcome: 'technical_error',
        write_outcome: 'rolled_back',
        stage: 'audit',
      }),
      expect.any(Array),
      null,
    )
    vi.restoreAllMocks()
    const saved = await readLibrary(asActor(path, 'Reviewer'), params)
    expect(saved.status).toBe(200)
    expect(await saved.json()).toMatchObject({ decision: null })
    const audit = await readActionLog(
      asActor('/api/admin/audit-events?action=deviation.decision', 'Admin'),
    )
    expect(audit.status).toBe(200)
    expect((await audit.json()).events).not.toContainEqual(
      expect.objectContaining({ targetId: String(id) }),
    )
  })
})
