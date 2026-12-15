import {
  type APIRequestContext,
  expect,
  type Page,
  type Route,
} from '@playwright/test'
import { FINANCIAL_STATUS } from '@/lib/__tests__/fixtures/ai-financial-status'
import { VERIFICATION } from '@/lib/__tests__/fixtures/ai-model-verification'
import type { AiConnectionFinancialStatus } from '@/lib/ai/financial-contracts'
import {
  addMcpMaxRequestBytesSteps,
  MCP_REQUEST_PAYLOAD_MAX_BYTES,
  MCP_REQUEST_PAYLOAD_MIN_BYTES,
} from '@/lib/ai/generation-availability'
import type { AdminApplicationSettings } from '@/lib/application-settings'
import {
  ADMIN_20_CONNECTION_NAME,
  ADMIN_20_MODEL_NAME,
  prepareAdmin20Fixture,
} from '@/tests/support/ai-connection-test-fixture'
import {
  getAiSettings,
  putAiSettings,
} from '@/tests/support/ai-settings-test-helpers'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

async function mockAiDialogReferenceData(page: Page) {
  await page.route('**/api/ai/authoring-profiles', async route => {
    await route.fulfill({
      contentType: 'application/json',
      json: {
        enabled: true,
        profiles: {
          generate_with_images: {
            available: true,
            connectionName: 'Godkänd AI-tjänst',
            dataPolicySummary: 'Behandling inom EU; ingen träning',
          },
          generate_without_images: {
            available: true,
            connectionName: 'Godkänd AI-tjänst',
            dataPolicySummary: 'Behandling inom EU; ingen träning',
          },
          repair_invalid_import_json: {
            available: true,
            connectionName: 'Godkänd AI-tjänst',
            dataPolicySummary: 'Behandling inom EU; ingen träning',
          },
        },
      },
    })
  })
}

async function mockUnavailableGeneration(route: Route) {
  await route.fulfill({
    body: `event: error\ndata: ${JSON.stringify({
      message: 'AI-kravgenerering är avstängd i Administrationscenter.',
    })}\n\n`,
    contentType: 'text/event-stream',
    status: 503,
  })
}

async function getApplicationSettings(
  request: APIRequestContext,
): Promise<AdminApplicationSettings> {
  const response = await request.get('/api/admin/application-settings')
  expect(response.ok()).toBe(true)
  return (await response.json()) as AdminApplicationSettings
}

async function patchApplicationSetting(
  request: APIRequestContext,
  body: Record<string, number>,
) {
  const response = await request.patch('/api/admin/application-settings', {
    data: body,
  })
  expect(response.ok()).toBe(true)
}

test.describe('Admin settings', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('ADMIN-34: SQL failures show safe references without repeating mutations', async ({
    page,
  }) => {
    await page.goto('/sv/admin?tab=settings')
    const control = page.locator('#admin-application-setting-csvExportMaxItems')
    await expect(control).toBeEnabled()
    let attempts = 0
    let failReads = false
    await page.route('**/api/admin/application-settings', async route => {
      const isRead = route.request().method() === 'GET'
      if (route.request().method() === 'PATCH') attempts += 1
      else if (!(isRead && failReads)) return route.continue()
      await route.fulfill({
        status: 500,
        json: {
          code: 'sql_failure',
          correlationId: isRead
            ? 'sql-browser-load-reference'
            : 'sql-browser-reference',
          timestamp: '2026-11-16T12:00:00.000Z',
          error: 'The database operation could not be confirmed.',
        },
      })
    })
    const initial = Number(await control.inputValue())
    await test.step('attempt one settings save under the controlled SQL failure', async () => {
      await control.fill(String(initial === 5000 ? 4999 : initial + 1))
      await control.blur()
    })
    const alert = page
      .locator('#settings-panel')
      .getByRole('alert')
      .filter({ hasText: 'sql-browser-reference' })
    await test.step('display recovery guidance without an automatic repeat', async () => {
      await expect(alert).toContainText('Kontrollera sparat tillstånd')
      await expect(alert).toContainText('sql_failure')
      await expect(alert).toContainText('2026-11-16T12:00:00.000Z')
      expect(attempts).toBe(1)
      await expect(control).toBeEnabled()
      await expect(control).toHaveValue(String(initial))
    })
    await test.step('retain the load reference in Imports, Exports and Reports', async () => {
      failReads = true
      await page.reload()
      const alerts = page
        .locator('#settings-panel')
        .getByRole('alert')
        .filter({ hasText: 'sql-browser-load-reference' })
      await expect(alerts).toHaveCount(3)
      for (const alert of await alerts.all()) {
        await expect(alert).toContainText('sql_failure')
        await expect(alert).toContainText('2026-11-16T12:00:00.000Z')
        await expect(
          alert.locator('span:text-matches("sql-browser-load-reference")'),
        ).toContainText('sql-browser-load-reference')
        await expect(
          alert.getByRole('button', { name: 'Försök igen' }),
        ).toBeEnabled()
      }
      expect(attempts).toBe(1)
    })
    await test.step('retain references when column settings fail to load or save', async () => {
      let failColumnReads = true
      let saves = 0
      await page.route('**/api/admin/requirement-columns', async route => {
        if (route.request().method() === 'GET' && !failColumnReads)
          return route.continue()
        if (route.request().method() === 'PUT') saves++
        return route.fulfill({
          status: 500,
          json: {
            code: 'sql_failure',
            correlationId: 'columns-browser-reference',
            timestamp: '2026-11-17T12:00:00.000Z',
          },
        })
      })
      await page.goto('/sv/admin?tab=columns')
      const panel = page.locator('#columns-panel')
      await expect(panel.getByRole('alert')).toContainText(
        'columns-browser-reference',
      )
      failColumnReads = false
      await panel.getByRole('button', { name: 'Försök igen' }).click()
      await panel
        .locator('input[type="checkbox"]:not(:disabled)')
        .first()
        .click()
      await panel.getByRole('button', { name: 'Spara', exact: true }).click()
      await expect(panel.getByRole('alert')).toContainText(
        'columns-browser-reference',
      )
      await expect(panel.getByRole('alert')).toContainText('sql_failure')
      await expect(panel.getByRole('alert')).toContainText(
        '2026-11-17T12:00:00.000Z',
      )
      expect(saves).toBe(1)
    })
  })

  test('ADMIN-30: Security saves the CSP logging switch and explains enforcement', async ({
    page,
    request,
  }) => {
    const original = await getApplicationSettings(request)
    try {
      await page.goto('/sv/admin?tab=settings')
      const section = page.getByRole('region', {
        name: 'Säkerhet',
        exact: true,
      })
      const control = section.getByRole('checkbox', {
        name: 'Logga CSP-överträdelser',
      })
      await expect(control).toBeEnabled()
      await control.setChecked(!original.cspViolationLoggingEnabled)
      await expect(section.getByText('Sparat', { exact: true })).toBeVisible()
      await page.reload()
      await expect(control).toBeChecked({
        checked: !original.cspViolationLoggingEnabled,
      })
      await section.getByRole('button', { name: /Hjälp: Logga CSP/ }).click()
      await expect(
        section.getByText(/webbläsare kan fortfarande skicka rapporter/),
      ).toBeVisible()
      const response = await page.request.get('/api/admin/application-settings')
      expect((await response.json()).cspViolationLoggingEnabled).toBe(
        !original.cspViolationLoggingEnabled,
      )
      await page.route('**/api/admin/application-settings', async route => {
        if (route.request().method() === 'PATCH') await route.abort('failed')
        else await route.continue()
      })
      await control.focus()
      await control.press('Space')
      await expect(section.getByRole('status')).toContainText(
        'Kunde inte spara inställningen.',
      )
      await expect(control).toBeChecked({
        checked: !original.cspViolationLoggingEnabled,
      })
    } finally {
      expect(
        (
          await request.patch('/api/admin/application-settings', {
            data: {
              cspViolationLoggingEnabled: original.cspViolationLoggingEnabled,
            },
          })
        ).ok(),
      ).toBeTruthy()
    }
  })

  test('ADMIN-15: Settings exposes limits and autosaves one application setting', async ({
    page,
    request,
  }) => {
    const original = await getApplicationSettings(request)
    const changedLimit =
      original.csvExportMaxItems < 5000
        ? original.csvExportMaxItems + 1
        : original.csvExportMaxItems - 1

    try {
      await page.goto('/sv/admin?tab=settings')
      await expect(
        page.getByRole('tab', { name: 'Inställningar' }),
      ).toHaveAttribute('aria-selected', 'true')

      const panel = page.locator('#settings-panel')
      await expect(panel.locator(':scope > div[aria-busy]')).toHaveAttribute(
        'aria-busy',
        'false',
      )
      await expect(page.locator('#admin-settings-ai-section')).toBeVisible()
      const importsHeading = panel.getByRole('heading', {
        exact: true,
        name: 'Importer',
      })
      await expect(importsHeading).toBeVisible()
      await expect(
        panel.getByRole('heading', { exact: true, name: 'Exporter' }),
      ).toBeVisible()
      await expect(
        panel.getByRole('heading', { exact: true, name: 'Rapporter' }),
      ).toBeVisible()
      const sectionOrder = await panel
        .locator(
          '#admin-settings-ai-section, [aria-labelledby="admin-settings-security-title"], [aria-labelledby="admin-settings-imports-title"], [aria-labelledby="admin-settings-exports-title"], [aria-labelledby="admin-settings-reports-title"]',
        )
        .evaluateAll(sections =>
          sections.map(
            section => section.getAttribute('aria-labelledby') ?? section.id,
          ),
        )
      expect(sectionOrder).toEqual([
        'admin-settings-ai-title',
        'admin-settings-security-title',
        'admin-settings-imports-title',
        'admin-settings-exports-title',
        'admin-settings-reports-title',
      ])

      const inputs = panel.locator('input[id^="admin-application-setting-"]')
      await expect(inputs).toHaveCount(16)
      await expect(
        panel.locator('#admin-application-setting-exportActorStartsPerMinute'),
      ).toHaveValue(String(original.exportActorStartsPerMinute))
      await expect(
        panel.locator('#admin-application-setting-exportActorConcurrency'),
      ).toHaveValue(String(original.exportActorConcurrency))
      await expect(
        panel.locator('#admin-application-setting-requirementImportMaxRows'),
      ).toHaveValue(String(original.requirementImportMaxRows))
      await expect(
        panel.locator(
          '#admin-application-setting-requirementImportMaxNestedItems',
        ),
      ).toHaveValue(String(original.requirementImportMaxNestedItems))
      await expect(
        panel.locator(
          '#admin-application-setting-requirementImportMaxJsonDepth',
        ),
      ).toHaveValue(String(original.requirementImportMaxJsonDepth))
      await expect(
        panel.locator('#admin-application-setting-csvExportMaxFileBytes'),
      ).toHaveValue(String(original.csvExportMaxFileBytes / (1024 * 1024)))
      await expect(
        panel.locator('#admin-application-setting-pdfWorkerMemoryMib'),
      ).toHaveValue(String(original.pdfWorkerMemoryMib))
      await expect(
        panel.locator('#admin-application-setting-pdfReportMaxFileBytes'),
      ).toHaveValue(String(original.pdfReportMaxFileBytes / (1024 * 1024)))
      const decreaseCsvFileSize = panel.getByRole('button', {
        name: 'Minska Högsta CSV-filstorlek',
      })
      await expect(decreaseCsvFileSize).toHaveAttribute(
        'title',
        'Minska Högsta CSV-filstorlek',
      )
      const increaseCsvFileSize = panel.getByRole('button', {
        name: 'Öka Högsta CSV-filstorlek',
      })
      await expect(increaseCsvFileSize).toHaveAttribute(
        'title',
        'Öka Högsta CSV-filstorlek',
      )
      await panel
        .getByRole('button', {
          name: 'Hjälp: Högsta CSV-filstorlek',
        })
        .click()
      await expect(
        panel.locator('#admin-application-setting-csvExportMaxFileBytes-help'),
      ).toContainText(/Använd minus eller plus för att ändra med 1 MiB/)
      const decreasePdfFileSize = panel.getByRole('button', {
        name: 'Minska Högsta PDF-filstorlek',
      })
      await expect(decreasePdfFileSize).toHaveAttribute(
        'title',
        'Minska Högsta PDF-filstorlek',
      )
      const increasePdfFileSize = panel.getByRole('button', {
        name: 'Öka Högsta PDF-filstorlek',
      })
      await expect(increasePdfFileSize).toHaveAttribute(
        'title',
        'Öka Högsta PDF-filstorlek',
      )
      await panel
        .getByRole('button', {
          name: 'Hjälp: Högsta PDF-filstorlek',
        })
        .click()
      await expect(
        panel.locator('#admin-application-setting-pdfReportMaxFileBytes-help'),
      ).toContainText(/Använd minus eller plus för att ändra med 1 MiB/)
      const decreaseWorkerMemory = panel.getByRole('button', {
        name: 'Minska Worker-minne per PDF-rendering',
      })
      await expect(decreaseWorkerMemory).toHaveAttribute(
        'title',
        'Minska Worker-minne per PDF-rendering',
      )
      const increaseWorkerMemory = panel.getByRole('button', {
        name: 'Öka Worker-minne per PDF-rendering',
      })
      await expect(increaseWorkerMemory).toHaveAttribute(
        'title',
        'Öka Worker-minne per PDF-rendering',
      )
      await panel
        .getByRole('button', {
          name: 'Hjälp: Worker-minne per PDF-rendering',
        })
        .click()
      await expect(
        panel.getByText(/Använd minus eller plus för att ändra med 128 MiB/),
      ).toBeVisible()
      await expect(
        panel.locator('#admin-application-setting-csvExportMaxItems-unit'),
      ).toHaveText('CSV-rader')
      await expect(
        panel.locator('#admin-application-setting-csvExportMaxFileBytes-unit'),
      ).toHaveText('MiB')
      await expect(
        panel.locator(
          '#admin-application-setting-csvExportConcurrencyPerNode-unit',
        ),
      ).toHaveText('exporter')
      await expect(
        panel.locator(
          '#admin-application-setting-csvExportTimeoutSeconds-unit',
        ),
      ).toHaveText('sekunder')
      await expect(
        panel.locator(
          '#admin-application-setting-pdfReportConcurrencyPerNode-unit',
        ),
      ).toHaveText('renderingar')
      await expect(
        panel.getByRole('button', {
          name: 'Hjälp: Högsta antal rader per CSV-export',
        }),
      ).toBeVisible()

      const csvLimit = page.locator(
        '#admin-application-setting-csvExportMaxItems',
      )
      await csvLimit.fill(String(changedLimit))
      await csvLimit.press('Enter')
      await expect(csvLimit).toHaveValue(String(changedLimit))
      await expect
        .poll(
          async () => (await getApplicationSettings(request)).csvExportMaxItems,
        )
        .toBe(changedLimit)
      await expect(panel.getByText('Sparat', { exact: true })).toBeVisible()
    } finally {
      await patchApplicationSetting(request, {
        csvExportMaxItems: original.csvExportMaxItems,
      })
    }
  })

  test('ADMIN-17: Admin Center saves the principal session quota', async ({
    page,
    request,
  }) => {
    const original = await getAiSettings(request)
    try {
      await page.goto('/sv/admin?tab=settings')
      const aiPanel = page.locator('#admin-settings-ai-section')
      await expect(
        aiPanel.getByRole('spinbutton', {
          name: 'Aktiva sessioner per principal',
        }),
      ).toHaveValue(String(original.mcpImportMaxActiveSessionsPerPrincipal))
      await expect(
        aiPanel.getByRole('spinbutton', {
          name: 'Aktiva sessioner per mål',
        }),
      ).toHaveValue(String(original.mcpImportMaxActiveSessionsPerDestination))
      await expect(
        aiPanel.getByRole('spinbutton', {
          name: 'Sessionsskapanden per 10 minuter',
        }),
      ).toHaveValue(String(original.mcpImportMaxCreationsPerWindow))
      await expect(
        aiPanel.getByRole('spinbutton', {
          name: 'Reserverad lagring för valideringssessioner',
        }),
      ).toHaveValue(String(original.mcpImportMaxReservedBytes / 1024 / 1024))
      await test.step('direct-saves a principal session quota', async () => {
        const quotaInput = page.getByRole('spinbutton', {
          name: 'Aktiva sessioner per principal',
        })
        const nextQuota =
          original.mcpImportMaxActiveSessionsPerPrincipal === 100
            ? 99
            : original.mcpImportMaxActiveSessionsPerPrincipal + 1
        await quotaInput.fill(String(nextQuota))
        await quotaInput.blur()
        await expect
          .poll(
            async () =>
              (await getAiSettings(request))
                .mcpImportMaxActiveSessionsPerPrincipal,
          )
          .toBe(nextQuota)
        await page.reload()
        await expect(quotaInput).toHaveValue(String(nextQuota))
      })
    } finally {
      await putAiSettings(request, {
        aiSafetyRuleCacheTtlSeconds: original.aiSafetyRuleCacheTtlSeconds,
        mcpImportMaxActiveSessionsPerPrincipal:
          original.mcpImportMaxActiveSessionsPerPrincipal,
        mcpImportMaxRows: original.mcpImportMaxRows,
        mcpImportValidationTtlMinutes: original.mcpImportValidationTtlMinutes,
        mcpMaxRequestBytes: original.mcpMaxRequestBytes,
        requirementGenerationEnabled: original.requirementGenerationEnabled,
      })
    }
  })

  test('REQ-16B: Admin Center saves the MCP request size limit', async ({
    page,
    request,
  }) => {
    const original = await getAiSettings(request)
    const initialLimit = MCP_REQUEST_PAYLOAD_MIN_BYTES
    const oneStepLimit = addMcpMaxRequestBytesSteps(initialLimit, 1)
    let shouldRestoreSettings = false

    try {
      await putAiSettings(request, {
        aiSafetyRuleCacheTtlSeconds: original.aiSafetyRuleCacheTtlSeconds,
        mcpImportMaxRows: original.mcpImportMaxRows,
        mcpImportValidationTtlMinutes: original.mcpImportValidationTtlMinutes,
        mcpMaxRequestBytes: initialLimit,
        requirementGenerationEnabled: original.requirementGenerationEnabled,
      })
      shouldRestoreSettings = true

      await test.step('shows AI security between AI assistance and MCP controls', async () => {
        await page.goto('/sv/admin?tab=settings')
        const aiPanel = page.locator('#admin-settings-ai-section')
        await expect(aiPanel).toHaveCount(1)
        await expect(
          page.getByRole('tab', { name: 'Inställningar' }),
        ).toHaveAttribute('aria-selected', 'true')
        await expect(
          aiPanel.getByRole('checkbox', { name: /Kravgenerering/ }),
        ).toBeVisible()
        await expect(
          aiPanel.getByRole('heading', {
            exact: true,
            name: 'AI-assistering',
          }),
        ).toHaveCount(1)
        await expect(
          aiPanel.getByRole('heading', { exact: true, name: 'AI-säkerhet' }),
        ).toHaveCount(1)
        await expect(
          aiPanel.getByRole('heading', {
            exact: true,
            name: 'AI-säkerhetsregler',
          }),
        ).toHaveCount(1)
        await expect(
          aiPanel.getByRole('heading', {
            exact: true,
            name: 'MCP-gränssnitt',
          }),
        ).toHaveCount(1)
        await expect(
          aiPanel.getByRole('spinbutton', { name: 'MCP-anropsgräns' }),
        ).toHaveCount(1)
        await expect(
          aiPanel.getByText(
            'Tillåtet intervall: 1 MiB till 10 MiB. Steg: 1 MiB.',
          ),
        ).toHaveCount(1)

        const panelTextOrder = await aiPanel.evaluate(panel => {
          const text = panel.textContent ?? ''
          return {
            aiAssistance: text.indexOf('AI-assistering'),
            aiSecurity: text.indexOf('AI-säkerhet'),
            limit: text.indexOf('MCP-anropsgräns'),
            mcpInterface: text.indexOf('MCP-gränssnitt'),
            requirementGeneration: text.indexOf('Kravgenerering'),
          }
        })
        expect(panelTextOrder.requirementGeneration).toBeGreaterThanOrEqual(0)
        expect(panelTextOrder.requirementGeneration).toBeGreaterThan(
          panelTextOrder.aiAssistance,
        )
        expect(panelTextOrder.aiSecurity).toBeGreaterThan(
          panelTextOrder.requirementGeneration,
        )
        expect(panelTextOrder.mcpInterface).toBeGreaterThan(
          panelTextOrder.aiSecurity,
        )
        expect(panelTextOrder.limit).toBeGreaterThan(
          panelTextOrder.mcpInterface,
        )
      })

      await test.step('keeps term-selection checkbox target circles separate', async () => {
        const aiPanel = page.locator('#admin-settings-ai-section')
        const ruleButton = aiPanel.getByRole('button', {
          name: 'Promptinjektion: instruktionsövertagande',
        })
        await ruleButton.click()
        const termCheckboxes = aiPanel.getByRole('checkbox', {
          name: /^Markera /,
        })
        expect(await termCheckboxes.count()).toBeGreaterThanOrEqual(2)

        const boxes = await termCheckboxes.all()
        for (let index = 1; index < boxes.length; index += 1) {
          const [previousBox, currentBox] = await Promise.all([
            boxes[index - 1].boundingBox(),
            boxes[index].boundingBox(),
          ])
          expect(previousBox).not.toBeNull()
          expect(currentBox).not.toBeNull()
          expect(
            Math.abs((currentBox?.y ?? 0) - (previousBox?.y ?? 0)),
          ).toBeGreaterThanOrEqual(24)
        }
      })

      await test.step('confirms before restoring safety-rule defaults', async () => {
        const aiPanel = page.locator('#admin-settings-ai-section')
        await aiPanel
          .getByRole('button', { name: 'Återställ standard' })
          .click()

        const dialog = page.getByRole('alertdialog', {
          name: 'Återställa standardord?',
        })
        await expect(dialog).toContainText(
          'Standardord aktiveras och återställs till sina standardriktningar.',
        )
        await dialog.getByRole('button', { name: 'Avbryt' }).click()
        await expect(dialog).toHaveCount(0)
      })

      await test.step('keeps MCP guidance behind the field help button', async () => {
        await expect(
          page.getByText('Största tillåtna MCP POST-nyttolast och sparad'),
        ).toHaveCount(0)
        await page
          .getByRole('button', { name: 'Hjälp: MCP-anropsgräns' })
          .click()
        await expect(
          page.getByText('Största tillåtna MCP POST-nyttolast och sparad'),
        ).toHaveCount(1)
      })

      const mcpLimitInput = page.locator('#admin-ai-mcp-max-request-kib')
      const increaseButton = page.getByRole('button', {
        name: 'Höj MCP-anropsgränsen',
      })

      await test.step('commits a typed MCP limit on blur', async () => {
        await expect(mcpLimitInput).toHaveValue('1024')
        await mcpLimitInput.fill('1800')
        await expect(mcpLimitInput).toHaveValue('1800')
        await expect(page.getByRole('button', { name: 'Spara' })).toHaveCount(0)
        await mcpLimitInput.blur()
        await expect(mcpLimitInput).toHaveValue('2048')

        await expect
          .poll(async () => (await getAiSettings(request)).mcpMaxRequestBytes)
          .toBe(oneStepLimit)
      })

      await test.step('increases from 2 MiB reach exactly the 10 MiB cap', async () => {
        for (let index = 0; index < 8; index += 1) {
          await increaseButton.click()
        }
        await expect(mcpLimitInput).toHaveValue('10240')

        await expect
          .poll(async () => (await getAiSettings(request)).mcpMaxRequestBytes)
          .toBe(MCP_REQUEST_PAYLOAD_MAX_BYTES)
        await page.reload()
        await expect(mcpLimitInput).toHaveValue('10240')
      })
    } finally {
      if (shouldRestoreSettings) {
        await putAiSettings(request, {
          aiSafetyRuleCacheTtlSeconds: original.aiSafetyRuleCacheTtlSeconds,
          mcpImportMaxRows: original.mcpImportMaxRows,
          mcpImportValidationTtlMinutes: original.mcpImportValidationTtlMinutes,
          mcpMaxRequestBytes: original.mcpMaxRequestBytes,
          requirementGenerationEnabled: original.requirementGenerationEnabled,
        })
      }
    }
  })

  test('REQ-16: Admin Center disables AI requirement generation across requirements UI and open dialogs', async ({
    context,
    page,
    request,
  }) => {
    // Compile the cold development route before the timed browser navigation.
    await expect(
      await page.request.get('/sv/requirements', { timeout: 45_000 }),
    ).toBeOK()
    const original = await getAiSettings(request)
    let shouldRestoreSettings = false

    try {
      await page.goto('/sv/admin?tab=settings')
      await expect(
        page.getByRole('tab', { name: 'Inställningar' }),
      ).toHaveAttribute('aria-selected', 'true')
      const generationToggle = page.locator(
        '#admin-ai-requirement-generation-enabled',
      )
      await expect(generationToggle).toHaveCount(1)

      if (original.disabledByEnvironment) {
        await expect(
          page.getByText(/Driftkonfigurationen stänger för närvarande av/),
        ).toHaveCount(1)
        await page.goto('/sv/requirements')
        await expect(
          page.getByRole('button', { name: 'AI-assistera' }).first(),
        ).toBeDisabled()
        return
      }

      await putAiSettings(request, {
        aiSafetyRuleCacheTtlSeconds: original.aiSafetyRuleCacheTtlSeconds,
        mcpImportMaxRows: original.mcpImportMaxRows,
        mcpImportValidationTtlMinutes: original.mcpImportValidationTtlMinutes,
        mcpMaxRequestBytes: original.mcpMaxRequestBytes,
        requirementGenerationEnabled: true,
      })
      shouldRestoreSettings = true

      const generatorPage = await context.newPage()
      await mockAiDialogReferenceData(generatorPage)
      await generatorPage.route(
        '**/api/ai/generate-requirement-import',
        mockUnavailableGeneration,
      )
      await generatorPage.goto('/sv/requirements')
      await generatorPage
        .getByRole('button', { name: 'AI-assistera' })
        .first()
        .click()
      const aiDialog = generatorPage.getByRole('dialog', {
        name: 'AI-assisterat författande',
      })
      await expect(aiDialog).toHaveCount(1)
      await aiDialog.getByLabel('Kravområde', { exact: true }).selectOption({
        index: 1,
      })
      await aiDialog
        .getByRole('textbox', { name: 'Behov och sammanhang' })
        .fill('Skapa ett krav om spårbar import och verifierbarhet.')

      await page.goto('/sv/admin?tab=settings')
      const refreshedGenerationToggle = page.locator(
        '#admin-ai-requirement-generation-enabled',
      )
      await expect(refreshedGenerationToggle).toBeEnabled()
      await expect(refreshedGenerationToggle).toBeChecked()
      await refreshedGenerationToggle.uncheck()
      await expect
        .poll(
          async () =>
            (await getAiSettings(request)).requirementGenerationEnabled,
        )
        .toBe(false)

      await page.goto('/sv/requirements')
      const aiButton = page
        .getByRole('button', { name: 'AI-assistera' })
        .first()
      await expect(aiButton).toBeDisabled()
      await expect(aiButton).toHaveAttribute(
        'title',
        'AI-kravgenerering är avstängd i Administrationscenter.',
      )

      await aiDialog
        .getByRole('button', { name: 'Skapa kravkandidater' })
        .click()
      const generationError = aiDialog
        .getByRole('heading', { name: 'Genereringen misslyckades' })
        .locator('..')
      await expect(
        generationError.getByText(
          'AI-kravgenerering är avstängd i Administrationscenter.',
        ),
      ).toBeVisible()
      await generatorPage.close()
    } finally {
      if (shouldRestoreSettings) {
        await putAiSettings(request, {
          aiSafetyRuleCacheTtlSeconds: original.aiSafetyRuleCacheTtlSeconds,
          mcpImportMaxRows: original.mcpImportMaxRows,
          mcpImportValidationTtlMinutes: original.mcpImportValidationTtlMinutes,
          mcpMaxRequestBytes: original.mcpMaxRequestBytes,
          requirementGenerationEnabled: original.requirementGenerationEnabled,
        })
      }
    }
  })

  test('ADMIN-21: A failed AI action stays visible with action and server error', async ({
    page,
  }) => {
    await test.step('set up the failed catalog route', async () => {
      await page.route('**/api/admin/ai-connections/*/actions', async route => {
        const body = route.request().postDataJSON() as { action?: unknown }
        if (body.action === 'fetch_catalog') {
          await route.fulfill({
            contentType: 'application/json',
            json: {
              error: 'The AI connection trust policy blocked the request.',
            },
            status: 500,
          })
          return
        }
        await route.fallback()
      })
    })

    const alert = await test.step('trigger the catalog action', async () => {
      await page.goto('/sv/admin?tab=settings')
      const settings = page.locator('#settings-panel')
      await expect(
        settings.locator(':scope > div[aria-busy]').first(),
      ).toHaveAttribute('aria-busy', 'false')
      const connectionCard = settings
        .locator('article')
        .filter({ hasText: 'OpenRouter demo' })
        .first()
      await connectionCard
        .getByRole('button', { name: /^OpenRouter demo OpenRouter/ })
        .click()
      await connectionCard
        .getByRole('button', { name: 'Läs modellkatalog' })
        .click()
      return settings.getByRole('alert')
    })

    await test.step('validate the action alert', async () => {
      await expect(alert).toContainText(
        'Åtgärden "Läs modellkatalog" misslyckades. Fel: The AI connection trust policy blocked the request.',
      )
      await expect(alert).toBeInViewport()
      await expect(alert.locator('..')).toHaveCSS('position', 'fixed')
      await expect(alert).not.toContainText(
        'Failed to perform AI connection action.',
      )
    })

    await test.step('dismiss the action alert', async () => {
      await alert.getByRole('button', { name: 'Stäng' }).click()
      await expect(alert).toHaveCount(0)
    })
  })

  test('ADMIN-42: reviews and discards shared verification and recovers uncertain saves', async ({
    browser,
  }) => {
    for (const locale of ['sv', 'en'] as const) {
      await withVariantPage(browser, locale, {}, page =>
        verifySharedCandidate(page, locale),
      )
    }

    async function verifySharedCandidate(page: Page, locale: 'sv' | 'en') {
      const copy =
        locale === 'sv'
          ? {
              open: 'Granska Shared model',
              mutationError:
                'Den administrativa AI-åtgärden kunde inte slutföras.',
              name: /^Modellnamn/,
              version: /^Extern modellversion/,
              save: 'Spara modellrevision',
              close: 'Avbryt',
              discard: 'Kassera verifiering',
              everyone: /alla administratörer/,
              expired: /Verifieringen har gått ut/,
              changed:
                /Modellens eller anslutningens konfiguration har ändrats/,
              unavailable: /Verifieringen är inte längre tillgänglig/,
              uncertain:
                'Sparandet kan ha lyckats. Ladda om modellistan och kontrollera om revisionen finns innan du försöker igen.',
            }
          : {
              open: 'Review Shared model',
              mutationError:
                'The AI administration action could not be completed.',
              name: /^Model name/,
              version: /^External model version/,
              save: 'Save model revision',
              close: 'Cancel',
              discard: 'Discard verification',
              everyone: /every administrator/,
              expired: /This verification has expired/,
              changed: /The model or connection configuration has changed/,
              unavailable: /The verification is no longer available/,
              uncertain:
                'Saving may have succeeded. Reload the model list and check whether the revision exists before trying again.',
            }
      const connectionId = '00000000-0000-4000-8000-000000000091'
      const attemptId = '00000000-0000-4000-8000-000000000092'
      const supportReference = '00000000-0000-4000-8000-000000000094'
      const failureTime = '2026-12-11T08:00:00.000Z'
      const attempt = {
        id: attemptId,
        connectionId,
        fingerprint: 'a'.repeat(64),
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        result: {
          candidate: {
            name: 'Shared model',
            description: 'Synthetic shared snapshot',
            externalModelId: 'controlled/shared',
            externalModelVersion: null,
            modelId: null,
            modelToken: null,
            reasoning: VERIFICATION.reasoning,
          },
          verification: VERIFICATION,
        },
      }
      const connection = {
        id: connectionId,
        revisionToken: '00000000-0000-4000-8000-000000000093',
        configurationVersion: 1,
        administrationName: 'Shared verification connection',
        publicName: 'Shared verification',
        description: null,
        adapterKey: 'controlled_test',
        adapterVersion: '1',
        adapterAvailability: { available: true },
        authenticationType: 'none',
        activeSecret: { available: false, reason: 'secret_missing' },
        agentRuntimeKey: null,
        agentRuntimeVersion: null,
        attestation: null,
        attestationDraft: null,
        connectionEvidenceId: null,
        dataPolicySummary: 'Synthetic data',
        endpointUrl: 'https://controlled.invalid',
        egressPolicyKey: 'controlled',
        tlsPolicyKey: 'controlled',
        maximumConcurrency: 1,
        lifecycleStatus: 'draft',
        operationalHealth: 'unknown',
        blockers: [],
        models: [],
      }
      let pending = true
      let saveCount = 0
      await page.route('**/api/admin/ai-run-profiles', route =>
        route.fulfill({ json: [] }),
      )
      await page.route('**/api/admin/ai-connections', route =>
        route.fulfill({ json: [connection] }),
      )
      await page.route(`**/api/admin/ai-connections/${connectionId}`, route =>
        route.fulfill({
          json: {
            ...connection,
            pendingVerifications: pending ? [attempt] : [],
          },
        }),
      )
      await page.route(
        `**/api/admin/ai-connections/${connectionId}/actions`,
        async route => {
          const body = route.request().postDataJSON()
          if (body.action === 'fetch_financial_status') {
            await route.fulfill({
              json: {
                capabilities: { support: 'none', operations: [] },
                managementCredential: { active: null, candidates: [] },
                results: [],
              },
            })
          } else if (body.action === 'discard_model_verification') {
            expect(body.attemptId).toBe(attemptId)
            pending = false
            await route.fulfill({ status: 204 })
          } else if (body.action === 'save_model_revision') {
            expect(body.modelRevision.attemptId).toBe(attemptId)
            saveCount++
            if (saveCount === 1) await route.abort('failed')
            else if (saveCount === 2)
              await route.fulfill({
                status: 500,
                json: {
                  code: 'write_failure',
                  correlationId: supportReference,
                  timestamp: failureTime,
                },
              })
            else if (saveCount >= 6)
              await route.fulfill({
                status: 409,
                json: {
                  code: 'conflict',
                  error:
                    saveCount === 6
                      ? 'A model with this name already exists.'
                      : 'The model verification is incomplete.',
                },
              })
            else
              await route.fulfill({
                status: 409,
                json: {
                  code: 'conflict',
                  details: {
                    blocker:
                      saveCount === 4
                        ? 'attempt_expired'
                        : saveCount === 5
                          ? 'attempt_mismatch'
                          : 'attempt_unavailable',
                  },
                  error: 'Unavailable',
                },
              })
          } else await route.fulfill({ json: [] })
        },
      )
      const dialog = page.getByRole('dialog').filter({
        has: page.getByRole('button', { name: copy.save, exact: true }),
      })
      await test.step('editing the shared candidate', async () => {
        await page.goto(`/${locale}/admin?tab=settings`)
        await page
          .getByRole('button', { name: /Shared verification connection/ })
          .click()
        await page.getByRole('button', { name: copy.open, exact: true }).click()
        await expect(dialog.getByLabel(copy.name)).toHaveValue('Shared model')
        await dialog.getByLabel(copy.name).fill('Local presentation edit')
        await expect(
          dialog.getByRole('button', { name: copy.save }),
        ).toBeEnabled()
        await dialog.getByLabel(copy.version).fill('edited-version')
        await expect(
          dialog.getByRole('button', { name: copy.save }),
        ).toBeDisabled()
        await dialog
          .getByRole('button', { name: copy.close, exact: true })
          .click()
        await page.getByRole('button', { name: copy.open, exact: true }).click()
        await expect(dialog.getByLabel(copy.name)).toHaveValue('Shared model')
        await expect(dialog.getByLabel(copy.version)).toHaveValue('')
      })
      await test.step('uncertain-save recovery', async () => {
        await dialog.getByRole('button', { name: copy.save }).click()
        await expect(dialog.getByRole('alert')).toHaveText(copy.uncertain)
        await dialog.getByRole('button', { name: copy.save }).click()
        await expect(dialog.getByRole('alert')).toContainText(supportReference)
        await expect(dialog.getByRole('alert')).toContainText(failureTime)
        await dialog.getByRole('button', { name: copy.save }).click()
        await expect(dialog.getByRole('alert')).toHaveText(copy.uncertain)
        const refreshed = page.waitForResponse(response =>
          response.url().endsWith(`/api/admin/ai-connections/${connectionId}`),
        )
        await dialog
          .getByRole('button', { name: copy.close, exact: true })
          .click()
        await refreshed
        await expect(
          page.getByRole('button', { name: copy.open, exact: true }),
        ).toBeVisible()
      })
      await test.step('unavailable shared verification', async () => {
        pending = false
        await page.getByRole('button', { name: copy.open, exact: true }).click()
        await expect(page.getByText(copy.unavailable)).toBeVisible()
        await expect(dialog).toHaveCount(0)
        pending = true
        await page.reload()
        await page
          .getByRole('button', { name: /Shared verification connection/ })
          .click()
      })
      for (const [stepName, expectedError] of [
        ['expired verification', copy.expired],
        ['configuration mismatch', copy.changed],
      ] as const) {
        await test.step(stepName, async () => {
          await page
            .getByRole('button', { name: copy.open, exact: true })
            .click()
          await expect(
            dialog.getByRole('button', { name: copy.save }),
          ).toBeEnabled()
          await expect(dialog.getByRole('alert')).toHaveCount(0)
          await dialog.getByRole('button', { name: copy.save }).click()
          await expect(dialog.getByRole('alert')).toHaveText(expectedError)
          await expect(
            dialog.getByRole('button', { name: copy.save }),
          ).toBeDisabled()
          await dialog
            .getByRole('button', { name: copy.close, exact: true })
            .click()
        })
      }
      await test.step('known save rejections', async () => {
        await page.getByRole('button', { name: copy.open, exact: true }).click()
        await expect(
          dialog.getByRole('button', { name: copy.save }),
        ).toBeEnabled()
        await expect(dialog.getByRole('alert')).toHaveCount(0)
        for (const rejection of [
          'duplicate model',
          'incomplete verification',
        ]) {
          await test.step(rejection, async () => {
            await dialog.getByRole('button', { name: copy.save }).click()
            await expect(dialog.getByRole('alert')).toHaveText(
              copy.mutationError,
            )
            await expect(
              dialog.getByRole('button', { name: copy.save }),
            ).toBeEnabled()
          })
        }
        await dialog
          .getByRole('button', { name: copy.close, exact: true })
          .click()
      })
      await test.step('discarding verification for every administrator', async () => {
        await page.getByRole('button', { name: copy.open, exact: true }).click()
        await dialog
          .getByRole('button', { name: copy.discard, exact: true })
          .click()
        const confirmation = page.getByRole('alertdialog', {
          name: copy.discard,
          exact: true,
        })
        await expect(confirmation.getByText(copy.everyone)).toBeVisible()
        await confirmation
          .getByRole('button', { name: copy.close, exact: true })
          .click()
        await expect(
          dialog.getByRole('button', { name: copy.save }),
        ).toBeEnabled()
        await dialog
          .getByRole('button', { name: copy.discard, exact: true })
          .click()
        await confirmation
          .getByRole('button', { name: copy.discard, exact: true })
          .click()
        await expect(
          page.getByRole('button', { name: copy.open, exact: true }),
        ).toHaveCount(0)
      })
    }
  })

  test('ADMIN-20: verifies a model and controls a stable AI profile', async ({
    browser,
  }, testInfo) => {
    test.setTimeout(180_000)
    for (const theme of ['light', 'dark'] as const) {
      await withVariantPage(browser, theme, {}, page =>
        verifyModelProfile(page, theme),
      )
    }

    async function verifyModelProfile(page: Page, theme: 'light' | 'dark') {
      const cleanup = await prepareAdmin20Fixture()
      const administrationName = ADMIN_20_CONNECTION_NAME
      const modelName = ADMIN_20_MODEL_NAME

      try {
        await page.goto('/sv/admin?tab=settings')
        if (theme === 'dark') {
          const themeToggle = page.getByRole('button', { name: /^Växla tema/ })
          for (let clicks = 0; clicks < 3; clicks++) {
            if (
              await page
                .locator('html')
                .evaluate(el => el.classList.contains('dark'))
            )
              break
            await themeToggle.click()
          }
          await expect(page.locator('html')).toHaveClass(/dark/)
        }
        const settings = page.locator('#settings-panel')
        await expect(
          settings.locator(':scope > div[aria-busy]').first(),
        ).toHaveAttribute('aria-busy', 'false')

        const connectionCard =
          await test.step('connection creation', async () => {
            await settings
              .getByRole('button', { name: 'Lägg till AI-anslutning' })
              .click()
            const connectionDialog = page.getByRole('dialog', {
              name: 'Lägg till AI-anslutning',
            })
            await connectionDialog
              .getByLabel(/^Administrationsnamn/)
              .fill(administrationName)
            await connectionDialog
              .getByLabel(/^Publikt namn/)
              .fill(administrationName)
            await connectionDialog
              .getByLabel(/^Adapternyckel/)
              .fill('controlled_test')
            await connectionDialog.getByLabel(/^Adapterversion/).fill('1')
            await connectionDialog
              .getByLabel(/^Anslutningsadress/)
              .fill('https://localhost:4443')
            await connectionDialog
              .getByLabel(/^TLS-policy/)
              .fill('controlled_test')
            await connectionDialog
              .getByLabel(/^Egress-policy/)
              .fill('controlled_test')
            await connectionDialog
              .getByLabel(/^Autentisering/)
              .selectOption('static_secret')
            await connectionDialog
              .getByLabel(/^Sammanfattning av datapolicy/)
              .fill('Intern information, ingen persondata och ingen lagring.')
            await connectionDialog
              .getByRole('button', { name: 'Spara anslutning' })
              .click()
            await expect(connectionDialog).toHaveCount(0)

            const card = settings
              .locator('article')
              .filter({ hasText: administrationName })
              .first()
            await expect(card).toBeVisible()
            await card
              .getByRole('button', { name: new RegExp(administrationName) })
              .click()
            return card
          })

        await test.step('secret activation', async () => {
          await connectionCard
            .getByRole('button', { name: 'Hantera hemlighet' })
            .click()
          const secretDialog = page.getByRole('dialog', {
            name: 'Leverantörshemlighet',
          })
          const secretField = secretDialog.getByLabel(
            /^Ny leverantörshemlighet/,
          )
          await expect(secretField).toHaveAttribute('data-1p-ignore', '')
          await secretField.fill('pw-admin-20-controlled-secret')
          await secretDialog
            .getByRole('button', { name: 'Spara ny hemlighet' })
            .click()
          await expect(
            secretDialog.getByText(
              'Den nya krypterade leverantörshemligheten är klar för verifiering och aktivering.',
            ),
          ).toBeVisible()
          await expect(secretField).toHaveValue('')
          await secretDialog
            .getByRole('button', {
              name: 'Verifiera och aktivera ny hemlighet',
            })
            .click()
          await expect(secretDialog).toHaveCount(0)
        })

        await test.step('attestation', async () => {
          await connectionCard
            .getByRole('button', { name: 'Hantera attest' })
            .click()
          const attestationDialog = page.getByRole('dialog', {
            name: 'Anslutningsattest',
          })
          await attestationDialog
            .getByLabel(/^Organisationsenhetens referens-id/)
            .fill(crypto.randomUUID())
          await attestationDialog
            .getByLabel(/^Leverantörsnamn/)
            .fill('Kontrollerad testadapter')
          await attestationDialog
            .getByLabel(/^Högsta informationsklass/)
            .fill('internal')
          await attestationDialog
            .getByLabel(/^Högsta lagringstid i dagar/)
            .fill('0')
          await attestationDialog.getByLabel(/^Behandlingsregioner/).fill('SE')
          await attestationDialog
            .getByLabel(/^Incidentprocessens referens-id/)
            .fill(crypto.randomUUID())
          await attestationDialog
            .getByLabel(/^Beslutsreferens/)
            .fill('PW-ADMIN-20')
          await attestationDialog
            .getByLabel(/^Granskad vid/)
            .fill('2026-08-22T00:00:00.000Z')
          await attestationDialog
            .getByLabel(/^Nästa granskning/)
            .fill('2099-08-22T00:00:00.000Z')
          await attestationDialog
            .getByLabel(/^Behandlar personuppgifter/)
            .selectOption('false')
          await attestationDialog
            .getByLabel(/^Leverantörsträning tillåten/)
            .selectOption('false')
          await attestationDialog
            .getByLabel(/^Godkänt syfte/)
            .fill('Verifiera stabila körprofiler.')
          await attestationDialog
            .getByRole('button', { name: 'Spara attestutkast' })
            .click()
          await attestationDialog
            .getByRole('button', { name: 'Godkänn sparad attest' })
            .click()
          await expect(attestationDialog).toHaveCount(0)
        })

        const { modelDialog, saveModelRevision } =
          await test.step('model verification and cancellation', async () => {
            await connectionCard
              .getByRole('button', { name: 'Lägg till modell' })
              .click()
            const dialog = page.getByRole('dialog', {
              name: 'Lägg till anslutningsmodell',
            })
            await dialog.getByLabel(/^Modellnamn/).fill(modelName)
            await dialog
              .getByLabel(/^Externt modell-id/)
              .fill('controlled/model')
            await dialog.getByLabel(/^Extern modellversion/).fill('2026-08-22')
            await expect(
              dialog.getByText('Inte testad', { exact: true }),
            ).toHaveCount(11)
            await expect(
              dialog.getByRole('button', { name: 'Spara modellrevision' }),
            ).toBeDisabled()

            const initialPanel = dialog.getByRole('region', {
              name: 'Modellverifiering',
            })
            await expect(initialPanel.getByRole('group')).toHaveCount(3)
            await expect(
              initialPanel.getByText('Okänd kompatibilitet', { exact: true }),
            ).toHaveCount(3)
            await expect(
              initialPanel
                .getByRole('button', { name: 'Verifiera', exact: true })
                .locator('svg'),
            ).toHaveClass(/lucide-play/)

            await expect(initialPanel.locator('div:has(> h4)')).toHaveCount(1)
            const layout = dialog.locator('form')
            await expect(layout).toHaveCSS(
              'grid-template-columns',
              /^\d+(?:\.\d+)?px \d+(?:\.\d+)?px$/,
            )
            const fields = dialog.locator(
              'div:has(> [role="status"]):has(input)',
            )
            const actions = dialog.locator(
              'form > div:has(button[type="submit"])',
            )
            const fieldsBox = await fields.boundingBox()
            const panelBox = await initialPanel.boundingBox()
            const actionsBox = await actions.boundingBox()
            if (!fieldsBox || !panelBox || !actionsBox)
              throw new Error('Model layout is missing')
            expect(panelBox.x).toBeGreaterThan(fieldsBox.x + fieldsBox.width)
            expect(actionsBox.y).toBeLessThan(panelBox.y + panelBox.height)
            await dialog.screenshot({
              path: testInfo.outputPath(
                `model-verification-desktop-${theme}.png`,
              ),
            })
            for (const width of [375, 320]) {
              await page.setViewportSize({ width, height: 900 })
              await expect(layout).toHaveCSS(
                'grid-template-columns',
                /^\d+(?:\.\d+)?px$/,
              )
              await expect
                .poll(() =>
                  dialog.evaluate(el => el.scrollWidth <= el.clientWidth),
                )
                .toBe(true)
              await expect
                .poll(() =>
                  page.evaluate(
                    () => document.documentElement.scrollWidth <= innerWidth,
                  ),
                )
                .toBe(true)
            }
            await dialog.screenshot({
              path: testInfo.outputPath(
                `model-verification-narrow-${theme}.png`,
              ),
            })
            await page.setViewportSize(DESKTOP_VIEWPORT)

            await dialog
              .getByLabel(/^Externt modell-id/)
              .fill('controlled/default-no-analysis')
            await dialog.getByRole('button', { name: 'Verifiera' }).click()
            await expect(
              dialog.getByText('Modellens standard', { exact: true }),
            ).toBeVisible()
            await expect(
              dialog.getByRole('button', { name: 'Spara modellrevision' }),
            ).toBeEnabled()
            await expect(dialog.getByLabel(/^Resonemangsnivå/)).toHaveCount(0)
            await dialog
              .getByLabel(/^Externt modell-id/)
              .fill('controlled/model')
            await expect(dialog.getByLabel(/^Resonemangsnivå/)).toHaveValue(
              'high',
            )

            const verificationRoute = '**/api/admin/ai-connections/*/actions'
            let releaseFirstVerification: () => void = () => undefined
            const firstVerificationRelease = new Promise<void>(resolve => {
              releaseFirstVerification = resolve
            })
            let markFirstVerificationStarted: () => void = () => undefined
            const firstVerificationStarted = new Promise<void>(resolve => {
              markFirstVerificationStarted = resolve
            })
            let holdFirstVerification = true
            const delayedVerification = async (route: Route) => {
              const body = route.request().postDataJSON() as { action?: string }
              if (
                holdFirstVerification &&
                body.action === 'verify_model_candidate'
              ) {
                holdFirstVerification = false
                markFirstVerificationStarted()
                await firstVerificationRelease
              }
              await route.continue().catch(() => undefined)
            }
            await page.route(verificationRoute, delayedVerification)
            try {
              await dialog.getByRole('button', { name: 'Verifiera' }).click()
              await firstVerificationStarted
              await expect(
                dialog.getByRole('button', { name: 'Avbryt verifiering' }),
              ).toBeVisible()
              await expect(
                dialog
                  .getByRole('button', { name: 'Avbryt verifiering' })
                  .locator('svg'),
              ).toHaveClass(/lucide-square/)
              await dialog
                .getByRole('button', { name: 'Avbryt verifiering' })
                .click()
            } finally {
              releaseFirstVerification()
              await page.unroute(verificationRoute, delayedVerification)
            }
            await expect(
              dialog.getByRole('button', {
                name: 'Verifiera igen',
                exact: true,
              }),
            ).toBeEnabled()
            const panel = dialog.getByRole('region', {
              name: 'Modellverifiering',
            })
            await expect(
              panel.getByText('Verifieringen avbröts', { exact: true }),
            ).toHaveCount(1)
            await expect(panel.locator('.animate-spin')).toHaveCount(0)
            await expect(
              panel.getByText('Okänd kompatibilitet', { exact: true }),
            ).toHaveCount(3)
            await test.step('interrupted transport and mixed profile evidence', async () => {
              const failedTransport = async (route: Route) => {
                if (
                  route.request().postDataJSON().action !==
                  'verify_model_candidate'
                )
                  return route.continue()
                await route.abort('failed')
              }
              await page.route(verificationRoute, failedTransport)
              try {
                await panel
                  .getByRole('button', { name: 'Verifiera igen', exact: true })
                  .click()
                await expect(
                  panel.getByText('Verifieringen avbröts av ett fel', {
                    exact: true,
                  }),
                ).toHaveCount(1)
                await expect(panel.locator('.animate-spin')).toHaveCount(0)
                await expect(
                  dialog.getByRole('button', { name: 'Spara modellrevision' }),
                ).toBeDisabled()
              } finally {
                await page.unroute(verificationRoute, failedTransport)
              }
              const incompleteStream = async (route: Route) => {
                if (
                  route.request().postDataJSON().action !==
                  'verify_model_candidate'
                )
                  return route.continue()
                await route.fulfill({
                  body: `${JSON.stringify({
                    type: 'progress',
                    progress: {
                      check: 'connection_authentication',
                      state: 'completed',
                      outcome: 'verified',
                      diagnosticCode: null,
                      failureCategory: null,
                    },
                  })}\n`,
                  contentType: 'application/x-ndjson',
                })
              }
              await page.route(verificationRoute, incompleteStream)
              try {
                await panel
                  .getByRole('button', { name: 'Verifiera igen', exact: true })
                  .click()
                await expect(dialog.getByRole('alert')).toHaveText(
                  'Anslutningen stängdes innan verifieringen slutfördes.',
                )
                await expect(panel.locator('.animate-spin')).toHaveCount(0)
                await expect(
                  dialog.getByRole('button', { name: 'Spara modellrevision' }),
                ).toBeDisabled()
              } finally {
                await page.unroute(verificationRoute, incompleteStream)
              }
              const mixedResult = async (route: Route) => {
                if (
                  route.request().postDataJSON().action !==
                  'verify_model_candidate'
                )
                  return route.continue()
                const response = await route.fetch()
                const messages = (await response.text())
                  .trim()
                  .split('\n')
                  .map(line => JSON.parse(line))
                const completed = messages.find(message => message.result)
                if (!completed)
                  throw new Error('Missing model verification result')
                const result = completed.result
                result.saveable = false
                result.attemptId = null
                result.capabilities.aiAnalysis = {
                  outcome: 'inconclusive',
                  failureCategory: 'rate_limited',
                  diagnosticCode: 'upstream_rate_limited_http_429',
                }
                result.capabilities.imageInput = {
                  outcome: 'not_verified',
                  failureCategory: 'capability_mismatch',
                  diagnosticCode: 'image_input_not_observed',
                }
                result.profileCompatibility.generation_without_images = {
                  outcome: 'inconclusive',
                  supported: false,
                  missingCapabilities: [],
                  failureCategory: 'rate_limited',
                  diagnosticCode: 'upstream_rate_limited_http_429',
                }
                result.profileCompatibility.generation_with_images = {
                  outcome: 'not_verified',
                  supported: false,
                  missingCapabilities: ['imageInput'],
                  failureCategory: null,
                  diagnosticCode: null,
                }
                result.profileCompatibility.invalid_json_repair = {
                  outcome: 'not_checked',
                  supported: false,
                  missingCapabilities: [],
                  failureCategory: null,
                  diagnosticCode: null,
                }
                await route.fulfill({
                  response,
                  body: `${messages.map(message => JSON.stringify(message)).join('\n')}\n`,
                })
              }
              await page.route(verificationRoute, mixedResult)
              try {
                await panel
                  .getByRole('button', { name: 'Verifiera igen', exact: true })
                  .click()
                const profiles = panel.getByRole('group', {
                  name: 'Kompatibilitet med körprofiler',
                })
                await expect(
                  profiles.getByText('Kunde inte avgöras', { exact: true }),
                ).toHaveCount(1)
                await expect(
                  profiles.getByText('Inte kompatibel', { exact: true }),
                ).toHaveCount(1)
                await expect(
                  profiles.getByText('Okänd kompatibilitet', { exact: true }),
                ).toHaveCount(1)
                await expect(profiles).toContainText(
                  'Saknar verifierade förmågor: Bildindata.',
                )
                await expect(profiles).toContainText(
                  'upstream_rate_limited_http_429',
                )
                await expect(panel.locator('dt')).toHaveCount(14)
                await expect(panel.locator('.animate-spin')).toHaveCount(0)
                await expect(
                  panel.getByRole('button', {
                    name: 'Verifiera igen',
                    exact: true,
                  }),
                ).toBeFocused()
                await expect(
                  dialog.getByRole('button', { name: 'Spara modellrevision' }),
                ).toBeDisabled()
              } finally {
                await page.unroute(verificationRoute, mixedResult)
              }
            })
            await panel
              .getByRole('button', { name: 'Verifiera igen', exact: true })
              .click()
            await expect(
              panel.getByText(
                'Verifieringen är klar. Granska resultatet och spara modellrevisionen separat.',
              ),
            ).toHaveCount(1)
            await expect(
              panel.getByText('Verifierad', { exact: true }),
            ).toHaveCount(11)
            await expect(
              panel.getByText('Kompatibel', { exact: true }),
            ).toHaveCount(3)
            await expect(panel.locator('dt')).toHaveCount(14)
            await expect(
              panel.getByRole('button', {
                name: 'Verifiera igen',
                exact: true,
              }),
            ).toBeFocused()
            await test.step('closing preserves the shared snapshot for review', async () => {
              await dialog
                .getByRole('button', { name: 'Avbryt', exact: true })
                .click()
              await expect(dialog).toHaveCount(0)
              const otherAdmin = await browser.newContext({
                baseURL: new URL(page.url()).origin,
                storageState: 'test-results/auth/admin-only.json',
              })
              try {
                const reviewPage = await otherAdmin.newPage()
                for (const locale of ['sv', 'en']) {
                  await reviewPage.goto(`/${locale}/admin?tab=settings`)
                  await reviewPage
                    .getByRole('button', {
                      name: new RegExp(administrationName),
                    })
                    .click()
                  await reviewPage
                    .getByRole('button', {
                      name: `${locale === 'sv' ? 'Granska' : 'Review'} ${modelName}`,
                      exact: true,
                    })
                    .last()
                    .click()
                  const review = reviewPage.getByRole('dialog')
                  await expect(
                    review.getByLabel(
                      locale === 'sv'
                        ? /^Externt modell-id/
                        : /^External model ID/,
                    ),
                  ).toHaveValue('controlled/model')
                  await expect(
                    review.getByText(
                      locale === 'sv'
                        ? /Giltig i ytterligare/
                        : /Valid for another/,
                    ),
                  ).toBeVisible()
                  await expect(
                    review.getByRole('button', {
                      name:
                        locale === 'sv'
                          ? 'Spara modellrevision'
                          : 'Save model revision',
                    }),
                  ).toBeEnabled()
                }
              } finally {
                await otherAdmin.close()
              }
              await connectionCard
                .getByRole('button', {
                  name: `Granska ${modelName}`,
                  exact: true,
                })
                .last()
                .click()
              await expect(dialog.getByLabel(/^Modellnamn/)).toHaveValue(
                modelName,
              )
              await expect(dialog.getByLabel(/^Externt modell-id/)).toHaveValue(
                'controlled/model',
              )
              await expect(
                dialog.getByText(/Giltig i ytterligare/),
              ).toBeVisible()
              await expect(
                dialog.getByRole('button', { name: 'Spara modellrevision' }),
              ).toBeEnabled()
              await dialog
                .getByRole('button', {
                  name: 'Kassera verifiering',
                  exact: true,
                })
                .click()
              const confirmation = page.getByRole('alertdialog', {
                name: 'Kassera verifiering',
                exact: true,
              })
              await expect(
                confirmation.getByText(/alla administratörer/),
              ).toBeVisible()
              await confirmation
                .getByRole('button', { name: 'Avbryt', exact: true })
                .click()
              await expect(
                dialog.getByRole('button', { name: 'Spara modellrevision' }),
              ).toBeEnabled()
            })
            return {
              modelDialog: dialog,
              saveModelRevision: dialog.getByRole('button', {
                name: 'Spara modellrevision',
              }),
            }
          })
        await test.step('revision saving', async () => {
          await modelDialog
            .getByLabel(/^Modellnamn/)
            .fill(`${modelName} presentation`)
          await expect(saveModelRevision).toBeEnabled()
          await modelDialog
            .getByLabel(/^Modellbeskrivning/)
            .fill('Beskrivning för modellverifiering')
          await expect(saveModelRevision).toBeEnabled()
          await modelDialog.getByLabel(/^Modellnamn/).fill(modelName)
          await modelDialog.getByLabel(/^Resonemangsnivå/).selectOption('low')
          await expect(saveModelRevision).toBeDisabled()
          await expect(
            modelDialog.getByText('Inte testad', { exact: true }),
          ).toHaveCount(11)
          await modelDialog
            .getByLabel(/^Resonemangsnivå/)
            .selectOption('medium')
          await modelDialog.getByRole('button', { name: 'Verifiera' }).click()
          await expect(saveModelRevision).toBeEnabled()
          await saveModelRevision.click()
          await expect(modelDialog).toHaveCount(0)
          await expect(
            connectionCard.getByText('Resonemangsnivå: Medel', { exact: true }),
          ).toBeVisible()
        })

        await test.step('connection activation', async () => {
          await connectionCard
            .getByRole('button', { name: 'Aktivera anslutning' })
            .click()
          await expect(
            connectionCard.getByText('Aktiv', { exact: true }),
          ).toBeVisible()
        })

        const profileCard = await test.step('profile editing', async () => {
          const card = settings
            .locator('article')
            .filter({ hasText: 'Kravgenerering utan bilder' })
            .last()
          await card.getByRole('button', { name: 'Redigera körprofil' }).click()
          const profileDialog = page.getByRole('dialog', {
            name: 'Körprofil',
          })
          const modelSelect = profileDialog.getByLabel(/^Modellrevision/)
          const modelOptionLabel = `${administrationName} · ${modelName} · 1 — Rekommenderad`
          await expect(
            modelSelect.getByRole('option', {
              name: modelOptionLabel,
              exact: true,
            }),
          ).toHaveCount(1)
          await modelSelect.selectOption({ label: modelOptionLabel })
          const modelOptionValue = await modelSelect.inputValue()
          await expect(
            modelSelect.locator(`option[value="${modelOptionValue}"]`),
          ).toContainText(`${modelName} · 1 — Rekommenderad`)
          await profileDialog.getByText('Avancerade driftbudgetar').click()
          await expect(
            profileDialog.getByLabel(/^Maximalt antal utdatatoken/),
          ).toBeVisible()
          const totalBudget = profileDialog.getByLabel(/^Total tidsbudget/)
          const originalTotalBudget = await totalBudget.inputValue()
          const saveProfile = profileDialog.getByRole('button', {
            name: 'Spara',
          })
          await totalBudget.fill('')
          await expect(saveProfile).toBeDisabled()
          await totalBudget.fill(originalTotalBudget)
          await expect(saveProfile).toBeEnabled()
          await saveProfile.click()
          await expect(profileDialog).toHaveCount(0)
          await expect(card.getByRole('status')).toHaveText('Aktiv')
          await card.getByRole('button', { name: 'Redigera körprofil' }).click()
          await expect(profileDialog).toContainText(
            'Sparade ändringar börjar gälla direkt för nya körningar. Pågående körningar behåller konfigurationen som togs när de startade.',
          )
          await profileDialog.getByRole('button', { name: 'Stäng' }).click()
          await expect(profileDialog).toHaveCount(0)
          return card
        })

        await test.step('pause and resume', async () => {
          await profileCard
            .getByRole('button', { name: 'Pausa körprofil' })
            .click()
          const pauseDialog = page.getByRole('alertdialog', {
            name: 'Pausa körprofil?',
          })
          await expect(pauseDialog).toContainText(
            'Pausning avbryter köade och pågående körningar för profilen. Avbrutna körningar startas inte om när profilen återupptas.',
          )
          await pauseDialog
            .getByRole('button', { name: 'Pausa körprofil' })
            .click()
          await expect(profileCard.getByRole('status')).toHaveText('Pausad')
          await profileCard.getByRole('button', { name: 'Återuppta' }).click()
          await expect(profileCard.getByRole('status')).toHaveText('Aktiv')
        })

        const modelCard = await test.step('dependency handling', async () => {
          const card = connectionCard
            .locator('section')
            .filter({ hasText: modelName })
            .first()
          const endRevisionButton = card.getByRole('button', {
            name: 'Avsluta revision',
          })
          await expect(endRevisionButton).toBeDisabled()
          await expect(endRevisionButton).toHaveAttribute(
            'title',
            'Modellen används av en körprofil. Ta bort den från profilen eller välj en annan modell först.',
          )
          await expect(
            connectionCard
              .getByRole('heading', { name: 'Påverkan på körprofiler' })
              .locator('..'),
          ).toContainText('Kravgenerering utan bilder')

          await profileCard
            .getByRole('button', { name: 'Redigera körprofil' })
            .click()
          const profileDialog = page.getByRole('dialog', { name: 'Körprofil' })
          await profileDialog
            .getByRole('button', { name: 'Koppla bort modell' })
            .click()
          await profileDialog.getByRole('button', { name: 'Spara' }).click()
          await expect(profileDialog).toHaveCount(0)
          await expect(profileCard.getByRole('status')).toHaveText(
            'Ej konfigurerad',
          )
          await expect(
            profileCard.getByRole('button', { name: 'Pausa körprofil' }),
          ).toHaveCount(0)
          return card
        })

        await test.step('revision ending', async () => {
          await modelCard
            .getByRole('button', { name: 'Avsluta revision' })
            .click()
          const endDialog = page.getByRole('alertdialog', {
            name: 'Avsluta modellrevision?',
          })
          await endDialog
            .getByRole('button', { name: 'Avsluta revision' })
            .click()
          await expect(
            modelCard.getByText('Avslutad', { exact: true }),
          ).toBeVisible()
        })

        await test.step('permanent deletion', async () => {
          await modelCard
            .getByRole('button', { name: 'Radera permanent' })
            .click()
          const deleteDialog = page.getByRole('alertdialog', {
            name: 'Radera modellrevision permanent?',
          })
          await expect(deleteDialog).toContainText(
            'Anslutningsmodellen raderas också eftersom inga revisioner återstår.',
          )
          await deleteDialog
            .getByRole('button', { name: 'Radera permanent' })
            .click()
          await expect(
            connectionCard.getByText(modelName, { exact: true }),
          ).toHaveCount(0)
        })
      } finally {
        await cleanup()
      }
    }
  })
})

test('ADMIN-22: provider financial scopes, management lifecycle and stale refresh remain independent', async ({
  page,
  request,
}) => {
  const response = await request.get('/api/admin/ai-connections')
  expect(response.ok()).toBe(true)
  const connections = (await response.json()) as {
    id: string
    administrationName: string
  }[]
  const connection = connections[0]
  if (!connection)
    throw new Error('Financial status test requires a seeded AI connection')
  expect(connection).toBeTruthy()
  let status: AiConnectionFinancialStatus = {
    capabilities: { support: 'none', operations: [] },
    managementCredential: { active: null, candidates: [] },
    results: [],
  }
  const id = '00000000-0000-4000-8000-000000001099'
  let failVerification = false
  let financialFetches = 0
  await page.route(
    `**/api/admin/ai-connections/${connection.id}/actions`,
    async route => {
      const body = route.request().postDataJSON()
      if (body.action === 'fetch_financial_status') {
        financialFetches += 1
        await route.fulfill({ json: status })
      } else if (body.action === 'write_management_credential') {
        expect(body).toEqual({
          action: 'write_management_credential',
          secret: 'synthetic-management-candidate',
        })
        status = {
          ...status,
          managementCredential: {
            ...status.managementCredential,
            candidates: [{ id, createdAt: '2026-09-07T10:00:00Z' }],
          },
        }
        await route.fulfill({ status: 201, body: '' })
      } else if (body.action === 'verify_management_credential') {
        if (failVerification) {
          await route.fulfill({
            status: 400,
            json: { error: 'Management credential verification failed.' },
          })
        } else {
          status = {
            ...status,
            managementCredential: {
              active: { id, verifiedAt: '2026-09-07T10:01:00Z' },
              candidates: [],
            },
          }
          await route.fulfill({ status: 204, body: '' })
        }
      } else if (body.action === 'remove_management_credential') {
        status = { ...FINANCIAL_STATUS }
        await route.fulfill({ status: 204, body: '' })
      } else await route.continue()
    },
  )
  await page.goto('/sv/admin?tab=settings')
  const article = page.getByRole('article').filter({
    has: page.locator(`[aria-controls="ai-connection-${connection.id}"]`),
  })
  const connectionToggle = article.getByRole('button', {
    name: connection.administrationName,
  })
  const summary = article.getByRole('status', { name: 'Nyckel total/kvar' })
  const panel = page.getByRole('region', {
    name: 'Organisationens och anslutningens krediter och användning',
  })
  const financialToggle = panel.getByRole('button', {
    name: 'Organisationens och anslutningens krediter och användning',
  })
  await test.step('Refresh capabilities and expand financial details', async () => {
    await expect(summary).toContainText('stöds inte')
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'false')
    const initialFetches = financialFetches
    await article
      .getByRole('button', { name: 'Uppdatera ekonomisk status' })
      .click()
    await expect(summary).toHaveAttribute('aria-busy', 'false')
    expect(financialFetches).toBe(initialFetches + 1)
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'false')
    const lifecycleLabel = article.getByText('Administrativ livscykel', {
      exact: true,
    })
    const lifecycleBox = await lifecycleLabel.boundingBox()
    if (!lifecycleBox)
      throw new Error('Expected lifecycle label on connection row')
    await page.mouse.click(
      lifecycleBox.x + lifecycleBox.width / 2,
      lifecycleBox.y + lifecycleBox.height / 2,
    )
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'true')
    const chevronBox = await connectionToggle.locator('svg').boundingBox()
    // The public name on the second line may repeat the administration name.
    const nameBox = await connectionToggle
      .getByText(connection.administrationName, { exact: true })
      .first()
      .boundingBox()
    if (!chevronBox || !nameBox)
      throw new Error('Expected connection name and chevron')
    expect(chevronBox.x + chevronBox.width).toBeLessThanOrEqual(nameBox.x)
    await expect(summary).toBeVisible()
    await connectionToggle
      .locator('..')
      .getByRole('button', { name: 'Uppdatera ekonomisk status' })
      .click()
    await expect(summary).toHaveAttribute('aria-busy', 'false')
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(financialToggle).toHaveAttribute('aria-expanded', 'false')
    await expect(
      panel.getByRole('button', { name: 'Uppdatera ekonomisk status' }),
    ).toHaveCount(0)
    await financialToggle.focus()
    await page.keyboard.press('Enter')
    await expect(financialToggle).toHaveAttribute('aria-expanded', 'true')
    await expect(
      panel.getByText('Adaptern erbjuder inte ekonomisk status.', {
        exact: false,
      }),
    ).toBeVisible()
    await expect(panel.getByLabel(/^Ny management-nyckel/u)).toHaveCount(0)
    status = structuredClone(FINANCIAL_STATUS)
    const keySnapshot = status.results[1].snapshot
    if (keySnapshot)
      keySnapshot.measurements = keySnapshot.measurements.map(item =>
        item.field === 'spending_limit'
          ? { ...item, amount: '50', state: 'available', period: 'lifetime' }
          : item.field === 'remaining_allowance'
            ? {
                ...item,
                amount: '24.5',
                state: 'available',
                period: 'lifetime',
              }
            : item,
      )
    status.results[1].snapshot?.measurements.push({
      field: 'usage',
      amount: '25.555',
      currency: 'USD',
      state: 'available',
      period: 'daily',
    })
    await panel
      .getByRole('button', { name: 'Uppdatera ekonomisk status' })
      .click()
    await expect(panel.getByText('25,50 USD')).toHaveText('25,50 USD')
    await expect(panel.getByText('25,56 USD')).toHaveText('25,56 USD')
    await expect(
      panel.getByText('Nyckeln för denna omfattning saknas'),
    ).toHaveText('Nyckeln för denna omfattning saknas')
    await expect(summary).toContainText('50,00 USD / 24,50 USD')
    await expect(
      article.getByRole('status', { name: 'Org. total/kvar' }),
    ).toContainText('nyckel saknas')
    const orgHeading = article.getByRole('button', {
      name: 'Org. total/kvar',
      exact: true,
    })
    const keyHeading = article.getByRole('button', {
      name: 'Nyckel total/kvar',
      exact: true,
    })
    await orgHeading.hover()
    await expect(orgHeading).toHaveAttribute('title', /^Köpta krediter/u)
    expect(await orgHeading.getAttribute('title')).not.toContain(
      'Nyckel total/kvar',
    )
    await keyHeading.hover()
    await expect(keyHeading).toHaveAttribute(
      'title',
      /^Környckelns konfigurerade utgiftsgräns/u,
    )
    expect(await keyHeading.getAttribute('title')).not.toContain(
      'Org. total/kvar',
    )
    await orgHeading.click()
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'false')
    await keyHeading.click()
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'true')
    const beforeToggling = financialFetches
    await financialToggle.click()
    await expect(financialToggle).toHaveAttribute('aria-expanded', 'false')
    await connectionToggle.click()
    await expect(summary).toBeVisible()
    await expect(connectionToggle).toHaveAttribute('aria-expanded', 'false')
    await connectionToggle.click()
    await financialToggle.click()
    expect(financialFetches).toBe(beforeToggling)
    await page.reload()
    await expect(summary).toContainText('50,00 USD / 24,50 USD')
    expect(financialFetches).toBeGreaterThan(beforeToggling)
    await connectionToggle.click()
    await expect(financialToggle).toHaveAttribute('aria-expanded', 'false')
    await financialToggle.click()
  })
  await test.step('Keep the active credential after rejection and rotate a verified candidate', async () => {
    status.managementCredential.active = {
      id: '00000000-0000-4000-8000-000000001098',
      verifiedAt: '2026-09-06T09:00:00Z',
    }
    await panel
      .getByRole('button', { name: 'Uppdatera ekonomisk status' })
      .click()
    const activeCredential = panel.getByText(
      'Aktiv management-nyckel verifierad:',
      { exact: false },
    )
    await expect(activeCredential).toContainText(
      'Aktiv management-nyckel verifierad:',
    )
    const activeBeforeRejection = await activeCredential.textContent()
    const input = panel.getByLabel(/^Ny management-nyckel/u)
    await expect(input).toHaveAttribute('data-1p-ignore', '')
    await input.fill('synthetic-management-candidate')
    await panel.getByRole('button', { name: 'Registrera kandidat' }).click()
    await expect(input).toHaveValue('')
    failVerification = true
    await panel.getByRole('button', { name: 'Verifiera och aktivera' }).click()
    await expect(panel.getByRole('alert')).toContainText(
      'Begäran kunde inte slutföras',
    )
    await expect(panel.getByText('25,50 USD')).toHaveText('25,50 USD')
    await expect(activeCredential).toHaveText(activeBeforeRejection ?? '')
    await expect(
      panel.getByRole('button', { name: 'Verifiera och aktivera' }),
    ).toBeVisible()
    failVerification = false
    await panel.getByRole('button', { name: 'Verifiera och aktivera' }).click()
    await expect(
      panel.getByText('Aktiv management-nyckel verifierad:', { exact: false }),
    ).toContainText('Aktiv management-nyckel verifierad:')
  })
  await test.step('Retain stale values and their original timestamp after refresh fails', async () => {
    const originalTime = await panel
      .getByText('Senast uppdaterad:', { exact: false })
      .textContent()
    status = {
      ...status,
      results: status.results.map(result =>
        result.operation.scope === 'credential'
          ? {
              ...result,
              state: 'temporary_error',
              lastSuccessfulAt: null,
              snapshot: null,
            }
          : result,
      ),
    }
    await panel
      .getByRole('button', { name: 'Uppdatera ekonomisk status' })
      .click()
    await expect(
      panel.getByText('Inaktuellt — visar senast hämtade rapport'),
    ).toHaveText('Inaktuellt — visar senast hämtade rapport')
    await expect(
      panel.getByText('Senast uppdaterad:', { exact: false }),
    ).toHaveText(originalTime ?? '')
    await expect(panel.getByText('25,50 USD')).toHaveText('25,50 USD')
  })
  await test.step('Remove the management credential without losing runtime information', async () => {
    await panel
      .getByRole('button', { name: 'Ta bort management-nyckel' })
      .click()
    const confirm = page.getByRole('alertdialog', {
      name: 'Ta bort management-nyckel',
    })
    await expect(confirm).toContainText(
      'Nyckeln återkallas inte hos leverantören',
    )
    await confirm
      .getByRole('button', { name: 'Ta bort management-nyckel', exact: true })
      .click()
    await expect(
      panel.getByText('Nyckeln för denna omfattning saknas'),
    ).toHaveText('Nyckeln för denna omfattning saknas')
    await expect(panel.getByText('25,50 USD')).toHaveText('25,50 USD')
  })
})
