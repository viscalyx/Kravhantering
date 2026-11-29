import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import {
  recordActionAuditEvent,
  listActionAuditEvents,
  actionAuditEventToCsvRow,
} from '@/lib/audit/action-audit'
import { actionAuditLogFiltersFromSearchParams } from '@/lib/audit/action-audit-query'
import { createTransientCleanupTargets } from '@/lib/transient-cleanup/registry'
import { runTransientStateCleanup } from '@/lib/transient-cleanup/runner'
import { cleanupSchemaFingerprint } from '@/lib/transient-cleanup/schema'
import { useSqlIntegrationDatabase } from './helpers/sql-test-database'

const database = useSqlIntegrationDatabase()

it('runs the release cleanup fixture and preserves the unexpired import receipt slot', async () => {
  const db = database()
  const fixture = await readFile(
    'scripts/containers/fixtures/cleanup-seed.sql',
    'utf8',
  )
  await db.query(fixture)
  const before = await cleanupSchemaFingerprint(db)
  const result = await runTransientStateCleanup(
    createTransientCleanupTargets(db),
    {
      batchSize: 1,
      workLimit: 100,
      backlogTarget: 0,
    },
  )
  const evidence = result.targets.map(
    ({
      kind,
      initialExpiredRowCount,
      initialExpiredStoredBytes,
      deletedRows,
      remainingExpiredRowCount,
    }) => ({
      kind,
      initialExpiredRowCount,
      initialExpiredStoredBytes,
      deletedRows,
      remainingExpiredRowCount,
    }),
  )
  console.log(JSON.stringify({ schemaFingerprint: before, targets: evidence }))
  expect(result.outcome).toBe('success')
  expect(result.targets.filter(t => t.initialExpiredRowCount)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        kind: 'requirement_import_validation_sessions',
        initialExpiredRowCount: 3,
        remainingExpiredRowCount: 0,
      }),
      expect.objectContaining({
        kind: 'ai_model_verification_attempts',
        initialExpiredRowCount: 1,
        remainingExpiredRowCount: 0,
      }),
    ]),
  )
  expect(
    await db.query(
      'SELECT submitted_payload_json, execution_result_json FROM requirement_import_validation_sessions',
    ),
  ).toEqual([
    { submitted_payload_json: '{"active":true}', execution_result_json: null },
  ])
  expect(await cleanupSchemaFingerprint(db)).toBe(before)
})

it('observes the changed number through the action-log writer, list and CSV formatter', async () => {
  const db = database()
  const input = {
    actorKind: 'system',
    decision: 'allowed',
    targetKind: 'Prototype',
    action: 'prototype.native-json',
  } as const
  await recordActionAuditEvent(db, { ...input, details: { value: 1e-11 } })
  await recordActionAuditEvent(db, input)
  const { events } = await listActionAuditEvents(
    db,
    actionAuditLogFiltersFromSearchParams({ action: input.action }),
  )
  const present = events.find(row => row.detailsJson !== null)!
  const absent = events.find(row => row.detailsJson === null)!
  expect(present.detailsJson).toBe('{"value":0.0000000000}')
  expect(actionAuditEventToCsvRow(present)).toContain('0.0000000000')
  expect(actionAuditEventToCsvRow(absent)).toMatch(/;$/)
  await expect(
    recordActionAuditEvent(db, { ...input, details: { value: 1e29 } }),
  ).rejects.toMatchObject({ number: 1007 })
})
