import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { expect, type Page, type Route, test } from '@playwright/test'
import type { DataSource } from 'typeorm'
import { createMcpImportValidationPrincipalFingerprint } from '@/lib/mcp/import-validation-fingerprint.mjs'
import type { DataSubjectExportV1 } from '@/lib/privacy/data-subject-export-types'
import { createRequirementResponsibilityPersonTargetFingerprint } from '@/lib/requirements/responsibility-person-verification-fingerprint.mjs'
import { requireTestValue } from '@/tests/helpers/require-test-value'
import { sqlServerEntities } from '../../../lib/typeorm/entities'
import {
  createSqlServerDataSource,
  getSqlServerDatabaseUrl,
  type SqlServerRuntimeEnv,
} from '../../../lib/typeorm/sqlserver-config'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

// cspell:ignore kalle linneab retentionorphan pwtprivacy

const PWT_PRIVACY_TARGET_HSA_ID = 'SE5560000001-pwtprivacy'
const PRIVACY_OFFICER_STORAGE_STATE = 'test-results/auth/privacy-officer.json'
let playwrightSqlServerDataSource: Promise<DataSource> | null = null

function readEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {}

  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'))
      .map(line => {
        const normalized = line.startsWith('export ')
          ? line.slice('export '.length).trim()
          : line
        const separatorIndex = normalized.indexOf('=')
        if (separatorIndex === -1) return null

        const key = normalized.slice(0, separatorIndex).trim()
        let value = normalized.slice(separatorIndex + 1).trim()
        if (
          (value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'"))
        ) {
          value = value.slice(1, -1)
        }

        return [key, value] as const
      })
      .filter((entry): entry is readonly [string, string] => entry !== null),
  )
}

function getPlaywrightSqlServerEnv(): SqlServerRuntimeEnv {
  return {
    ...readEnvFile('.env.prodlike'),
    ...readEnvFile('.env.sqlserver'),
    ...process.env,
  } as SqlServerRuntimeEnv
}

async function getPlaywrightSqlServerDataSource(): Promise<DataSource> {
  if (playwrightSqlServerDataSource) return playwrightSqlServerDataSource

  const env = getPlaywrightSqlServerEnv()
  const url = getSqlServerDatabaseUrl(env)
  const dataSource = createSqlServerDataSource({
    entities: sqlServerEntities,
    env,
    url,
  })

  playwrightSqlServerDataSource = dataSource
    .initialize()
    .then(() => dataSource)
    .catch(error => {
      playwrightSqlServerDataSource = null
      throw error
    })

  return playwrightSqlServerDataSource
}

async function resetPwtPrivacyTarget() {
  const db = await getPlaywrightSqlServerDataSource()
  await db.transaction(async manager => {
    await manager.query(
      `UPDATE improvement_suggestions
        SET created_by = @1,
            created_by_hsa_id = @2,
            updated_at = @3
        WHERE id = @0`,
      [920001, 'PWT Privacy Target', PWT_PRIVACY_TARGET_HSA_ID, new Date()],
    )
    await manager.query(
      `DELETE FROM action_audit_events
        WHERE action = @0
          AND target_kind = @1
          AND actor_hsa_id = @2`,
      ['privacy.erasure.execute', 'PrivacyErasure', 'SE5560000001-privacy1'],
    )
  })
}

test.afterAll(async () => {
  if (!playwrightSqlServerDataSource) return

  try {
    const dataSource = await playwrightSqlServerDataSource
    if (dataSource.isInitialized) {
      await dataSource.destroy()
    }
  } finally {
    playwrightSqlServerDataSource = null
  }
})

function exportPayload(hsaId: string) {
  return {
    generatedAt: '2026-05-12T12:00:00.000Z',
    generatedBy: {
      displayName: 'Ada Admin',
      hsaId: 'SE5560000001-admin1',
      roles: ['Admin', 'PrivacyOfficer'],
      source: 'oidc',
      sub: 'admin-sub',
    },
    limitations: [],
    schemaVersion: 'privacy-data-subject-export.v1',
    sources: [],
    subject: {
      hsaId,
      targetFingerprint: '0123456789abcdef0123456789abcdef',
    },
    summary: {
      itemCount: 2,
      limitationCount: 0,
      sourceCount: 1,
    },
  }
}

function privacyPreview(
  targetHsaId: string,
  groups: Array<Record<string, unknown>>,
  previewToken = 'privacy-preview-token',
) {
  return {
    groups,
    previewToken,
    targetFingerprint: `${targetHsaId}-fingerprint`
      .slice(0, 32)
      .padEnd(32, '0'),
    totalCount: groups.reduce(
      (sum, group) => sum + (typeof group.count === 'number' ? group.count : 0),
      0,
    ),
  }
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({
    contentType: 'application/json',
    json: body,
    status,
  })
}

async function waitForPrivacyPanelHydration(page: Page) {
  const targetInput = page.getByRole('textbox', {
    name: 'HSA-id att söka efter',
  })
  const previewButton = page.getByRole('button', { name: 'Förhandsgranska' })

  await expect(async () => {
    await targetInput.fill('SE5560000001-hydration')
    await expect(previewButton).toBeEnabled({ timeout: 1_000 })
  }).toPass({ timeout: 15_000 })

  await targetInput.fill('')
  await expect(previewButton).toBeDisabled()
}

async function refreshPrivacyPreview(page: Page) {
  const preview = page.waitForResponse(
    response =>
      new URL(response.url()).pathname === '/api/privacy/erasure-preview' &&
      response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Förhandsgranska' }).click()
  expect((await preview).ok()).toBe(true)
}

function privacyFixtureFingerprintSecret(): string {
  // Next's loader expands references and changes process.env. Isolate it from
  // the test worker so the SQL fixture retains its own environment.
  const resolved = spawnSync(
    process.execPath,
    [
      '-e',
      `const { createRequire } = require('node:module')
       const requireFromNext = createRequire(require.resolve('next/package.json'))
       const { loadEnvConfig } = requireFromNext('@next/env')
       const { combinedEnv } = loadEnvConfig(process.cwd(), true)
       process.stdout.write(combinedEnv.AUTH_SESSION_COOKIE_PASSWORD ?? '')`,
    ],
    {
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'development' },
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  )
  if (resolved.status !== 0 || !resolved.stdout) {
    throw new Error('Could not resolve the development session cookie password')
  }
  return resolved.stdout
}

async function downloadSubjectExport(page: Page): Promise<DataSubjectExportV1> {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Exportera JSON' }).click(),
  ])
  const file = readFileSync(requireTestValue(await download.path()))
  return JSON.parse(new TextDecoder().decode(file))
}

function exportedSource(downloaded: DataSubjectExportV1, key: string) {
  const sources = downloaded.sources.filter(source => source.key === key)
  expect(sources, `export includes exactly one source for ${key}`).toHaveLength(
    1,
  )
  return sources[0]
}

test.describe('Privacy officer previews and executes erasure', () => {
  test.use({ storageState: PRIVACY_OFFICER_STORAGE_STATE })

  test('PRIV-02: privacy officer previews the seeded person by HSA-id', async ({
    page,
  }) => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill('SE5560000001-linneab')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(
      page.getByRole('cell', { name: 'Linnéa Bergström', exact: true }).first(),
    ).toBeVisible()
  })

  test('PRIV-10: exports only safe MCP metadata and erases both transient records', async ({
    page,
  }) => {
    const targetHsaId = `SE5560000001-mcp${randomUUID().slice(0, 8)}`
    const fingerprint = createMcpImportValidationPrincipalFingerprint(
      targetHsaId,
      privacyFixtureFingerprintSecret(),
    )
    const tokenHash = randomBytes(32).toString('hex')
    const syntheticContent = 'Private synthetic import data for this test'
    const db = await getPlaywrightSqlServerDataSource()
    const titles = [
      'Valideringssessioner för MCP-import',
      'Anropsgränser för MCP-valideringssessioner',
    ]

    try {
      await test.step('prepare a disposable validation session and rate bucket', async () => {
        await db.transaction(async manager => {
          await manager.query(
            `INSERT INTO requirement_import_validation_sessions (
                token_hash, creator_principal_fingerprint, payload_hash,
                destination_kind, destination_id, reference_data_fingerprint,
                reserved_bytes, destination_snapshot_json, submitted_payload_json,
                validation_result_json, expires_at, created_at, updated_at
              )
              VALUES (@0, @1, @2, N'requirements_library', 1, @3, 4096,
                @4, @4, @4, DATEADD(minute, 20, SYSUTCDATETIME()),
                SYSUTCDATETIME(), SYSUTCDATETIME())`,
            [
              tokenHash,
              fingerprint,
              '3'.repeat(64),
              '4'.repeat(64),
              JSON.stringify({ text: syntheticContent }),
            ],
          )
          await manager.query(
            `INSERT INTO requirement_import_validation_rate_buckets (
                principal_fingerprint, window_started_at, successful_creations,
                expires_at, created_at, updated_at
              )
              VALUES (@0, SYSUTCDATETIME(), 1,
                DATEADD(minute, 10, SYSUTCDATETIME()),
                SYSUTCDATETIME(), SYSUTCDATETIME())`,
            [fingerprint],
          )
        })
      })

      await test.step('preview both records and download the JSON export', async () => {
        await page.goto('/sv/admin?tab=privacy')
        await waitForPrivacyPanelHydration(page)
        await page
          .getByRole('textbox', { name: 'HSA-id att söka efter' })
          .fill(targetHsaId)
        await page.getByRole('button', { name: 'Förhandsgranska' }).click()
        for (const title of titles) {
          const row = page.getByRole('row').filter({ hasText: title })
          await expect(row).toBeVisible()
          await expect(row.getByRole('cell').nth(1)).toHaveText('1')
          await expect(row).not.toContainText(syntheticContent)
          await expect(row).not.toContainText(fingerprint)
        }
        const downloaded = await downloadSubjectExport(page)
        expect(downloaded.subject.hsaId).toBe(targetHsaId)
        const expectedFields = {
          'requirement_import_validation_sessions.creator': [
            'created_at',
            'destination_kind',
            'expires_at',
            'reserved_bytes',
          ],
          'requirement_import_validation_rate_buckets.principal': [
            'expires_at',
            'successful_creations',
            'window_started_at',
          ],
        }
        for (const [key, fields] of Object.entries(expectedFields)) {
          const source = exportedSource(downloaded, key)
          expect(source.items.map(item => item.fieldName).sort()).toEqual(
            fields,
          )
        }
        const json = JSON.stringify(downloaded)
        for (const protectedValue of [
          tokenHash,
          fingerprint,
          syntheticContent,
        ]) {
          expect(json).not.toContain(protectedValue)
        }
        expect(downloaded.sources.flatMap(source => source.items)).not.toEqual(
          expect.arrayContaining([
            expect.objectContaining({ relatedObject: expect.anything() }),
          ]),
        )
      })

      await test.step('execute the recommendation and preview the target again', async () => {
        const erase = page.getByRole('button', {
          name: 'Kör radering',
          exact: true,
        })
        await erase.click()
        await page
          .getByRole('alertdialog')
          .getByRole('button', { name: 'Kör radering', exact: true })
          .click()
        await expect(
          page.getByText('Dataskyddsradering slutförd.'),
        ).toBeVisible()
        await refreshPrivacyPreview(page)
        for (const title of titles) {
          await expect(
            page.getByRole('row').filter({ hasText: title }),
          ).toHaveCount(0)
        }
        const [remaining] = (await db.query(
          `SELECT
              (SELECT COUNT(*) FROM requirement_import_validation_sessions WHERE creator_principal_fingerprint = @0) AS sessions,
              (SELECT COUNT(*) FROM requirement_import_validation_rate_buckets WHERE principal_fingerprint = @0) AS buckets`,
          [fingerprint],
        )) as [{ sessions: number; buckets: number }]
        expect(remaining).toEqual({ sessions: 0, buckets: 0 })
      })
    } finally {
      await db.query(
        `DELETE FROM requirement_import_validation_sessions WHERE creator_principal_fingerprint = @0;
         DELETE FROM requirement_import_validation_rate_buckets WHERE principal_fingerprint = @0;`,
        [fingerprint],
      )
    }
  })
})

test('PRIV-03: admin privacy preview can export JSON and PDF for the preview target', async ({
  page,
}) => {
  const exportRequests: unknown[] = []
  const firstExport = Promise.withResolvers<void>()

  await test.step('set up the export route mock', async () => {
    await page.route('**/api/privacy/data-subject-export', async route => {
      const body = route.request().postDataJSON()
      exportRequests.push(body)
      if (exportRequests.length === 1) await firstExport.promise
      const hsaId =
        typeof body === 'object' &&
        body !== null &&
        'target' in body &&
        typeof body.target === 'object' &&
        body.target !== null &&
        'hsaId' in body.target &&
        typeof body.target.hsaId === 'string'
          ? body.target.hsaId
          : 'SE5560000001-admin1'
      await route.fulfill({
        contentType: 'application/json',
        json: exportPayload(hsaId),
      })
    })
  })

  await test.step('navigate to privacy preview and search the target', async () => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill('SE5560000001-linneab')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()

    await expect(
      page.getByRole('button', { name: 'Exportera JSON' }),
    ).toBeVisible()
  })

  await test.step('export JSON for the preview target', async () => {
    try {
      await page.getByRole('button', { name: 'Exportera JSON' }).press('Enter')
      const progress = page.getByRole('dialog', {
        name: 'Förbereder JSON-export …',
      })
      await expect(
        progress.getByRole('button', { name: 'Avbryt' }),
      ).toBeFocused()
      const pdf = page.getByText('Exportera PDF', { exact: true })
      await expect(pdf).toBeDisabled()
      await expect(pdf).toHaveAttribute('title', 'Exporterar JSON…')
    } finally {
      firstExport.resolve()
    }
    await expect.poll(() => exportRequests.length).toBe(1)
    expect(exportRequests[0]).toMatchObject({
      delivery: 'json',
      target: { hsaId: 'SE5560000001-linneab' },
    })
  })

  await test.step('export PDF for the preview target', async () => {
    const pdf = page.getByRole('button', { name: 'Exportera PDF' })
    await expect(pdf).toBeEnabled()
    await pdf.click()
    await expect.poll(() => exportRequests.length).toBe(2)
    expect(exportRequests[1]).toMatchObject({
      delivery: 'pdf',
      locale: 'sv',
      target: { hsaId: 'SE5560000001-linneab' },
    })
  })
})

test('PRIV-04: duplicate names are previewed by exact HSA-id target only', async ({
  page,
}) => {
  const previewTargets: string[] = []

  await test.step('set up exact-target preview routing', async () => {
    await page.route('**/api/privacy/erasure-preview', async route => {
      const body = route.request().postDataJSON() as {
        target?: { hsaId?: string }
      }
      const hsaId = body.target?.hsaId ?? 'missing-target'
      previewTargets.push(hsaId)
      await fulfillJson(
        route,
        privacyPreview(hsaId, [
          {
            affectedReferences: [`${hsaId} / suggestion`],
            allowedActions: ['anonymize', 'skip'],
            count: 1,
            currentDisplayValue: 'Kalle Svensson',
            fieldKey: 'resolvedBy',
            key: `improvement_suggestions.resolved_by:${hsaId}`,
            objectKey: 'improvementSuggestions',
            recommendedAction: 'anonymize',
            warningKey: 'decisionSwitch',
          },
        ]),
      )
    })
  })

  await test.step('preview the first duplicate display name target', async () => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    const targetInput = page.getByRole('textbox', {
      name: 'HSA-id att söka efter',
    })

    await targetInput.fill('SE5560000001-kalle.one')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(
      page.getByText('SE5560000001-kalle.one / suggestion'),
    ).toHaveCount(1)
  })

  await test.step('preview the second duplicate display name target', async () => {
    const targetInput = page.getByRole('textbox', {
      name: 'HSA-id att söka efter',
    })

    await targetInput.fill('SE5560000001-kalle.two')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(
      page.getByText('SE5560000001-kalle.two / suggestion'),
    ).toHaveCount(1)
    await expect(
      page.getByText('SE5560000001-kalle.one / suggestion'),
    ).toHaveCount(0)
  })

  expect(previewTargets).toEqual([
    'SE5560000001-kalle.one',
    'SE5560000001-kalle.two',
  ])
})

test('PRIV-05: replacement-person action sends switch execution with replacement data', async ({
  page,
}) => {
  const executeRequests: unknown[] = []

  await test.step('set up switch preview and execution routes', async () => {
    await page.route('**/api/privacy/erasure-preview', async route => {
      await fulfillJson(
        route,
        privacyPreview(
          'SE5560000001-kalle.one',
          [
            {
              affectedReferences: ['INT Integration'],
              allowedActions: ['switch', 'skip'],
              count: 1,
              currentDisplayValue: 'SE5560000001-kalle.one',
              fieldKey: 'owner',
              key: 'requirement_areas.owner',
              objectKey: 'requirementAreas',
              recommendedAction: 'switch',
              warningKey: 'liveAssignment',
            },
          ],
          'switch-preview-token',
        ),
      )
    })
    await page.route('**/api/privacy/erasure-requests', async route => {
      executeRequests.push(route.request().postDataJSON())
      await fulfillJson(route, {
        actions: { anonymize: 0, delete: 0, skip: 0, switch: 1 },
        groups: [],
        requestId: 'switch-request',
        targetFingerprint: 'switch-fingerprint',
        totalCount: 1,
      })
    })
  })

  await test.step('preview replacement-person switch data', async () => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill('SE5560000001-kalle.one')
    await page
      .getByRole('textbox', { name: 'Ersättande HSA-id' })
      .fill('SE5560000001-linneab')
    await page
      .getByRole('textbox', { name: 'Ersättande namn' })
      .fill('Linnea B')
    await page
      .getByRole('textbox', { name: 'Ersättande förnamn' })
      .fill('Linnea')
    await page.getByRole('textbox', { name: 'Ersättande efternamn' }).fill('B')
    await page
      .getByRole('textbox', { name: 'Ersättande e-postadress' })
      .fill('linnea@example.test')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()

    await expect(
      page.getByRole('row').filter({ hasText: 'INT Integration' }),
    ).toContainText('Ansvarig')
    await page
      .getByRole('textbox', { name: 'Ersättande e-postadress' })
      .fill('reviewed@example.test')
    await expect(
      page.getByRole('button', { name: 'Kör radering' }),
    ).toBeDisabled()
    await expect(
      page.getByRole('status').filter({
        hasText: 'Uppdatera förhandsgranskningen',
      }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(
      page.getByRole('button', { name: 'Kör radering' }),
    ).toBeEnabled()
  })

  await test.step('execute the switch erasure request', async () => {
    await page.getByRole('button', { name: 'Kör radering' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Kör radering' })
      .click()

    await expect.poll(() => executeRequests.length).toBe(1)
    expect(executeRequests[0]).toMatchObject({
      actions: { 'requirement_areas.owner': 'switch' },
      previewToken: 'switch-preview-token',
      replacement: {
        displayName: 'Linnea B',
        email: 'reviewed@example.test',
        firstName: 'Linnea',
        hsaId: 'SE5560000001-linneab',
        lastName: 'B',
      },
      target: { hsaId: 'SE5560000001-kalle.one' },
    })
    await expect(page.getByText('Dataskyddsradering slutförd.')).toHaveCount(1)
  })
})

test('PRIV-06: anonymize and skip actions execute separately from one preview', async ({
  page,
}) => {
  const executeRequests: unknown[] = []

  await test.step('set up mixed-action privacy routes', async () => {
    await page.route('**/api/privacy/erasure-preview', async route => {
      await fulfillJson(
        route,
        privacyPreview(
          'SE5560000001-kalle.one',
          [
            {
              affectedReferences: ['INT0001 v1'],
              allowedActions: ['anonymize', 'skip'],
              count: 1,
              currentDisplayValue: 'Kalle Svensson',
              fieldKey: 'createdBy',
              key: 'requirement_versions.created_by',
              objectKey: 'requirementVersions',
              recommendedAction: 'anonymize',
              warningKey: 'historySwitch',
            },
            {
              affectedReferences: ['INT0001 v1 / suggestion'],
              allowedActions: ['anonymize', 'skip'],
              count: 1,
              currentDisplayValue: 'Kalle Svensson',
              fieldKey: 'resolvedBy',
              key: 'improvement_suggestions.resolved_by',
              objectKey: 'improvementSuggestions',
              recommendedAction: 'anonymize',
              warningKey: 'decisionSwitch',
            },
          ],
          'mixed-actions-preview-token',
        ),
      )
    })
    await page.route('**/api/privacy/erasure-requests', async route => {
      executeRequests.push(route.request().postDataJSON())
      await fulfillJson(route, {
        actions: { anonymize: 1, delete: 0, skip: 1, switch: 0 },
        groups: [],
        requestId: 'mixed-actions-request',
        targetFingerprint: 'mixed-actions-fingerprint',
        totalCount: 2,
      })
    })
  })

  await test.step('preview and choose separate actions', async () => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill('SE5560000001-kalle.one')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()

    const suggestionRow = page
      .getByText('Förbättringsförslag')
      .locator('xpath=ancestor::tr')
    await suggestionRow.getByRole('combobox').selectOption('skip')
    await expect(
      page.getByRole('button', { name: 'Kör radering' }),
    ).toBeDisabled()
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(suggestionRow.getByRole('combobox')).toHaveValue('skip')
    await expect(
      page.getByRole('button', { name: 'Kör radering' }),
    ).toBeEnabled()
  })

  await test.step('execute anonymize and skip actions', async () => {
    await page.getByRole('button', { name: 'Kör radering' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Kör radering' })
      .click()

    await expect.poll(() => executeRequests.length).toBe(1)
    expect(executeRequests[0]).toMatchObject({
      actions: {
        'improvement_suggestions.resolved_by': 'skip',
        'requirement_versions.created_by': 'anonymize',
      },
      previewToken: 'mixed-actions-preview-token',
    })
  })
})

test('ADMIN-54: privacy SQL failures retain safe references without repeating execution', async ({
  page,
}) => {
  let attempts = 0
  await page.route('**/api/privacy/erasure-preview', route =>
    route.fulfill({
      json: privacyPreview(
        'SE5560000001-kalle.one',
        [
          {
            allowedActions: ['anonymize', 'skip'],
            count: 1,
            currentDisplayValue: 'Kalle Svensson',
            fieldKey: 'createdBy',
            key: 'requirement_versions.created_by',
            objectKey: 'requirementVersions',
            recommendedAction: 'anonymize',
            warningKey: 'historySwitch',
          },
        ],
        'sql-failure-preview',
      ),
    }),
  )
  await page.route('**/api/privacy/erasure-requests', route => {
    attempts++
    return route.fulfill({
      status: 500,
      json: {
        code: 'sql_failure',
        correlationId: 'privacy-execution-reference',
        timestamp: '2026-11-17T12:00:00.000Z',
        error: 'Safe server fallback',
      },
    })
  })
  await page.goto('/sv/admin?tab=privacy')
  await waitForPrivacyPanelHydration(page)
  await page
    .getByRole('textbox', { name: 'HSA-id att söka efter' })
    .fill('SE5560000001-kalle.one')
  await page.getByRole('button', { name: 'Förhandsgranska' }).click()
  await page.getByRole('button', { name: 'Kör radering' }).click()
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Kör radering' })
    .click()
  const panel = page.getByRole('tabpanel', { name: 'Dataskydd', exact: true })
  const alert = panel.getByRole('alert')
  await expect(alert).toContainText('privacy-execution-reference')
  await expect(alert).toContainText('sql_failure')
  await expect(alert).toContainText('2026-11-17T12:00:00.000Z')
  await expect(alert).toContainText('Kontrollera sparat tillstånd')
  await expect(
    panel.getByRole('button', { name: 'Kör radering', exact: true }),
  ).toBeDisabled()
  expect(attempts).toBe(1)
})

test('PRIV-07: stale privacy preview is rejected and keeps the preview editable', async ({
  page,
}) => {
  await test.step('set up stale preview routes', async () => {
    await page.route('**/api/privacy/erasure-preview', async route => {
      await fulfillJson(
        route,
        privacyPreview(
          'SE5560000001-kalle.one',
          [
            {
              affectedReferences: ['INT0001 v1'],
              allowedActions: ['anonymize', 'skip'],
              count: 1,
              currentDisplayValue: 'Kalle Svensson',
              fieldKey: 'createdBy',
              key: 'requirement_versions.created_by',
              objectKey: 'requirementVersions',
              recommendedAction: 'anonymize',
              warningKey: 'historySwitch',
            },
          ],
          'stale-preview-token',
        ),
      )
    })
    await page.route('**/api/privacy/erasure-requests', async route => {
      await fulfillJson(
        route,
        {
          code: 'conflict',
          error: 'Privacy erasure preview is stale',
          details: { reason: 'stale_privacy_preview' },
        },
        409,
      )
    })
  })

  await test.step('create a preview from the stale token', async () => {
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill('SE5560000001-kalle.one')
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(page.getByText('Kravversioner')).toHaveCount(1)
  })

  await test.step('reject stale execution and keep the preview editable', async () => {
    await page.getByRole('button', { name: 'Kör radering' }).click()
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: 'Kör radering' })
      .click()

    await expect(
      page.getByText(
        'De granskade posterna eller valen har ändrats, eller förhandsgranskningen kan inte verifieras. Inget raderades av denna begäran. Uppdatera förhandsgranskningen och granska den innan du kör igen.',
      ),
    ).toHaveCount(1)
    await expect(
      page
        .getByLabel('Dataskydd', { exact: true })
        .getByRole('button', { name: 'Kör radering' }),
    ).toBeDisabled()
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()
    await expect(
      page.getByRole('button', { name: 'Kör radering' }),
    ).toBeEnabled()
  })
})

test('PRIV-08: privacy erasure anonymizes a disposable row and records the action log', async ({
  browser,
  page,
}) => {
  await test.step('reset the disposable privacy target', async () => {
    await resetPwtPrivacyTarget()
  })

  const privacyContext = await browser.newContext({
    storageState: PRIVACY_OFFICER_STORAGE_STATE,
    viewport: DESKTOP_VIEWPORT,
  })
  const privacyPage = await privacyContext.newPage()
  try {
    await test.step('execute erasure as privacy officer', async () => {
      await privacyPage.goto('/sv/admin?tab=privacy')
      await waitForPrivacyPanelHydration(privacyPage)
      await privacyPage
        .getByRole('textbox', { name: 'HSA-id att söka efter' })
        .fill(PWT_PRIVACY_TARGET_HSA_ID)
      await privacyPage.getByRole('button', { name: 'Förhandsgranska' }).click()

      await expect(privacyPage.getByText('Förbättringsförslag')).toHaveCount(1)
      await expect(privacyPage.getByText('PWT-SPEC-EDIT-SOURCE')).toHaveCount(1)

      await privacyPage.getByRole('button', { name: 'Kör radering' }).click()
      await privacyPage
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Kör radering' })
        .click()

      await expect(
        privacyPage.getByText('Dataskyddsradering slutförd.'),
      ).toHaveCount(1)
      await expect(privacyPage.getByText('Utfört')).toHaveCount(1)
    })
  } finally {
    await privacyContext.close()
  }

  await test.step('verify the disposable row was anonymized', async () => {
    const db = await getPlaywrightSqlServerDataSource()
    const rows = (await db.query(
      `SELECT created_by AS createdBy,
            created_by_hsa_id AS createdByHsaId
       FROM improvement_suggestions
       WHERE id = @0`,
      [920001],
    )) as Array<{ createdBy: string | null; createdByHsaId: string | null }>
    expect(rows).toEqual([{ createdBy: 'no-user', createdByHsaId: null }])
  })

  await test.step('verify the action log entry is visible', async () => {
    await page.goto(
      '/sv/admin?tab=actionAuditLog&action=privacy.erasure.execute&target_kind=PrivacyErasure&actor_hsa_id=SE5560000001-privacy1',
    )
    await expect(
      page.getByRole('heading', { name: 'Åtgärdslogg' }),
    ).toHaveCount(1)
    await expect(page.getByText('privacy.erasure.execute')).toHaveCount(1)
    await expect(page.getByText('PrivacyErasure')).toHaveCount(1)
    await expect(page.getByText('SE5560000001-privacy1')).toHaveCount(1)
  })
})

test.describe(() => {
  test.use({ storageState: PRIVACY_OFFICER_STORAGE_STATE })

  test('PRIV-09: export includes the orphaned responsibility person target only', async ({
    page,
  }) => {
    const target = 'SE5560000001-retentionorphan'
    await page.goto('/sv/admin?tab=privacy')
    await waitForPrivacyPanelHydration(page)
    await page
      .getByRole('textbox', { name: 'HSA-id att söka efter' })
      .fill(target)
    await page.getByRole('button', { name: 'Förhandsgranska' }).click()

    await expect(
      page.getByRole('row').filter({ hasText: 'Kravansvarspersoner' }),
    ).toContainText('Identitet')
    const exported = await downloadSubjectExport(page)
    expect(exported.subject.hsaId).toBe(target)
    const source = exportedSource(
      exported,
      'requirement_responsibility_people.identity',
    )
    expect(
      source.items
        .filter(item => item.fieldName === 'hsa_id')
        .map(item => item.value),
    ).toEqual([target])
    expect(JSON.stringify(exported)).not.toContain(
      'SE5560000001-retentionfresh',
    )
  })
})

test.describe('Privacy officer manages HSA verification quotas', () => {
  test.use({ storageState: PRIVACY_OFFICER_STORAGE_STATE })

  test('PRIV-13: exports and erases the HSA verification quota', async ({
    page,
  }) => {
    const targetHsaId = `SE5560000001-hsa${randomUUID().slice(0, 8)}`
    const fingerprint = createRequirementResponsibilityPersonTargetFingerprint(
      targetHsaId,
      privacyFixtureFingerprintSecret(),
    )
    const db = await getPlaywrightSqlServerDataSource()
    const windowStart = new Date(Math.floor(Date.now() / 60_000) * 60_000)
    const windowEnd = new Date(windowStart.getTime() + 60_000)
    const sourceKey = 'hsa_verification_quota_buckets.subject'
    const quotaRow = page
      .getByRole('row')
      .filter({ hasText: 'HSA-verifieringskvoter' })

    try {
      await db.query(
        `INSERT INTO hsa_verification_quota_buckets (
            bucket_kind, target_fingerprint, request_count, window_started_at,
            expires_at, created_at, updated_at
          ) VALUES (N'target', @0, 4, @1, @2, @1, @1)`,
        [fingerprint, windowStart, windowEnd],
      )

      await page.goto('/sv/admin?tab=privacy')
      await waitForPrivacyPanelHydration(page)
      await page
        .getByRole('textbox', { name: 'HSA-id att söka efter' })
        .fill(targetHsaId)
      await page.getByRole('button', { name: 'Förhandsgranska' }).click()
      await expect(quotaRow).toBeVisible()
      await expect(quotaRow.getByRole('cell').nth(1)).toHaveText('1')
      await expect(quotaRow).not.toContainText(fingerprint)

      const downloaded = await downloadSubjectExport(page)
      expect(downloaded.subject.hsaId).toBe(targetHsaId)
      const quota = exportedSource(downloaded, sourceKey)
      const fields = quota.items
        .map(item => [item.fieldName, item.value] as const)
        .sort(([left], [right]) => left.localeCompare(right))
      expect(fields).toEqual([
        ['bucket_kind', 'target'],
        ['expires_at', windowEnd.toISOString()],
        ['request_count', 4],
        ['window_started_at', windowStart.toISOString()],
      ])
      for (const item of quota.items) {
        expect(item.relatedObject).toBeUndefined()
      }
      expect(JSON.stringify(downloaded)).not.toContain(fingerprint)
      await page
        .getByRole('button', { name: 'Kör radering', exact: true })
        .click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Kör radering', exact: true })
        .click()
      await expect(page.getByText('Dataskyddsradering slutförd.')).toBeVisible()

      await refreshPrivacyPreview(page)
      await expect(quotaRow).toHaveCount(0)
      const remaining = await db.query(
        'SELECT id FROM hsa_verification_quota_buckets WHERE target_fingerprint = @0',
        [fingerprint],
      )
      expect(remaining).toEqual([])
    } finally {
      await db.query(
        'DELETE FROM hsa_verification_quota_buckets WHERE target_fingerprint = @0',
        [fingerprint],
      )
    }
  })
})

test('PRIV-01: self-service privacy page exports the signed-in user without target override', async ({
  page,
}) => {
  const exportRequests: unknown[] = []

  await test.step('set up self-service export route', async () => {
    await page.route('**/api/privacy/data-subject-export', async route => {
      const body = route.request().postDataJSON()
      exportRequests.push(body)
      await route.fulfill({
        contentType: 'application/json',
        json: exportPayload('SE5560000001-admin1'),
      })
    })
  })

  await test.step('export the signed-in user from self-service privacy', async () => {
    await page.goto('/sv/privacy')
    await expect(
      page.getByRole('heading', { name: 'Export av personuppgifter' }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Exportera JSON' }).click()
  })

  await test.step('verify no target override was sent', async () => {
    await expect.poll(() => exportRequests.length).toBe(1)
    expect(exportRequests[0]).toEqual({ delivery: 'json', locale: 'sv' })
  })
})

test('PRIV-14: reads login diagnostics cookie guidance in Swedish and English', async ({
  page,
}) => {
  await test.step('Open personal data and read the Swedish disclosure', async () => {
    await page.goto('/sv/requirements')
    await page.getByRole('button', { name: /^Inloggad som / }).hover()
    await page.getByRole('link', { name: 'Mina personuppgifter' }).click()
    const disclosure = page.getByRole('region', {
      name: 'Kaka för inloggningsdiagnostik',
    })
    await expect(disclosure).toContainText(/Kravhantering.*förstapartskakan/)
    await expect(disclosure).toContainText(/fem minuter.*stänger webbläsaren/)
    await expect(disclosure).toContainText(/webbplatsdata.*förblir du inloggad/)
    await expect(disclosure).toContainText(/serverposterna.*tio minuter/)
  })

  await test.step('Find the cookie guidance in Swedish Help', async () => {
    await page.getByRole('button', { name: 'Hjälp', exact: true }).click()
    const help = page.getByRole('dialog', { name: 'Export av personuppgifter' })
    await expect(
      help.getByRole('heading', { name: 'Kaka för inloggningsdiagnostik' }),
    ).toHaveCount(1)
    await expect(help).toContainText('hur du tar bort kakan i webbläsaren')
    await help.getByRole('button', { name: 'Stäng' }).click()
  })

  await test.step('Switch to English and compare the cookie details', async () => {
    await page.getByRole('button', { name: 'Byt språk' }).click()
    await expect(page).toHaveURL(/\/en\/privacy$/)
    const disclosure = page.getByRole('region', {
      name: 'Login diagnostics cookie',
    })
    await expect(disclosure).toContainText(/Kravhantering.*first-party/)
    await expect(disclosure).toContainText(
      /__Host-kravhantering_session_login_access in secure HTTPS builds and kravhantering_session_login_access in HTTP development/,
    )
    await expect(disclosure).toContainText(
      /HttpOnly, SameSite=Lax, and Path=\//,
    )
    await expect(disclosure).toContainText(/five minutes.*close the browser/)
    await expect(disclosure).toContainText(
      /site data settings.*keeps your session signed in/,
    )
    await expect(disclosure).toContainText(
      /temporary login observations.*ten minutes/,
    )
  })

  await test.step('Find the cookie guidance in English Help', async () => {
    await page.getByRole('button', { name: 'Help', exact: true }).click()
    const help = page.getByRole('dialog', { name: 'Personal data export' })
    await expect(
      help.getByRole('heading', { name: 'Login diagnostics cookie' }),
    ).toHaveCount(1)
    await expect(help).toContainText('how to delete it in your browser')
    await help.getByRole('button', { name: 'Close' }).click()
  })
})

test('PRIV-11: bounded self-service export rejects overflow without a partial download', async ({
  page,
}) => {
  const dialog = page.getByRole('alertdialog', {
    name: 'Nedladdningen misslyckades',
  })
  await test.step('set up the bounded export failure', async () => {
    await page.route('**/api/privacy/data-subject-export', async route => {
      await route.fulfill({
        contentType: 'application/json',
        headers: { 'Cache-Control': 'no-store' },
        json: {
          code: 'output_limit_exceeded',
          details: { limit: 1000, limitKind: 'items', output: 'json' },
          error: 'Internal text that must not be shown',
        },
        status: 422,
      })
    })
  })

  await test.step('start the self-service JSON export', async () => {
    await page.goto('/sv/privacy')
    await expect(async () => {
      await page.getByRole('button', { name: 'Exportera JSON' }).click()
      await expect(dialog).toContainText(
        'Personuppgiftsexporten innehåller fler än den tillåtna gränsen på 1000 poster.',
        { timeout: 1_000 },
      )
    }).toPass({ timeout: 15_000 })
  })

  await test.step('verify the safe localized failure dialog', async () => {
    await expect(dialog).toContainText(
      'Personuppgiftsexporten innehåller fler än den tillåtna gränsen på 1000 poster.',
    )
    await expect(dialog).not.toContainText(
      'Internal text that must not be shown',
    )
  })
})

test('PRIV-12: saturated structured-export capacity can be retried', async ({
  page,
}) => {
  let exportRequests = 0
  let capacityBusy = true
  const dialog = page.getByRole('alertdialog', {
    name: 'Nedladdningen misslyckades',
  })
  await test.step('set up a saturated structured-export response', async () => {
    await page.route('**/api/privacy/data-subject-export', async route => {
      exportRequests += 1
      if (capacityBusy) {
        await route.fulfill({
          contentType: 'application/json',
          headers: {
            'Cache-Control': 'no-store',
            'Retry-After': '1',
          },
          json: {
            code: 'capacity_busy',
            details: { output: 'json', retryAfterSeconds: 1 },
            error: 'Internal capacity text that must not be shown',
          },
          status: 429,
        })
        return
      }
      await route.fulfill({
        contentType: 'application/json',
        json: exportPayload('SE5560000001-admin1'),
      })
    })
  })

  await test.step('start the export while capacity is saturated', async () => {
    await page.goto('/sv/privacy')
    await expect(async () => {
      await page.getByRole('button', { name: 'Exportera JSON' }).click()
      await expect(dialog).toContainText(
        'Tjänstens kapacitet för exporter och rapporter är upptagen just nu.',
        { timeout: 1_000 },
      )
    }).toPass({ timeout: 15_000 })
  })

  await test.step('retry safely after the capacity delay', async () => {
    await expect(dialog).toContainText(
      'Tjänstens kapacitet för exporter och rapporter är upptagen just nu.',
    )
    await expect(dialog).not.toContainText(
      'Internal capacity text that must not be shown',
    )
    const retry = dialog.getByRole('button', {
      exact: true,
      name: 'Försök igen',
    })
    await expect(retry).toBeEnabled()
    const requestsBeforeRetry = exportRequests
    capacityBusy = false
    await retry.click()
    await expect.poll(() => exportRequests).toBe(requestsBeforeRetry + 1)
    await expect(dialog).toHaveCount(0)
  })
})
