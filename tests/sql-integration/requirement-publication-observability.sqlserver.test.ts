import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { POST } from '@/app/api/requirement-transitions/[id]/route'
import {
  createRequirement,
  initiateArchiving,
  transitionStatus,
} from '@/lib/dal/requirements'
import { readResponseMessage } from '@/lib/http/response-message'
import { createKravhanteringMcpServer } from '@/lib/mcp/server'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import { createRequirementsRuntime } from '@/lib/requirements/server'
import {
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

function publicationRequest(id: number, roles = ['Reviewer']) {
  const request = new Request(
    `https://example.test/api/requirement-transitions/${id}`,
    {
      body: JSON.stringify({ statusId: STATUS_PUBLISHED }),
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://example.test',
        'X-Requested-With': 'XMLHttpRequest',
      },
      method: 'POST',
    },
  )
  attachVerifiedActor(request, {
    displayName: 'SQL Integration Actor',
    hsaId: 'SE5560000001-sqltest1',
    id: 'sql-integration-actor',
    isAuthenticated: true,
    roles,
    source: 'oidc',
  })
  return POST(request, { params: Promise.resolve({ id: String(id) }) })
}

function eventEntries(calls: unknown[][], event: string) {
  return calls.flatMap(([entry]) => {
    if (typeof entry !== 'string' || !entry.startsWith('{')) return []
    const parsed = JSON.parse(entry)
    return parsed.event === event ? [parsed] : []
  })
}

describe('Requirement publication observations with SQL Server', () => {
  const database = useSqlIntegrationDatabase()

  afterEach(() => vi.restoreAllMocks())

  async function prepare() {
    const db = database()
    routeDatabase.mockResolvedValue(db)
    const area = await createArea(db)
    const { requirement } = await createRequirement(db, {
      description: 'Publication diagnostic fixture',
      requirementAreaId: area.id,
    })
    await transitionStatus(db, requirement.id, STATUS_REVIEW)
    const readSavedVersion = () =>
      db.query(
        'SELECT requirement_status_id AS statusId FROM requirement_versions WHERE requirement_id = @0',
        [requirement.id],
      )
    return { db, requirement, readSavedVersion }
  }

  it('counts role rejection once with delayed authorization and no write', async () => {
    const { db, requirement, readSavedVersion } = await prepare()
    const displayed = vi.spyOn(console, 'info').mockImplementation(() => {})
    const query = db.query.bind(db)
    vi.spyOn(db, 'query').mockImplementation(async (sql, ...parameters) => {
      if (sql.includes('latest.requirement_status_id AS latestStatusId')) {
        await new Promise(resolve => setTimeout(resolve, 40))
      }
      return query(sql, ...parameters)
    })

    expect((await publicationRequest(requirement.id, [])).status).toBe(403)
    expect(
      eventEntries(displayed.mock.calls, 'write.attempt.completed'),
    ).toEqual([
      expect.objectContaining({
        operation: 'requirement.publish',
        reason: 'access_denied',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      }),
    ])
    expect(
      eventEntries(displayed.mock.calls, 'write.attempt.completed')[0]
        .duration_ms,
    ).toBeGreaterThanOrEqual(40)
    await expect(readSavedVersion()).resolves.toEqual([
      { statusId: STATUS_REVIEW },
    ])
  })

  it.each([
    {
      scenario: 'confirmed rollback',
      outcome: 'rolled_back',
      status: 500,
      saved: STATUS_REVIEW,
    },
    {
      scenario: 'lost rollback acknowledgement',
      outcome: 'unknown',
      status: 500,
      saved: STATUS_REVIEW,
    },
    {
      scenario: 'missing readback',
      outcome: 'committed',
      status: 404,
      saved: STATUS_PUBLISHED,
    },
  ])(
    'keeps the write and response outcomes separate after $scenario',
    async ({ scenario, outcome, status, saved }) => {
      const { db, requirement, readSavedVersion } = await prepare()
      const displayed = vi.spyOn(console, 'info').mockImplementation(() => {})
      const diagnostics = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      if (scenario === 'missing readback') {
        const query = db.query.bind(db)
        let detailReads = 0
        vi.spyOn(db, 'query').mockImplementation(async (sql, ...parameters) => {
          if (sql.includes('AS sequenceNumber') && ++detailReads === 2)
            return []
          return query(sql, ...parameters)
        })
      } else {
        const createRunner = db.createQueryRunner.bind(db)
        vi.spyOn(db, 'createQueryRunner').mockImplementation(mode => {
          const runner = createRunner(mode)
          const query = runner.query.bind(runner)
          vi.spyOn(runner, 'query').mockImplementation(async (...args) => {
            const result = await query(...args)
            if (
              runner.isTransactionActive &&
              args[0].includes('INSERT INTO action_audit_events')
            ) {
              throw new Error('Controlled audit failure')
            }
            return result
          })
          if (scenario === 'lost rollback acknowledgement') {
            const rollback = runner.rollbackTransaction.bind(runner)
            vi.spyOn(runner, 'rollbackTransaction').mockImplementation(
              async () => {
                await rollback()
                throw new Error('Controlled acknowledgement failure')
              },
            )
          }
          return runner
        })
      }

      const response = await publicationRequest(requirement.id)
      expect(response.status).toBe(status)
      const failure = await response.clone().json()
      const userMessage = await readResponseMessage(response, 'sv')
      expect(userMessage).toContain(failure.correlationId)
      expect(userMessage).toContain(failure.timestamp)
      expect(
        eventEntries(diagnostics.mock.calls, 'write.attempt.failed'),
      ).toEqual([
        expect.objectContaining({
          correlation_id: failure.correlationId,
          timestamp: failure.timestamp,
          write_outcome: outcome,
          target: expect.objectContaining({
            id: requirement.id,
            versionNumber: 1,
          }),
        }),
      ])
      expect(
        eventEntries(displayed.mock.calls, 'write.attempt.completed'),
      ).toEqual([
        expect.objectContaining({
          operation: 'requirement.publish',
          response_outcome: 'technical_error',
          write_outcome: outcome,
        }),
      ])
      await expect(readSavedVersion()).resolves.toEqual([{ statusId: saved }])
      expect(
        await db.query(
          "SELECT action FROM action_audit_events WHERE action = 'requirement.transition'",
        ),
      ).toEqual(
        saved === STATUS_PUBLISHED
          ? [{ action: 'requirement.transition' }]
          : [],
      )
    },
  )

  it('reports a committed publication with a failed MCP response', async () => {
    const { db, requirement, readSavedVersion } = await prepare()
    const request = new Request('https://example.test/api/mcp')
    attachVerifiedActor(request, {
      displayName: 'SQL Integration Reviewer',
      hsaId: 'SE5560000001-sqltest1',
      id: 'sql-integration-actor',
      isAuthenticated: true,
      roles: ['Reviewer'],
      source: 'mcp',
    })
    const { service } = createRequirementsRuntime(db)
    const server = createKravhanteringMcpServer(service, request)
    const client = new Client({
      name: 'publication-integration',
      version: '1.0.0',
    })
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair()
    const displayed = vi.spyOn(console, 'info').mockImplementation(() => {})
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {})
    const query = db.query.bind(db)
    let detailReads = 0
    vi.spyOn(db, 'query').mockImplementation(async (sql, ...parameters) => {
      if (sql.includes('AS sequenceNumber') && ++detailReads === 2) return []
      return query(sql, ...parameters)
    })

    try {
      await server.connect(serverTransport)
      await client.connect(clientTransport)
      const result = await client.callTool({
        name: 'requirements_transition_requirement',
        arguments: { id: requirement.id, toStatusId: STATUS_PUBLISHED },
      })
      const [diagnostic] = eventEntries(
        diagnostics.mock.calls,
        'write.attempt.failed',
      )
      expect(result).toEqual({
        isError: true,
        content: [
          {
            type: 'text',
            text: expect.stringContaining(
              `Reference: ${diagnostic.correlation_id}. Timestamp: ${diagnostic.timestamp}.`,
            ),
          },
        ],
      })
      expect(
        eventEntries(displayed.mock.calls, 'write.attempt.completed'),
      ).toEqual([
        expect.objectContaining({
          operation: 'requirement.publish',
          response_outcome: 'technical_error',
          source: 'mcp',
          write_outcome: 'committed',
        }),
      ])
      await expect(readSavedVersion()).resolves.toEqual([
        { statusId: STATUS_PUBLISHED },
      ])
    } finally {
      await Promise.allSettled([client.close(), server.close()])
    }
  })

  it('counts archive cancellation only in its own population', async () => {
    const { db, requirement, readSavedVersion } = await prepare()
    await transitionStatus(db, requirement.id, STATUS_PUBLISHED)
    await initiateArchiving(db, requirement.id)
    const displayed = vi.spyOn(console, 'info').mockImplementation(() => {})

    expect((await publicationRequest(requirement.id)).status).toBe(200)
    expect(
      eventEntries(displayed.mock.calls, 'write.attempt.completed'),
    ).toEqual([
      expect.objectContaining({
        operation: 'requirement.cancel_archiving',
        response_outcome: 'success',
        write_outcome: 'committed',
      }),
    ])
    await expect(readSavedVersion()).resolves.toEqual([
      { statusId: STATUS_PUBLISHED },
    ])
  })
})
