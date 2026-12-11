import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST as connectionAction } from '@/app/api/admin/ai-connections/[connectionId]/actions/route'
import { PATCH as updateConnection } from '@/app/api/admin/ai-connections/[connectionId]/route'
import { POST as createConnection } from '@/app/api/admin/ai-connections/route'
import { PATCH as saveProfile } from '@/app/api/admin/ai-run-profiles/[profileKey]/route'
import { POST as restoreSafetyDefaults } from '@/app/api/admin/ai-safety-rules/[ruleId]/restore-defaults/route'
import { POST as createSafetyTerm } from '@/app/api/admin/ai-safety-rules/route'
import {
  DELETE as deleteSafetyTerm,
  PATCH as editSafetyTerm,
} from '@/app/api/admin/ai-safety-rules/terms/[id]/route'
import { POST as removeSafetyTerms } from '@/app/api/admin/ai-safety-rules/terms/remove/route'
import { VERIFICATION } from '@/lib/__tests__/fixtures/ai-model-verification'
import { createAiConnectionSchema } from '@/lib/ai/admin-contracts'
import { createSqlServerAiAdminStore } from '@/lib/dal/ai-connection-admin'
import { getAiSafetyRuleTermById } from '@/lib/dal/ai-safety-rules'
import { accessIngressStartedAtHeader } from '@/lib/observability/access-observation'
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

function request(
  path: string,
  method: 'DELETE' | 'PATCH' | 'POST',
  body?: unknown,
) {
  return new NextRequest(`https://example.test${path}`, {
    body: JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      [accessIngressStartedAtHeader]: String(
        performance.timeOrigin + performance.now() - 200,
      ),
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

  it('observes safety term settings writes without sharing rule or term details', async () => {
    const db = database()
    const path = '/api/admin/ai-safety-rules'
    const ruleId = 'instruction_override'
    const termText = 'Blue umbrella fixture'
    const body = { direction: 'input', ruleId, termText, termType: 'action' }
    const [rule] = await db.query<Array<{ id: number }>>(
      `INSERT INTO [ai_safety_rules]
         ([rule_id], [category], [name_sv], [name_en], [pattern_kind],
          [sort_order], [created_at], [updated_at])
       OUTPUT inserted.[id]
       VALUES (@0, N'security', N'Test', N'Test', N'paired_terms',
               1, SYSUTCDATETIME(), SYSUTCDATETIME())`,
      [ruleId],
    )
    const [standardTerm] = await db.query<Array<{ id: number }>>(
      `INSERT INTO [ai_safety_rule_terms]
         ([rule_id], [term_type], [term_text], [normalized_term], [direction],
          [standard_direction], [is_standard], [created_at], [updated_at])
       OUTPUT inserted.[id]
       VALUES (@0, N'action', N'Garden table fixture', N'garden table fixture',
               N'output', N'input', 1, SYSUTCDATETIME(), SYSUTCDATETIME())`,
      [rule.id],
    )

    const reviewer = await makeRequestContext()
    auditContext.mockResolvedValueOnce({
      ...reviewer,
      actor: { ...reviewer.actor, roles: ['Reviewer'] },
    })
    expect((await createSafetyTerm(request(path, 'POST', body))).status).toBe(
      403,
    )
    const created = await createSafetyTerm(request(path, 'POST', body))
    expect(created.status).toBe(200)
    const {
      term: { id },
    } = await created.json()
    expect((await createSafetyTerm(request(path, 'POST', body))).status).toBe(
      409,
    )

    const termPath = `${path}/terms/${id}`
    const termParams = { params: Promise.resolve({ id: String(id) }) }
    const edited = await editSafetyTerm(
      request(termPath, 'PATCH', { isActive: false }),
      termParams,
    )
    expect(edited.status).toBe(200)
    expect(await getAiSafetyRuleTermById(db, id)).toMatchObject({
      isActive: false,
    })
    expect(
      (await deleteSafetyTerm(request(termPath, 'DELETE'), termParams)).status,
    ).toBe(200)

    const removed = await removeSafetyTerms(
      request(`${path}/terms/remove`, 'POST', { termIds: [standardTerm.id] }),
    )
    expect(await removed.json()).toEqual({
      deactivatedStandardCount: 1,
      deletedCustomCount: 0,
    })
    expect(await getAiSafetyRuleTermById(db, standardTerm.id)).toMatchObject({
      isActive: false,
    })
    const restored = await restoreSafetyDefaults(
      request(`${path}/${ruleId}/restore-defaults`, 'POST'),
      { params: Promise.resolve({ ruleId }) },
    )
    expect(restored.status).toBe(200)
    expect(await getAiSafetyRuleTermById(db, standardTerm.id)).toMatchObject({
      direction: 'input',
      isActive: true,
    })

    expect(
      record.mock.calls.map(([entry]) => [
        entry.operation,
        entry.response_outcome,
        entry.write_outcome,
      ]),
    ).toEqual([
      ['administration.ai_safety_term.create', 'rejected', 'not_started'],
      ['administration.ai_safety_term.create', 'success', 'committed'],
      ['administration.ai_safety_term.create', 'rejected', 'not_started'],
      ['administration.ai_safety_term.update', 'success', 'committed'],
      ['administration.ai_safety_term.delete', 'success', 'committed'],
      ['administration.ai_safety_term.remove', 'success', 'committed'],
      [
        'administration.ai_safety_rule.restore_defaults',
        'success',
        'committed',
      ],
    ])
    for (const index of [1, 3]) {
      expect(record.mock.calls[index][1]).toEqual(
        expect.arrayContaining(
          ['authorization', 'write', 'audit', 'readback'].map(stage =>
            expect.objectContaining({ stage }),
          ),
        ),
      )
    }
    const shared = JSON.stringify(record.mock.calls)
    expect(shared).not.toContain(termText)
    expect(shared).not.toContain(ruleId)
    expect(shared).not.toContain('resourceId')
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

  it('records one lifecycle observation for each completed action with its own write outcome', async () => {
    const created = await createConnection(
      request(connectionPath, 'POST', connection),
    )
    expect(created.status).toBe(201)
    const { id, revisionToken } = await created.json()
    const path = `${connectionPath}/${id}/actions`
    const params = { params: Promise.resolve({ connectionId: id }) }
    const body = { action: 'set_lifecycle', revisionToken, status: 'suspended' }
    record.mockClear()

    const suspended = await connectionAction(
      request(path, 'POST', body),
      params,
    )
    expect(suspended.status).toBe(200)
    const saved = await suspended.json()
    expect(saved).toMatchObject({ lifecycleStatus: 'suspended' })
    const stale = await connectionAction(
      request(path, 'POST', { ...body, status: 'retired' }),
      params,
    )
    expect(stale.status).toBe(409)
    const audits = await database().query(
      'SELECT [action] FROM [action_audit_events] WHERE [target_id] = @0 ORDER BY [id]',
      [id],
    )
    expect(audits).toEqual([
      { action: 'admin.ai_connection.create' },
      { action: 'admin.ai_connection.suspend' },
    ])
    expect(record.mock.calls.map(([entry]) => entry)).toMatchObject([
      {
        operation: 'administration.ai_connection.set_lifecycle',
        response_outcome: 'success',
        write_outcome: 'committed',
      },
      {
        operation: 'administration.ai_connection.set_lifecycle',
        response_outcome: 'rejected',
        write_outcome: 'not_started',
      },
    ])
    const [[entry, intervals]] = record.mock.calls
    expect(entry.duration_ms).toBeGreaterThanOrEqual(200)
    expect(intervals.map(({ stage }: { stage: string }) => stage)).toEqual([
      'authorization',
      'validation',
      'read',
      'write',
      'readback',
      'audit',
      'response',
    ])
    expect(JSON.stringify(record.mock.calls)).not.toContain(id)
    expect(JSON.stringify(record.mock.calls)).not.toContain(revisionToken)
  })

  it('observes ending and deleting a model revision and discarding an attestation draft', async () => {
    const db = database()
    const store = createSqlServerAiAdminStore(db, async () => {})
    const saved = await store.createConnection(
      createAiConnectionSchema.parse(connection),
    )
    const model = await store.saveModelRevision({
      connection: saved,
      connectionId: saved.id,
      modelRevision: {
        attemptId: randomUUID(),
        description: null,
        externalModelId: 'synthetic/model',
        externalModelVersion: null,
        modelId: null,
        modelToken: null,
        name: 'Synthetic model',
        reasoning: VERIFICATION.reasoning,
      },
      verification: async () => VERIFICATION,
    })
    const [revision] = model.revisions
    const attestation = {
      decisionReference: 'Synthetic private decision',
      incidentResponseReference: randomUUID(),
      isPersonalDataProcessed: false,
      isTrainingAllowed: false,
      maximumInformationClass: 'internal',
      maximumRetentionDays: 0,
      processingRegions: ['SE'],
      providerName: 'Synthetic provider',
      purpose: 'Synthetic purpose',
      responsibleOrganizationUnitReference: randomUUID(),
      reviewDueAt: '2099-01-01T00:00:00.000Z',
      reviewedAt: '2026-01-01T00:00:00.000Z',
      revisionToken: null,
      subprocessors: [],
    }
    const current = await store.saveAttestation({
      attestation,
      connectionId: saved.id,
      currentAttestationRevisionToken: null,
      makeValid: true,
    })
    const draft = await store.saveAttestation({
      attestation,
      connectionId: saved.id,
      currentAttestationRevisionToken: null,
      makeValid: false,
    })
    const params = { params: Promise.resolve({ connectionId: saved.id }) }
    const path = `${connectionPath}/${saved.id}/actions`
    const action = (body: unknown) =>
      connectionAction(request(path, 'POST', body), params)

    const endBody = {
      action: 'end_model_revision',
      modelRevisionId: revision.id,
      revisionToken: revision.revisionToken,
    }
    expect(
      (await action({ ...endBody, revisionToken: randomUUID() })).status,
    ).toBe(409)
    const ended = await action(endBody)
    expect(ended.status).toBe(200)
    const endedModel = await ended.json()
    expect(endedModel).toMatchObject({ status: 'ended' })

    const deleteBody = { ...endBody, action: 'delete_model_revision' }
    expect((await action(deleteBody)).status).toBe(409)
    expect(
      (await action({ ...deleteBody, revisionToken: endedModel.revisionToken }))
        .status,
    ).toBe(204)

    const discardBody = {
      action: 'discard_attestation_draft',
      currentAttestationRevisionToken: current.revisionToken,
      draftAttestationId: draft.id,
      draftAttestationRevisionToken: draft.revisionToken,
    }
    expect(
      (
        await action({
          ...discardBody,
          draftAttestationRevisionToken: randomUUID(),
        })
      ).status,
    ).toBe(409)
    expect((await action(discardBody)).status).toBe(204)
    expect(await store.getConnection(saved.id)).toMatchObject({
      attestation: { id: current.id, status: 'valid' },
      attestationDraft: null,
      models: [],
    })
    expect(
      await db.query(
        'SELECT [action] FROM [action_audit_events] ORDER BY [id]',
      ),
    ).toEqual([
      { action: 'admin.ai_connection_model_revision.retire' },
      { action: 'admin.ai_connection_model_revision.delete' },
      { action: 'admin.ai_connection_attestation.discard' },
    ])
    expect(
      record.mock.calls.map(([entry]) => [
        entry.operation,
        entry.response_outcome,
        entry.write_outcome,
      ]),
    ).toEqual([
      ['administration.ai_model_revision.end', 'rejected', 'not_started'],
      ['administration.ai_model_revision.end', 'success', 'committed'],
      ['administration.ai_model_revision.delete', 'rejected', 'not_started'],
      ['administration.ai_model_revision.delete', 'success', 'committed'],
      [
        'administration.ai_attestation.discard_draft',
        'rejected',
        'not_started',
      ],
      ['administration.ai_attestation.discard_draft', 'success', 'committed'],
    ])
    for (const index of [1, 3, 5]) {
      expect(record.mock.calls[index][1]).toEqual(
        expect.arrayContaining(
          ['authorization', 'validation', 'write', 'audit'].map(stage =>
            expect.objectContaining({ stage }),
          ),
        ),
      )
    }
    expect(record.mock.calls[1][1]).toContainEqual(
      expect.objectContaining({ stage: 'readback' }),
    )
    const shared = JSON.stringify(record.mock.calls)
    for (const privateValue of [
      attestation.decisionReference,
      draft.id,
      revision.id,
    ]) {
      expect(shared).not.toContain(privateValue)
    }
  })

  it.each([
    {
      failure: 'audit',
      writeOutcome: 'rolled_back',
      saved: 0,
      lifecycle: false,
    },
    {
      failure: 'acknowledgement',
      writeOutcome: 'unknown',
      saved: 1,
      lifecycle: false,
    },
    {
      failure: 'audit',
      writeOutcome: 'rolled_back',
      saved: 0,
      lifecycle: true,
    },
    {
      failure: 'acknowledgement',
      writeOutcome: 'unknown',
      saved: 1,
      lifecycle: true,
    },
  ])(
    'reports $writeOutcome after losing $failure with lifecycle action $lifecycle',
    async ({ failure, writeOutcome, saved, lifecycle }) => {
      const db = database()
      const storedConnection = lifecycle
        ? await createSqlServerAiAdminStore(
            db,
            async () => {},
          ).createConnection(createAiConnectionSchema.parse(connection))
        : undefined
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
      const response = storedConnection
        ? await connectionAction(
            request(
              `${connectionPath}/${storedConnection.id}/actions`,
              'POST',
              {
                action: 'set_lifecycle',
                revisionToken: storedConnection.revisionToken,
                status: 'suspended',
              },
            ),
            { params: Promise.resolve({ connectionId: storedConnection.id }) },
          )
        : await createConnection(request(connectionPath, 'POST', connection))
      expect(response.status).toBe(500)
      expect(await response.json()).toMatchObject({
        code: 'write_failure',
        correlationId: expect.any(String),
        timestamp: expect.any(String),
      })
      expect(record.mock.calls.map(([entry]) => entry)).toMatchObject([
        {
          operation: lifecycle
            ? 'administration.ai_connection.set_lifecycle'
            : 'administration.ai_connection.create',
          response_outcome: 'technical_error',
          write_outcome: writeOutcome,
        },
      ])
      const connections = await db.query(
        `SELECT [id] FROM [ai_connections]
         WHERE [administration_name] = @0 AND [lifecycle_status] = @1`,
        [connection.administrationName, lifecycle ? 'suspended' : 'draft'],
      )
      expect(connections).toHaveLength(saved)
      expect(
        await db.query('SELECT [id] FROM [action_audit_events]'),
      ).toHaveLength(saved)
    },
  )
})
