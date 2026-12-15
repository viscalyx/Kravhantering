import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST as transition } from '@/app/api/requirement-transitions/[id]/route'
import { POST as deleteDraft } from '@/app/api/requirements/[id]/delete-draft/route'
import { POST as reactivate } from '@/app/api/requirements/[id]/reactivate/route'
import { POST as restore } from '@/app/api/requirements/[id]/restore/route'
import {
  DELETE as archive,
  PUT as edit,
} from '@/app/api/requirements/[id]/route'
import { POST as create } from '@/app/api/requirements/route'
import { createKravhanteringMcpServer } from '@/lib/mcp/server'
import { setWriteOtelRecorder } from '@/lib/observability/write-attempt'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import { createRequirementsRuntime } from '@/lib/requirements/server'
import {
  STATUS_ARCHIVED,
  STATUS_DRAFT,
  STATUS_PUBLISHED,
  STATUS_REVIEW,
} from '@/lib/requirements/status-constants.mjs'
import {
  createArea,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

const routeDatabase = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getRequestSqlServerDataSource: routeDatabase,
}))

function routeRequest(
  path: string,
  method: string,
  body: object,
  roles = ['Admin'],
) {
  const request = new Request(`https://example.test${path}`, {
    ...(method !== 'DELETE' ? { body: JSON.stringify(body) } : {}),
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://example.test',
      'X-Requested-With': 'XMLHttpRequest',
    },
    method,
  })
  attachVerifiedActor(request, {
    displayName: 'SQL Integration Actor',
    hsaId: 'SE5560000001-sqltest1',
    id: 'sql-integration-actor',
    isAuthenticated: true,
    roles,
    source: 'oidc',
  })
  return request
}

function completedObservations(calls: unknown[][]) {
  return calls.flatMap(([entry]) => {
    if (typeof entry !== 'string' || !entry.startsWith('{')) return []
    const parsed = JSON.parse(entry)
    return parsed.event === 'write.attempt.completed' ? [parsed] : []
  })
}

describe('Requirement lifecycle observations with SQL Server', () => {
  const database = useSqlIntegrationDatabase()
  afterEach(() => {
    setWriteOtelRecorder(undefined)
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('distinguishes a committed edit from a stale edit of the same version', async () => {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const area = await createArea(db)
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const created = await create(
      routeRequest('/api/requirements', 'POST', {
        areaId: area.id,
        description: 'Lifecycle original description',
      }),
    )
    expect(created.status).toBe(201)
    const { requirement, version } = await created.json()
    const path = `/api/requirements/${requirement.id}`
    const context = { params: Promise.resolve({ id: String(requirement.id) }) }
    const editRequest = (description: string) =>
      routeRequest(path, 'PUT', {
        baseVersionId: version.id,
        baseRevisionToken: version.revisionToken,
        description,
      })

    expect(
      (await edit(editRequest('Lifecycle accepted edit'), context)).status,
    ).toBe(200)
    const stale = await edit(editRequest('Lifecycle rejected edit'), context)
    expect(stale.status).toBe(409)
    expect(await stale.json()).toMatchObject({
      details: { reason: 'stale_requirement_edit' },
    })
    expect(completedObservations(info.mock.calls)).toEqual([
      expect.objectContaining({
        operation: 'requirement.create',
        response_outcome: 'success',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.edit',
        response_outcome: 'success',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.edit',
        reason: 'version_conflict',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      }),
    ])
    const rows = await db.query(
      'SELECT description FROM requirement_versions WHERE requirement_id = @0',
      [requirement.id],
    )
    expect(rows).toEqual([{ description: 'Lifecycle accepted edit' }])
  })

  it('observes each REST lifecycle action and leaves rejected transitions unwritten', async () => {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const area = await createArea(db)
    const created = await create(
      routeRequest('/api/requirements', 'POST', {
        areaId: area.id,
        description: 'Lifecycle stages fixture',
      }),
    )
    expect(created.status).toBe(201)
    const { requirement } = await created.json()
    const path = `/api/requirements/${requirement.id}`
    const transitionPath = `/api/requirement-transitions/${requirement.id}`
    const context = { params: Promise.resolve({ id: String(requirement.id) }) }
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const recordSpans = vi.fn()
    setWriteOtelRecorder(recordSpans)
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const move = (statusId: number) =>
      transition(
        routeRequest(transitionPath, 'POST', { statusId }, [
          'Admin',
          'Reviewer',
        ]),
        context,
      )
    const getStatuses = async () => {
      const versions: { status: number }[] = await db.query(
        'SELECT requirement_status_id AS status FROM requirement_versions WHERE requirement_id = @0 ORDER BY version_number',
        [requirement.id],
      )
      return versions.map(version => version.status)
    }

    expect((await move(STATUS_REVIEW)).status).toBe(200)
    expect((await move(STATUS_ARCHIVED)).status).toBe(409)
    expect(await getStatuses()).toEqual([STATUS_REVIEW])
    expect((await move(STATUS_DRAFT)).status).toBe(200)
    expect((await move(STATUS_REVIEW)).status).toBe(200)
    expect((await move(STATUS_PUBLISHED)).status).toBe(200)
    expect(
      (await archive(routeRequest(path, 'DELETE', {}), context)).status,
    ).toBe(200)
    expect((await move(STATUS_ARCHIVED)).status).toBe(200)
    expect(
      (
        await restore(
          routeRequest(`${path}/restore`, 'POST', { versionNumber: 1 }),
          context,
        )
      ).status,
    ).toBe(200)
    expect(await getStatuses()).toEqual([STATUS_ARCHIVED, STATUS_DRAFT])
    expect(
      (
        await deleteDraft(
          routeRequest(`${path}/delete-draft`, 'POST', {}),
          context,
        )
      ).status,
    ).toBe(200)
    expect(await getStatuses()).toEqual([STATUS_ARCHIVED])
    expect(
      (
        await reactivate(
          routeRequest(`${path}/reactivate`, 'POST', {}),
          context,
        )
      ).status,
    ).toBe(200)
    expect(await getStatuses()).toEqual([STATUS_ARCHIVED, STATUS_DRAFT])

    expect(completedObservations(info.mock.calls)).toEqual([
      expect.objectContaining({
        operation: 'requirement.submit_for_review',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.approve_archiving',
        response_outcome: 'rejected',
        reason: 'lifecycle_rejected',
        write_outcome: 'not_started',
      }),
      expect.objectContaining({
        operation: 'requirement.return_to_draft',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.submit_for_review',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.publish',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.initiate_archiving',
        method: 'delete',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.approve_archiving',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.restore_version',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.delete_draft',
        write_outcome: 'committed',
      }),
      expect.objectContaining({
        operation: 'requirement.reactivate',
        write_outcome: 'committed',
      }),
    ])
    expect(recordSpans).toHaveBeenCalledTimes(10)
    expect(recordSpans.mock.calls[0][1]).toEqual(
      expect.arrayContaining([
        ...['authorization', 'read', 'write', 'readback', 'response'].map(
          stage => expect.objectContaining({ stage }),
        ),
      ]),
    )
  })

  it('records final MCP tool outcomes including SDK validation rejection', async () => {
    const db = database()
    const area = await createArea(db)
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const request = routeRequest('/api/mcp', 'POST', {})
    const { service } = createRequirementsRuntime(db)
    const server = createKravhanteringMcpServer(service, request)
    const client = new Client({ name: 'lifecycle-sql', version: '1' })
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair()

    await server.connect(serverTransport)
    await client.connect(clientTransport)
    try {
      const call = (args: Record<string, unknown>) =>
        client.callTool({
          name: 'requirements_manage_requirement',
          arguments: args,
        })
      const invalid = await call({
        operation: 'create',
        requirement: { areaId: area.id },
      })
      expect(invalid.isError).toBe(true)
      const created = await call({
        operation: 'create',
        requirement: { areaId: area.id, description: 'MCP lifecycle fixture' },
      })
      expect(created.isError).toBeFalsy()
      const rows = await db.query(
        'SELECT description FROM requirement_versions WHERE description = @0',
        ['MCP lifecycle fixture'],
      )
      expect(rows).toEqual([{ description: 'MCP lifecycle fixture' }])
      await vi.waitFor(() => {
        expect(completedObservations(info.mock.calls)).toEqual([
          expect.objectContaining({
            operation: 'requirement.create',
            source: 'mcp',
            response_outcome: 'rejected',
            stage: 'validation',
            write_outcome: 'not_started',
          }),
          expect.objectContaining({
            operation: 'requirement.create',
            source: 'mcp',
            response_outcome: 'success',
            write_outcome: 'committed',
          }),
        ])
      })
    } finally {
      await client.close()
      await server.close()
    }
  })
})
