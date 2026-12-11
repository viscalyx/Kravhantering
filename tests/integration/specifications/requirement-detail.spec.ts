import { readFile } from 'node:fs/promises'
import {
  type APIRequestContext,
  type APIResponse,
  expect,
  type Locator,
  type Page,
  type Response,
  type Route,
  type TestInfo,
} from '@playwright/test'
import { extractText } from 'unpdf'
import type { SpecificationAgreementView } from '@/components/SpecificationAgreementBox'
import {
  REQUIREMENTS_IMPORT_SCHEMA_VERSION,
  requirementsImportPayloadSchema,
} from '@/lib/requirements/import-schema'
import { delay, escapeRegExp } from '@/tests/helpers/common'
import { requireTestValue } from '@/tests/helpers/require-test-value'
import { expectApiResponseOk } from '@/tests/support/api-response-assertions'
import {
  newRoleContext,
  ROLE_STORAGE_STATE,
} from '@/tests/support/authorization-test-helpers'
import { deferRoute } from '@/tests/support/deferred-route'
import { countDetailRequests } from '@/tests/support/detail-request-counter'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

const specificationId = 8
const specificationCode = 'ETJANST-UPP-2026'
const csvExportSpecificationId = 920008
const editSpecificationId = 920001
const rfiSpecificationId = 920007
const rfiSpecificationCode = 'PWT-RFI-WORKFLOW-2026'
const rfiAreaId = 920001
const rfiPrimaryQuestionId = 920001
const rfiSecondaryQuestionId = 920002
const diagnosticBodyPreviewLength = 2_000

type Spec15CreatedQuestion = {
  id: number
  questionCode: string
} | null

type Spec15RfiMutationDiagnosticOptions = {
  createdQuestion?: Spec15CreatedQuestion
  label: string
  operation: 'lock' | 'unlock'
  questionText?: string
  request: APIRequestContext
  specificationCode: string
  specificationId: number
  testInfo: TestInfo
}

async function requestWithRetry(
  label: string,
  request: () => Promise<APIResponse>,
): Promise<APIResponse> {
  let lastFailure = 'unknown failure'

  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      return await request()
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error)
      if (attempt === 3) {
        throw new Error(`${label} failed after retries: ${lastFailure}`)
      }
    }

    await delay(750 * (attempt + 1))
  }

  throw new Error(`${label} failed after retries: ${lastFailure}`)
}

function compactText(value: string, maxLength = diagnosticBodyPreviewLength) {
  return value.length <= maxLength
    ? value
    : `${value.slice(0, maxLength)}\n... truncated ${value.length - maxLength} chars`
}

function sanitizedHeaders(headers: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [
      name,
      ['authorization', 'cookie', 'set-cookie'].includes(name.toLowerCase())
        ? '<redacted>'
        : value,
    ]),
  )
}

async function summarizeResponse(response: APIResponse) {
  let body = ''
  try {
    body = await response.text()
  } catch (error) {
    body = `<<failed to read response body: ${error instanceof Error ? error.message : String(error)}>>`
  }

  return {
    body,
    summary: {
      bodyPreview: compactText(body),
      contentType: response.headers()['content-type'] ?? null,
      headers: sanitizedHeaders(response.headers()),
      ok: response.ok(),
      status: response.status(),
      statusText: response.statusText(),
      url: response.url(),
    },
  }
}

async function summarizeGetDiagnostic(
  request: APIRequestContext,
  path: string,
) {
  try {
    const response = await request.get(path, { timeout: 30_000 })
    const { summary } = await summarizeResponse(response)
    return { method: 'GET', path, ...summary }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      method: 'GET',
      path,
    }
  }
}

async function attachSpec15RfiMutationDiagnostics(
  response: APIResponse,
  options: Spec15RfiMutationDiagnosticOptions,
) {
  const failed = await summarizeResponse(response)
  const mutationPaths = {
    byId: `/api/requirements-specifications/${options.specificationId}/rfi-list/${options.operation}`,
  }
  const diagnostics = {
    createdQuestion: options.createdQuestion ?? null,
    environment: {
      baseURL: options.testInfo.project.use.baseURL ?? null,
      ci: process.env.CI ?? null,
      nodeEnv: process.env.NODE_ENV ?? null,
      playwrightBlobOutputDir: process.env.PLAYWRIGHT_BLOB_OUTPUT_DIR ?? null,
      playwrightBlobOutputName: process.env.PLAYWRIGHT_BLOB_OUTPUT_NAME ?? null,
      playwrightBaseUrl: process.env.PLAYWRIGHT_BASE_URL ?? null,
      playwrightSkipWebserver: process.env.PLAYWRIGHT_SKIP_WEBSERVER ?? null,
    },
    failedResponse: failed.summary,
    followUpGets: {
      authMe: await summarizeGetDiagnostic(options.request, '/api/auth/me'),
      rfiListById: await summarizeGetDiagnostic(
        options.request,
        `/api/requirements-specifications/${options.specificationId}/rfi-list`,
      ),
      specificationById: await summarizeGetDiagnostic(
        options.request,
        `/api/requirements-specifications/${options.specificationId}`,
      ),
    },
    label: options.label,
    mutation: {
      expectedSpecification: {
        code: options.specificationCode,
        id: options.specificationId,
      },
      operation: options.operation,
      paths: mutationPaths,
    },
    questionText: options.questionText ?? null,
    routeProbes: {
      mutationByIdGet: await summarizeGetDiagnostic(
        options.request,
        mutationPaths.byId,
      ),
    },
    test: {
      parallelIndex: options.testInfo.parallelIndex,
      projectName: options.testInfo.project.name,
      repeatEachIndex: options.testInfo.repeatEachIndex,
      retry: options.testInfo.retry,
      title: options.testInfo.title,
      titlePath: options.testInfo.titlePath,
      workerIndex: options.testInfo.workerIndex,
    },
    timestamp: new Date().toISOString(),
  }

  await options.testInfo.attach(`${options.label} diagnostics`, {
    body: JSON.stringify(diagnostics, null, 2),
    contentType: 'application/json',
  })
  await options.testInfo.attach(`${options.label} response body`, {
    body: failed.body,
    contentType: failed.summary.contentType ?? 'text/plain',
  })

  return failed.summary
}

async function expectSpec15RfiMutationOk(
  response: APIResponse,
  options: Spec15RfiMutationDiagnosticOptions,
) {
  if (response.ok()) return

  const failedSummary = await attachSpec15RfiMutationDiagnostics(
    response,
    options,
  )
  throw new Error(
    `${options.label} returned ${failedSummary.status} ${failedSummary.statusText}; diagnostics attached`,
  )
}

async function gotoSpecificationDetail(
  page: Page,
  id = specificationId,
): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    // The server-rendered controls are visible before their handlers hydrate.
    const pendingLists = new Set(
      ['items', 'available-requirements'].map(
        list => `/api/requirements-specifications/${id}/${list}`,
      ),
    )
    const recordListResponse = (response: Response) => {
      if (response.request().method() === 'GET') {
        pendingLists.delete(new URL(response.url()).pathname)
      }
    }
    page.on('response', recordListResponse)
    try {
      await page.goto(`/sv/specifications/${id}`, {
        timeout: 45_000,
        waitUntil: 'domcontentloaded',
      })
      // Keep early responses, but do not spend the list-loading wait on navigation.
      await expect
        .poll(() => [...pendingLists], {
          message: 'Both specification lists respond after hydration',
        })
        .toEqual([])
    } finally {
      page.off('response', recordListResponse)
    }

    try {
      await expect(
        page.getByRole('tab', { name: 'RFI-frågelista' }),
      ).toBeVisible({
        timeout: 30_000,
      })
      await expect(
        page.getByText(/^Det gick inte att läsa in tillgängliga krav:/),
      ).toBeHidden({ timeout: 10_000 })
      const expandLibrary = page.getByRole('button', {
        name: 'Öppna Kravbibliotek',
        exact: true,
      })
      if (await expandLibrary.count()) await expandLibrary.click()
      await page.mouse.move(0, 0)
      return
    } catch (error) {
      if (attempt === 2) throw error
      await delay(750 * (attempt + 1))
    }
  }

  throw new Error(`Specification detail ${id} did not load`)
}

function requirementSelectionQuestions(answerIds: number[]) {
  return [
    {
      answers: [
        {
          alreadyAddedRequirementCount: 0,
          description: 'Kravurval för test av sparat svar.',
          healthState: 'healthy',
          id: 9001,
          isActive: true,
          isArchived: false,
          isNoRequirementSelection: false,
          matchingRequirementCount: 2,
          text: 'Ja, använd e-legitimation',
        },
        {
          alreadyAddedRequirementCount: 0,
          description: null,
          healthState: 'healthy',
          id: 9002,
          isActive: true,
          isArchived: false,
          isNoRequirementSelection: true,
          matchingRequirementCount: 0,
          text: 'Nej',
        },
      ],
      areaName: 'Integration',
      id: 901,
      isActive: true,
      isArchived: false,
      isVisible: true,
      questionCode: 'KUF-PLAY-1',
      savedAnswers: answerIds.map(answerId => ({
        answerId,
        isHistorical: false,
      })),
      selectedAnswerIds: answerIds,
      selectionType: 'single',
      text: 'Ska kravunderlaget omfatta e-legitimation?',
      visibilityGroups: [],
      visibilityState: 'visible',
    },
  ]
}

const viewports = [{ ...DESKTOP_VIEWPORT, name: 'desktop' }]

function rfiListResponse(options?: {
  isLocked?: boolean
  primaryRelevance?: 'not_relevant' | 'relevant' | null
  primaryStale?: boolean
}) {
  return {
    list: {
      isLocked: options?.isLocked ?? false,
      items: [
        {
          areaId: rfiAreaId,
          areaName: 'PWT-MANUAL Playwright manual cases',
          expectedAnswerFormat: 'PWT-MANUAL fritextsvar.',
          helpText: 'PWT-MANUAL RFI fixture for Playwright.',
          isIncluded: true,
          isVersionStale: options?.primaryStale ?? false,
          questionCode: 'PWM-RFI001',
          questionId: rfiPrimaryQuestionId,
          questionText: 'PWT-MANUAL vilken information ska leverantören lämna?',
          relevance: options?.primaryRelevance ?? null,
          versionNumber: options?.primaryStale ? 2 : 1,
        },
        {
          areaId: rfiAreaId,
          areaName: 'PWT-MANUAL Playwright manual cases',
          expectedAnswerFormat: 'PWT-MANUAL fritextsvar.',
          helpText: 'PWT-MANUAL RFI fixture for Playwright.',
          isIncluded: true,
          isVersionStale: false,
          questionCode: 'PWM-RFI002',
          questionId: rfiSecondaryQuestionId,
          questionText: 'PWT-MANUAL hur ska området besvaras samlat?',
          relevance: null,
          versionNumber: 1,
        },
      ],
      lockedAt: options?.isLocked ? '2026-04-24T09:00:00.000Z' : null,
      lockedByDisplayName: options?.isLocked ? 'Petra specresp' : null,
      specificationId: rfiSpecificationId,
    },
  }
}

function seededRfiSuggestions() {
  return [
    {
      areaId: rfiAreaId,
      content: 'PWT-MANUAL öppet frågeförslag.',
      id: 920001,
      isReviewRequested: false,
      resolution: null,
      rfiQuestionId: rfiPrimaryQuestionId,
      specificationId: rfiSpecificationId,
    },
    {
      areaId: rfiAreaId,
      content: 'PWT-MANUAL öppet områdesförslag.',
      id: 920002,
      isReviewRequested: false,
      resolution: null,
      rfiQuestionId: null,
      specificationId: rfiSpecificationId,
    },
    {
      areaId: rfiAreaId,
      content: 'PWT-MANUAL hanterat RFI-förslag.',
      id: 920003,
      isReviewRequested: true,
      resolution: 1,
      rfiQuestionId: rfiPrimaryQuestionId,
      specificationId: rfiSpecificationId,
    },
    {
      areaId: rfiAreaId,
      content: 'PWT-MANUAL avfärdat RFI-förslag.',
      id: 920004,
      isReviewRequested: true,
      resolution: 2,
      rfiQuestionId: rfiSecondaryQuestionId,
      specificationId: rfiSpecificationId,
    },
  ]
}

async function mockRfiList(
  page: Page,
  options?: {
    initialList?: ReturnType<typeof rfiListResponse>
    suggestions?: ReturnType<typeof seededRfiSuggestions>
  },
) {
  let list = options?.initialList ?? rfiListResponse()
  let suggestions = options?.suggestions ?? []

  await page.route(
    `**/api/requirements-specifications/${rfiSpecificationId}/rfi-list`,
    async route => {
      await route.fulfill({
        contentType: 'application/json',
        json: list,
      })
    },
  )
  await page.route(
    `**/api/requirements-specifications/${rfiSpecificationId}/rfi-list/lock`,
    async route => {
      list = rfiListResponse({
        isLocked: true,
        primaryRelevance: null,
        primaryStale: true,
      })
      await route.fulfill({
        contentType: 'application/json',
        json: list,
      })
    },
  )
  await page.route(
    `**/api/requirements-specifications/${rfiSpecificationId}/rfi-list/unlock`,
    async route => {
      list = rfiListResponse({ isLocked: false, primaryRelevance: null })
      await route.fulfill({
        contentType: 'application/json',
        json: list,
      })
    },
  )
  await page.route(
    `**/api/requirements-specifications/${rfiSpecificationId}/rfi-list/items/*`,
    async route => {
      const questionId = Number(route.request().url().split('/').at(-1))
      const body = route.request().postDataJSON() as {
        isIncluded?: boolean
        relevance?: 'not_relevant' | 'relevant' | null
      }
      list = {
        list: {
          ...list.list,
          items: list.list.items.map(item =>
            item.questionId === questionId
              ? {
                  ...item,
                  isIncluded: body.isIncluded ?? item.isIncluded,
                  relevance:
                    body.relevance === undefined
                      ? item.relevance
                      : body.relevance,
                }
              : item,
          ),
        },
      }
      await route.fulfill({
        contentType: 'application/json',
        json: list,
      })
    },
  )
  await page.route(
    `**/api/requirements-specifications/${rfiSpecificationId}/rfi-list/areas/*`,
    async route => {
      const areaId = Number(route.request().url().split('/').at(-1))
      const body = route.request().postDataJSON() as { isIncluded?: boolean }
      list = {
        list: {
          ...list.list,
          items: list.list.items.map(item =>
            item.areaId === areaId
              ? { ...item, isIncluded: body.isIncluded ?? item.isIncluded }
              : item,
          ),
        },
      }
      await route.fulfill({
        contentType: 'application/json',
        json: list,
      })
    },
  )
  await page.route('**/api/rfi-question-suggestions?*', async route => {
    await route.fulfill({
      contentType: 'application/json',
      json: { suggestions },
    })
  })

  return {
    addSuggestion(suggestion: ReturnType<typeof seededRfiSuggestions>[number]) {
      suggestions = [suggestion, ...suggestions]
    },
    deleteSuggestion(id: number) {
      suggestions = suggestions.filter(suggestion => suggestion.id !== id)
    },
    requestSuggestionReview(id: number) {
      suggestions = suggestions.map(suggestion =>
        suggestion.id === id
          ? { ...suggestion, isReviewRequested: true }
          : suggestion,
      )
    },
  }
}

async function mockReportDownloads(page: Page) {
  const requests: string[] = []
  await page.route('**/specifications/**/reports/pdf/**', async route => {
    requests.push(route.request().url())
    await route.fulfill({
      body: '%PDF-1.4\n%%EOF',
      contentType: 'application/pdf',
    })
  })
  await page.route(
    '**/api/requirements-specifications/**/exports?**',
    async route => {
      requests.push(route.request().url())
      await route.fulfill({
        body: 'Krav-ID;Kravtext\nPWT;fixture\n',
        contentType: 'text/csv',
      })
    },
  )
  return requests
}

interface StructuredReportModel {
  orientation?: string
  sections?: Array<Record<string, unknown>>
}

function reportTable(model: StructuredReportModel) {
  const table = model.sections?.find(
    section => section.type === 'requirement-table',
  )
  expect(table).toBeDefined()
  return table as {
    columns: Array<{ key: string }>
    rows: Array<{
      cells: Record<string, string>
      priorityLevel?: {
        code: string
        color: string | null
        iconName: string | null
        nameEn: string
        nameSv: string
      } | null
    }>
    type: 'requirement-table'
  }
}

async function getStructuredReport(
  request: APIRequestContext,
  reportSpecificationId: number,
  profile: 'management' | 'procurement' | 'progress',
) {
  const response = await requestWithRetry(
    `structured ${profile} report for specification ${reportSpecificationId}`,
    () =>
      request.get(
        `/api/requirements-specifications/${reportSpecificationId}/report-output?profile=${profile}&locale=sv`,
        { timeout: 30_000 },
      ),
  )
  await expectApiResponseOk(
    response,
    `structured ${profile} report for specification ${reportSpecificationId}`,
  )
  return (await response.json()) as StructuredReportModel
}

async function getCsvExport(
  request: APIRequestContext,
  exportSpecificationId: number,
  profile: 'full' | 'procurement',
) {
  const response = await requestWithRetry(
    `${profile} CSV export for specification ${exportSpecificationId}`,
    () =>
      request.get(
        `/api/requirements-specifications/${exportSpecificationId}/exports?profile=${profile}&locale=sv`,
        { timeout: 30_000 },
      ),
  )
  await expectApiResponseOk(
    response,
    `${profile} CSV export for specification ${exportSpecificationId}`,
  )
  expect(response.headers()['content-type']).toContain('text/csv')
  return response.text()
}

async function openActionMenu(page: Page, menuName: string) {
  const actionId =
    menuName === 'Rapporter' ||
    menuName === 'Exportera' ||
    menuName === 'Fler åtgärder'
      ? 'more-actions'
      : null
  const menuButton = actionId
    ? page
        .locator(`[data-floating-action-menu-trigger="${actionId}"]:visible`)
        .first()
    : page.getByRole('button', { name: menuName })
  const menu = actionId
    ? page.locator(`[data-floating-action-menu="${actionId}"]`)
    : page.getByRole('menu')
  await menuButton.click()
  await expect(menu).toBeVisible({ timeout: 5_000 })
  return menu
}

async function clickMenuItem(page: Page, menuName: string, itemName: string) {
  const menu = await openActionMenu(page, menuName)
  const menuItem = menu.getByRole('menuitem', {
    exact: true,
    name: itemName,
  })
  await menuItem.click()
}

function normalizePdfText(text: string) {
  // The PDF renderer can put a hyphen and line break inside a word.
  return text
    .replaceAll('\u00ad', '')
    .replace(/(?<=\p{L})-\s+(?=\p{Ll})/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
}

async function downloadSpecificationPdf(page: Page, report: string) {
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: test.info().timeout }),
    clickMenuItem(page, 'Rapporter', report),
  ])
  expect(download.suggestedFilename()).toMatch(/\.pdf$/u)
  const pdf = await readFile(requireTestValue(await download.path()))
  return extractText(new Uint8Array(pdf))
}

async function createReportLocalRequirement(
  request: APIRequestContext,
  endpoint: string,
  description: string,
) {
  const response = await request.post(endpoint, {
    data: { description, verifiable: false },
  })
  await expectApiResponseOk(response, `prepare ${description}`)
  const { localRequirement } = (await response.json()) as {
    localRequirement: { id: number; uniqueId: string }
  }
  return localRequirement
}

test.describe('Specification reports from the user interface', () => {
  test.use({ storageState: ROLE_STORAGE_STATE.specificationResponsible })

  test('SPEC-10b: downloads the same progress report profile in implementation and development', async ({
    page,
    request,
  }) => {
    for (const { lifecycle, name, code } of [
      { lifecycle: 2, name: 'Införande', code: 'INFOR' },
      { lifecycle: 3, name: 'Utveckling', code: 'UTV' },
    ]) {
      await test.step(name, async () => {
        const specificationCode = `PWT-PROGRESS-${code}-${Date.now()}`
        const created = await request.post('/api/requirements-specifications', {
          data: {
            name: `Rapportprov i ${name}`,
            specificationCode,
            specificationLifecycleStatusId: lifecycle,
          },
        })
        await expectApiResponseOk(
          created,
          'prepare a disposable progress specification',
        )
        const { id } = (await created.json()) as { id: number }
        const endpoint = `/api/requirements-specifications/${id}`

        try {
          await expectApiResponseOk(
            await request.post(`${endpoint}/items`, {
              data: { requirementIds: [920005, 920006] },
            }),
            'attach the published report requirements',
          )
          const need = await request.post(`${endpoint}/needs-references`, {
            data: { text: 'Behov för rapportprovet' },
          })
          await expectApiResponseOk(need, 'prepare a distinct needs reference')
          const { needsReference } = (await need.json()) as {
            needsReference: { id: number }
          }
          const added = await request.post(`${endpoint}/local-requirements`, {
            data: {
              description: 'Lokalt krav med behov och norm',
              needsReferenceId: needsReference.id,
              normReferenceIds: [2],
              priorityLevelId: 4,
              qualityCharacteristicId: 6,
              requirementCategoryId: 1,
              requirementTypeId: 2,
              verifiable: false,
            },
          })
          await expectApiResponseOk(
            added,
            'prepare a local requirement with references',
          )
          const { localRequirement } = (await added.json()) as {
            localRequirement: { uniqueId: string }
          }

          await page.goto(`/sv/specifications/${id}`)
          const menu = await openActionMenu(page, 'Fler åtgärder')
          await expect(
            menu.getByRole('menuitem', {
              name: 'Full CSV-export',
              exact: true,
            }),
          ).toHaveCount(1)
          await expect(
            menu.getByRole('menuitem', { name: 'Anbuds-CSV', exact: true }),
          ).toHaveCount(0)
          await page.keyboard.press('Escape')

          const { text } = await downloadSpecificationPdf(
            page,
            'Genomföranderapport',
          )
          const copy = normalizePdfText(
            text
              .join(' ')
              .replace(/\bPWT-\s*REPORT-\s*([AB])\b/gu, 'PWT-REPORT-$1')
              .replace(/\bPWT-\s*MANUAL\b/gu, 'PWT-MANUAL')
              .replace(/\bIT-\s*krav\b/gu, 'IT-krav')
              .replace(/\bIcke-\s*funktionellt\b/gu, 'Icke-funktionellt'),
          )
          for (const value of [
            'Genomföranderapport',
            specificationCode,
            name,
            'Krav-ID',
            'Version',
            'Kravtext',
            'Kravområde',
            'Kategori',
            'Typ',
            'Kvalitetsegenskap',
            'Prioritet',
            'Kravversionsstatus',
            'Verifierbar',
            'Behovsreferens',
            'Användningsstatus',
            'Normreferenser',
          ]) {
            expect(copy).toContain(normalizePdfText(value))
          }
          const rowId = /\b(?:KRAV\d+|PWT-REPORT-[AB])\b/gu
          expect(copy.match(rowId), copy).toEqual([
            localRequirement.uniqueId,
            'PWT-REPORT-A',
            'PWT-REPORT-B',
          ])
          const [, local, libraryA, libraryB] = copy.split(rowId)
          const libraryValues =
            'PWT-MANUAL Playwright manual cases IT-krav Funktionellt Funktionell lämplighet (ISO/IEC 25010 3.1) P2 – Låg Publicerad Ja Inkluderad'
          expect(libraryA.trim()).toBe(
            normalizePdfText(
              `1 PWT-MANUAL report fixture requirement A. ${libraryValues}`,
            ),
          )
          expect(libraryB.trim()).toBe(
            normalizePdfText(
              `1 PWT-MANUAL report fixture requirement B. ${libraryValues}`,
            ),
          )
          expect(local.trim()).toBe(
            normalizePdfText(
              [
                '1 Lokalt krav med behov och norm',
                'Unikt krav',
                'Verksamhetskrav',
                'Icke-funktionellt',
                'Tidsbeteende (ISO/IEC 25010 3.2.1)',
                'P4 – Hög',
                'Nej',
                'Behov för rapportprovet',
                'Inkluderad',
                'ISO/IEC 27001:2022 Ledningssystem för informationssäkerhet',
              ].join(' '),
            ),
          )
        } finally {
          await expectApiResponseOk(
            await request.delete(endpoint),
            'remove the temporary progress specification',
          )
        }
      })
    }
  })

  test('SPEC-10c: downloads a management report showing deviation and remaining work separately', async ({
    page,
    request,
  }, testInfo) => {
    const reviewer = await newRoleContext(testInfo, 'reviewer')
    let endpoint: string | undefined
    try {
      const created = await request.post('/api/requirements-specifications', {
        data: {
          name: 'Förvaltningsrapport med avsteg och rest',
          specificationCode: `PWT-REPORT-${Date.now()}`,
          specificationLifecycleStatusId: 4,
        },
      })
      await expectApiResponseOk(created, 'prepare management specification')
      const { id } = (await created.json()) as { id: number }
      const specificationEndpoint = `/api/requirements-specifications/${id}`
      endpoint = specificationEndpoint
      const localEndpoint = `${specificationEndpoint}/local-requirements`
      const deviating = await createReportLocalRequirement(
        request,
        localEndpoint,
        'Krav med ett gällande godkänt avsteg',
      )
      const ongoing = await createReportLocalRequirement(
        request,
        localEndpoint,
        'Krav där arbetet pågår',
      )
      const implemented = await createReportLocalRequirement(
        request,
        localEndpoint,
        'Krav där arbetet är genomfört',
      )

      const deviation = await request.post(
        `/api/specification-item-deviations/${encodeURIComponent(`local:${deviating.id}`)}`,
        { data: { motivation: 'Avsteg för förvaltningsrapporten' } },
      )
      await expectApiResponseOk(deviation, 'prepare deviation for report')
      const { id: deviationId } = (await deviation.json()) as { id: number }
      const deviationEndpoint = `/api/specification-local-deviations/${deviationId}`
      await expectApiResponseOk(
        await request.post(`${deviationEndpoint}/request-review`),
        'request review for the prepared deviation',
      )
      await expectApiResponseOk(
        await reviewer.post(`${deviationEndpoint}/decision`, {
          data: { decision: 1, decisionMotivation: 'Godkänt för provet' },
        }),
        'approve the prepared deviation',
      )
      for (const [itemId, status] of [
        [deviating.id, 5],
        [ongoing.id, 2],
        [implemented.id, 3],
      ]) {
        await expectApiResponseOk(
          await request.patch(
            `${specificationEndpoint}/items/${encodeURIComponent(`local:${itemId}`)}`,
            { data: { specificationItemStatusId: status } },
          ),
          'prepare usage status for the management report',
        )
      }

      await page.goto(`/sv/specifications/${id}`)
      const { text } = await downloadSpecificationPdf(
        page,
        'Förvaltningsrapport',
      )
      const copy = normalizePdfText(text.join(' '))
      expect(copy).toContain('Avstegssignal')
      expect(copy).toContain('Rest från införande')
      const [, deviationRow, remainingRow, implementedRow] =
        copy.split(/\bKRAV\d+\b/gu)
      expect(copy.match(/\bKRAV\d+\b/gu)).toEqual([
        deviating.uniqueId,
        ongoing.uniqueId,
        implemented.uniqueId,
      ])
      expect(deviationRow).toMatch(/Avviken.*Gällande godkänt avsteg\s+Ja/u)
      expect(remainingRow).toMatch(/Pågående\s+Ja/u)
      expect(implementedRow).toMatch(/Implementerad\s+Nej/u)
    } finally {
      try {
        if (endpoint) {
          await expectApiResponseOk(
            await request.delete(endpoint),
            'remove the temporary management specification',
          )
        }
      } finally {
        await reviewer.dispose()
      }
    }
  })

  test('SPEC-10e: downloads every matching traceability row and the filtered summary in the chosen order', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/requirements-specifications', {
      data: {
        name: 'Spårbarhetsprov med 201 matchande krav',
        specificationCode: `PWT-TRACE-REPORT-${Date.now()}`,
        specificationLifecycleStatusId: 3,
      },
    })
    await expectApiResponseOk(created, 'prepare the traceability specification')
    const { id: traceSpecificationId } = (await created.json()) as {
      id: number
    }
    const endpoint = `/api/requirements-specifications/${traceSpecificationId}`
    try {
      const libraryItems = await request.post(`${endpoint}/items`, {
        data: {
          requirementIds: Array.from(
            { length: 200 },
            (_, index) => 920100 + index,
          ),
        },
      })
      await expectApiResponseOk(
        libraryItems,
        'attach 200 seeded library requirements',
      )
      expect(await libraryItems.json()).toMatchObject({ addedCount: 200 })
      const matching = await createReportLocalRequirement(
        request,
        `${endpoint}/local-requirements`,
        'PWT-MANUAL traceability requirement local.',
      )
      const excluded = await createReportLocalRequirement(
        request,
        `${endpoint}/local-requirements`,
        'Local requirement excluded by the traceability filter.',
      )

      await test.step('filter the requirement list and sort by descending requirement ID', async () => {
        await page.goto(`/sv/specifications/${traceSpecificationId}`)
        await openDetailTab(page, 'Krav i underlaget')
        const panel = page.locator(
          '[data-specification-detail-list-panel="items"]',
        )
        await panel
          .getByRole('button', { name: 'Filtrera efter Kravtext', exact: true })
          .click()
        const filter = page.getByRole('textbox', {
          name: 'Kravtext',
          exact: true,
        })
        await filter.fill('PWT-MANUAL traceability requirement')
        await filter.press('Enter')
        await panel
          .getByRole('button', { name: 'Sortera efter Krav-ID', exact: true })
          .click()
        await expect(
          panel.getByRole('columnheader', { name: /Krav-ID/u }),
        ).toHaveAttribute('aria-sort', 'descending')
        const firstRow = panel
          .locator('[data-requirements-data-table] > tbody > tr')
          .filter({ visible: true })
          .first()
        await expect(
          firstRow.getByRole('button', { name: 'PWT-TRACE-200', exact: true }),
        ).toBeVisible()
      })

      await test.step('download the report and compare all rows and summary counts', async () => {
        const { text } = await downloadSpecificationPdf(
          page,
          'Tillämpningsspårbarhet',
        )
        const report = text.join('\n').replace(/\s+/gu, ' ')
        expect(text.length).toBeGreaterThan(1)
        const expectedIds = [
          ...Array.from(
            { length: 200 },
            (_, index) => `PWT-TRACE-${String(200 - index).padStart(3, '0')}`,
          ),
          matching.uniqueId,
        ]
        expect(report.match(/\b(?:PWT-TRACE-\d{3}|KRAV\d+)\b/gu)).toEqual(
          expectedIds,
        )
        expect(report).not.toContain(excluded.uniqueId)

        const summary = report.slice(0, report.indexOf(expectedIds[0]))
        expect(summary).toContain('Tillämpningsspårbarhet')
        const counts = {
          Kravtillämpningar: 201,
          Bibliotekskrav: 200,
          'Lokala krav': 1,
          'Saknade behovsreferenser': 201,
          Inkluderad: 201,
          Väntande: 0,
          Godkänd: 0,
          Avslagen: 0,
        }
        for (const [label, count] of Object.entries(counts)) {
          const field = new RegExp(
            `(?:^|\\s)${escapeRegExp(label)}\\s+(\\d+)(?=\\s|$)`,
            'u',
          )
          expect(Number(summary.match(field)?.[1]), label).toBe(count)
        }
        const rows = report.split(/\b(?:PWT-TRACE-\d{3}|KRAV\d+)\b/gu).slice(1)
        for (const row of rows.slice(0, 200)) {
          expect(row).toContain('Bibliotekskrav')
          expect(row).toContain('Inkluderad')
          expect(row).toContain('Verified by Playwright.')
        }
        expect(rows.at(-1)).toContain('Kravunderlagslokalt krav')
        expect(rows.at(-1)).toContain('Inkluderad')
      })
    } finally {
      await expectApiResponseOk(
        await request.delete(endpoint),
        'remove the temporary traceability specification',
      )
    }
  })
})

test.describe('Specification editing with assigned accounts', () => {
  test.use({ storageState: ROLE_STORAGE_STATE.specificationResponsible })

  test('SPEC-07A: retries reference data without losing the local requirement draft', async ({
    page,
    request,
  }) => {
    const draft = `Referensdata i lokalt krav ${Date.now()}`
    const endpoint = `/api/requirements-specifications/${editSpecificationId}/local-requirements`
    let createdId: number | undefined
    const types = '**/api/requirement-types'
    const stopTypes = (route: Route) =>
      route.fulfill({
        status: 500,
        json: { error: 'Typer kunde inte läsas in' },
      })
    const recordedCatalogs: string[] = []
    const prematureWrites: string[] = []
    const catalogPaths =
      /^\/api\/(?:requirement-(?:areas|categories|packages|types)|quality-characteristics|norm-references|priority-levels|requirements-specifications\/\d+\/needs-references)$/u

    const recover = async (
      title: string,
      openForm: () => Promise<void>,
      text: string,
      verificationMethod: string,
    ) => {
      recordedCatalogs.length = 0
      prematureWrites.length = 0
      const firstLoad = await deferRoute(page, types, route => route.continue())
      const pendingWriteUrl = `**${endpoint}**`
      const stopPrematureWrite = (route: Route) => {
        if (!['POST', 'PUT'].includes(route.request().method())) {
          return route.continue()
        }
        prematureWrites.push(route.request().method())
        return route.abort()
      }
      await page.route(pendingWriteUrl, stopPrematureWrite)
      try {
        await openForm()
        const form = page.getByRole('dialog', { name: title })
        const save = form.getByRole('button', { name: 'Spara', exact: true })
        const description = form.getByRole('textbox', { name: /Kravtext/u })
        const verifiable = form.getByRole('checkbox', { name: 'Verifierbar' })
        const method = form.getByRole('textbox', { name: /Verifieringsmetod/u })

        await firstLoad.requestStarted
        await description.fill(text)
        await verifiable.check()
        await method.fill(verificationMethod)
        await expect(form.getByRole('button', { name: 'Avbryt' })).toBeEnabled()
        await expect(save).toBeDisabled()
        await form.locator('form').dispatchEvent('submit')
        await firstLoad.cleanup()

        await page.route(types, stopTypes)
        try {
          const retry = form.getByRole('button', { name: 'Försök igen' })
          await expect(form.getByRole('alert')).toContainText(
            'Berörda kataloger: typer',
          )
          expect(recordedCatalogs).not.toContain('/api/requirement-areas')
          expect(recordedCatalogs).not.toContain('/api/requirement-packages')
          recordedCatalogs.length = 0
          await retry.click()
          await expect(form.getByRole('alert')).toContainText(
            'Typer kunde inte läsas in',
          )
          await expect(retry).toBeEnabled()
          await expect(retry).toBeFocused()
          expect(recordedCatalogs).toEqual(['/api/requirement-types'])
          await expect(save).toBeDisabled()
          await expect(description).toHaveValue(text)
          await form.locator('form').dispatchEvent('submit')
        } finally {
          await page.unroute(types, stopTypes)
        }
        recordedCatalogs.length = 0
        await form.getByRole('button', { name: 'Försök igen' }).click()
        await expect(save).toBeEnabled()
        await expect(form.getByRole('alert')).toHaveCount(0)
        expect(recordedCatalogs).toEqual(['/api/requirement-types'])
        expect(prematureWrites).toEqual([])
        await expect(verifiable).toBeChecked()
        await expect(method).toHaveValue(verificationMethod)
        await expect(description).toHaveValue(text)
        return form
      } finally {
        await firstLoad.cleanup()
        await page.unroute(pendingWriteUrl, stopPrematureWrite)
      }
    }

    const createButton = page.getByRole('button', { name: 'Nytt unikt krav' })
    const [navigationAreas] = await Promise.all([
      page.waitForResponse(
        response =>
          new URL(response.url()).pathname === '/api/requirement-areas' &&
          response.ok(),
      ),
      page.goto(`/sv/specifications/${editSpecificationId}`),
    ])
    await navigationAreas.finished()
    page.on('request', request => {
      const path = new URL(request.url()).pathname
      if (catalogPaths.test(path)) recordedCatalogs.push(path)
    })
    try {
      await test.step('recover missing reference data and save a new requirement', async () => {
        const form = await recover(
          'Nytt unikt krav',
          () => createButton.click(),
          draft,
          'Dokumentgranskning',
        )
        const [response] = await Promise.all([
          page.waitForResponse(
            response =>
              new URL(response.url()).pathname === endpoint &&
              response.request().method() === 'POST',
          ),
          form.getByRole('button', { name: 'Spara', exact: true }).click(),
        ])
        await expectApiResponseOk(
          response,
          'save the recovered local requirement',
        )
        const { localRequirement } = (await response.json()) as {
          localRequirement: { id: number; uniqueId: string }
        }
        createdId = localRequirement.id
        await expect(form).toBeHidden()
        const requirement = page.getByRole('button', {
          name: new RegExp(`^${localRequirement.uniqueId}\\b`, 'u'),
        })
        await expect(
          page.getByRole('row').filter({ has: requirement }),
        ).toContainText(draft)
        await requirement.click()

        await test.step('recover the same catalog while editing the saved requirement', async () => {
          const edited = `${draft} ändrad`
          const editButton = page.getByRole('button', {
            name: 'Redigera',
            exact: true,
          })
          const detail = page.getByRole('row').filter({ has: editButton })
          const edit = await recover(
            'Redigera unikt krav',
            () =>
              detail
                .getByRole('button', { name: 'Redigera', exact: true })
                .click(),
            edited,
            'Manuell kontroll',
          )
          const [update] = await Promise.all([
            page.waitForResponse(
              response =>
                new URL(response.url()).pathname ===
                  `${endpoint}/${localRequirement.id}` &&
                response.request().method() === 'PUT',
            ),
            edit.getByRole('button', { name: 'Spara', exact: true }).click(),
          ])
          await expectApiResponseOk(update, 'save the edited local requirement')
          const updated = (await update.json()) as {
            localRequirement: { id: number }
          }
          createdId = updated.localRequirement.id
          await expect(edit).toBeHidden()
          await expect(
            page.getByRole('row').filter({ has: requirement }),
          ).toContainText(edited)
          if ((await requirement.getAttribute('aria-expanded')) !== 'true') {
            await requirement.click()
          }
          await expect(detail).toContainText('Manuell kontroll')
        })
      })

      const form = page.getByRole('dialog', { name: 'Nytt unikt krav' })
      const save = form.getByRole('button', { name: 'Spara', exact: true })
      const retry = form.getByRole('button', { name: 'Försök igen' })
      const description = form.getByRole('textbox', { name: /Kravtext/u })
      const needs = `**/api/requirements-specifications/${editSpecificationId}/needs-references`
      const failNeeds = (route: Route) =>
        route.fulfill({
          status: 500,
          json: { error: 'Behovsreferenser kunde inte uppdateras' },
        })
      await page.route(needs, failNeeds)
      try {
        const available = page.locator(
          '[data-specification-detail-list-panel="available"]',
        )
        if (!(await available.isVisible())) {
          await page
            .getByRole('button', { name: 'Öppna Kravbibliotek' })
            .click()
        }
        await available
          .getByRole('checkbox', { name: /^Markera (?!alla\b)/u })
          .first()
          .check()
        await page.getByRole('button', { name: 'Lägg till valda (1)' }).click()
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Avbryt' })
          .click()

        await page.getByRole('button', { name: 'Nytt unikt krav' }).click()
        await expect(form.getByRole('alert')).toContainText(
          'De senast inlästa alternativen är fortfarande tillgängliga.',
        )
        await form
          .getByRole('combobox', { name: 'Behovsreferens', exact: true })
          .selectOption({ label: 'PWT-MANUAL ursprungligt behov' })
        await description.fill(`${draft} med tidigare alternativ`)
        await expect(save).toBeEnabled()
        recordedCatalogs.length = 0
        await retry.click()
        await expect(retry).toBeEnabled()
        await expect(retry).toBeFocused()
        expect(recordedCatalogs).toEqual([
          `/api/requirements-specifications/${editSpecificationId}/needs-references`,
        ])
        await expect(description).toHaveValue(
          `${draft} med tidigare alternativ`,
        )
      } finally {
        await page.unroute(needs, failNeeds)
      }
      recordedCatalogs.length = 0
      await retry.click()
      await expect(form.getByRole('alert')).toHaveCount(0)
      expect(recordedCatalogs).toEqual([
        `/api/requirements-specifications/${editSpecificationId}/needs-references`,
      ])
      await expect(
        form
          .getByRole('combobox', { name: 'Behovsreferens', exact: true })
          .locator('option:checked'),
      ).toHaveText('PWT-MANUAL ursprungligt behov')
    } finally {
      if (createdId !== undefined) {
        await expectApiResponseOk(
          await request.delete(`${endpoint}/${createdId}`, { data: {} }),
          'remove the temporary local requirement',
        )
      }
    }
  })

  test('SPEC-16b: denies an RFI suggestion without a requirement-area assignment', async ({
    browser,
    page,
  }) => {
    const text = `RFI-behörighetsprov ${Date.now()}`
    const areaName = 'PWT-MANUAL Playwright manual cases'
    await page.goto(`/sv/specifications/${rfiSpecificationId}`)
    await openDetailTab(page, 'RFI-frågelista')
    const area = page.getByRole('region', { name: areaName, exact: true })
    const counter = area.getByRole('button', {
      name: /Visa \d+ RFI-frågeförslag för kravområdet/u,
    })
    await area
      .getByRole('button', {
        name: `Skicka RFI-frågeförslag för kravområdet ${areaName}`,
        exact: true,
      })
      .click()
    const form = page.getByRole('dialog', { name: 'Skicka RFI-frågeförslag' })
    await form.getByRole('textbox', { name: 'Förslag' }).fill(text)
    await form.getByRole('button', { name: 'Skicka RFI-frågeförslag' }).click()
    await expect(form.getByRole('alert')).toHaveText('Forbidden')
    await expect(form.getByRole('textbox', { name: 'Förslag' })).toHaveValue(
      text,
    )
    await form.getByRole('button', { name: 'Avbryt' }).click()
    await expect(counter).toHaveCount(0)

    await withVariantPage(
      browser,
      'Admin',
      { storageState: ROLE_STORAGE_STATE.admin },
      async admin => {
        await admin.goto(`/sv/specifications/${rfiSpecificationId}`)
        await openDetailTab(admin, 'RFI-frågelista')
        const savedSuggestions = admin
          .getByRole('region', { name: areaName, exact: true })
          .getByRole('button', {
            name: /Visa \d+ RFI-frågeförslag för kravområdet/u,
          })
        await savedSuggestions.click()
        const suggestions = admin.getByRole('dialog', {
          name: 'RFI-frågeförslag',
          exact: true,
        })
        await expect(suggestions).toContainText(
          'PWT-MANUAL öppet områdesförslag.',
        )
        await expect(suggestions.getByText(text, { exact: true })).toHaveCount(
          0,
        )
      },
    )
  })

  test('SPEC-14: locks the selected RFI questions and downloads their saved relevance assessments', async ({
    page,
    request,
  }) => {
    const created = await request.post('/api/requirements-specifications', {
      data: {
        name: 'RFI-prov med låsning och export',
        specificationCode: `PWT-RFI-${Date.now()}`,
        specificationLifecycleStatusId: 1,
      },
    })
    await expectApiResponseOk(created, 'prepare an editable RFI specification')
    const { id } = (await created.json()) as { id: number }
    try {
      await page.goto(`/sv/specifications/${id}`)
      await openDetailTab(page, 'RFI-frågelista')
      const lock = page.getByRole('switch', { name: 'Låst', exact: true })
      const filter = page.getByRole('button', {
        name: 'Visa endast de som ingår i RFI',
        exact: true,
      })
      const assessed = page.locator('article').filter({ hasText: 'PWM-RFI001' })
      const excluded = page.locator('article').filter({ hasText: 'PWM-RFI002' })
      const scope = excluded.getByRole('switch', {
        name: 'Ändra om PWM-RFI002 ingår i RFI',
      })

      await expect(lock).not.toBeChecked()
      await expect(scope).toBeChecked()
      await scope.click()
      await expect(scope).not.toBeChecked()
      await filter.click()
      await expect(assessed).toBeVisible()
      await expect(excluded).toHaveCount(0)
      await lock.click()
      await expect(lock).toBeChecked()

      await assessed
        .getByRole('radio', { name: 'Relevant', exact: true })
        .check()
      await assessed
        .getByRole('textbox', {
          name: 'Relevansmotivering (frivillig)',
        })
        .fill('Kontroll av RFI-urvalet')
      await assessed.getByRole('button', { name: 'Spara bedömning' }).click()
      await expect(assessed.getByRole('status')).toContainText(
        'Bekräftad bedömning',
      )
      await page.reload()
      await expect(lock).toBeChecked()
      await expect(scope).not.toBeChecked()
      await expect(
        assessed.getByRole('radio', { name: 'Relevant', exact: true }),
      ).toBeChecked()
      await expect(
        assessed.getByRole('textbox', {
          name: 'Relevansmotivering (frivillig)',
        }),
      ).toHaveValue('Kontroll av RFI-urvalet')
      await filter.click()
      await expect(excluded).toHaveCount(0)

      const [csvDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('link', { name: 'CSV', exact: true }).click(),
      ])
      const csv = await readFile(
        requireTestValue(await csvDownload.path()),
        'utf8',
      )
      const assessedLine = requireTestValue(
        csv.split(/\r?\n/u).find(line => line.includes('PWM-RFI001')),
      )
      expect(assessedLine).toContain('Relevant')
      expect(assessedLine).toContain('Kontroll av RFI-urvalet')

      const [pdfDownload] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('link', { name: 'PDF', exact: true }).click(),
      ])
      const pdf = await readFile(requireTestValue(await pdfDownload.path()))
      const { text } = await extractText(new Uint8Array(pdf), {
        mergePages: true,
      })
      const copy = text.replace(/\s+/gu, ' ')
      const assessment = copy
        .slice(copy.indexOf('PWM-RFI001'))
        .split('Önskat svarsformat')[0]
      expect(assessment).toContain('Bedömningsutfall Relevant')
      expect(assessment).toContain('Kontroll av RFI-urvalet')
    } finally {
      await expectApiResponseOk(
        await request.delete(`/api/requirements-specifications/${id}`),
        'remove the temporary RFI specification',
      )
    }
  })
})

async function openDetailTab(page: Page, tabName: string) {
  const tab = page.getByRole('tab', { name: tabName })
  await expect(tab).toBeVisible({ timeout: 30_000 })
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await tab.click()
    if (
      await tab
        .getAttribute('aria-selected', { timeout: 2_000 })
        .then(value => value === 'true')
        .catch(() => false)
    ) {
      return
    }
  }

  if (tabName === 'RFI-frågelista') {
    const url = new URL(page.url())
    url.searchParams.set('leftTab', 'rfi')
    await page.goto(`${url.pathname}${url.search}`, {
      waitUntil: 'domcontentloaded',
    })
  }

  await expect(tab).toHaveAttribute('aria-selected', 'true', { timeout: 5_000 })
}

async function filterAvailableRequirementById(page: Page, uniqueId: string) {
  const availablePanel = page.getByRole('tabpanel', {
    name: 'Tillgängliga krav',
  })

  const filterButton = availablePanel.getByRole('button', {
    name: 'Filtrera efter Krav-ID',
  })
  await expect(filterButton).toBeVisible({ timeout: 30_000 })
  await filterButton.click()
  const filterInput = page.getByRole('textbox', { name: 'Krav-ID' })
  await expect(filterInput).toBeVisible({ timeout: 30_000 })
  await filterInput.fill(uniqueId)
  await filterInput.press('Enter')

  await expect(
    availablePanel.getByRole('checkbox', { name: `Markera ${uniqueId}` }),
  ).toBeVisible({ timeout: 30_000 })
}

async function openColumnPicker(page: Page, panel: Locator) {
  const columnButton = panel.getByRole('button', { name: 'Kolumner' })
  await expect(columnButton).toBeVisible({ timeout: 30_000 })
  const popover = page.locator('[data-column-picker-popover="true"]')

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await columnButton.click()
    if (await popover.isVisible({ timeout: 2_000 }).catch(() => false)) {
      return popover
    }
  }

  await expect(popover).toBeVisible({ timeout: 30_000 })
  return popover
}

async function openSpecificationEditDialog(page: Page) {
  const editButton = page.getByRole('button', {
    name: 'Redigera kravunderlag',
  })
  const editDialog = page.getByRole('dialog', {
    name: 'Redigera kravunderlag',
  })
  await expect(editButton).toBeVisible({ timeout: 30_000 })

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await editButton.scrollIntoViewIfNeeded()
    await editButton.click({ force: attempt === 2 })
    if (await editDialog.isVisible({ timeout: 2_000 }).catch(() => false)) {
      return editDialog
    }
  }

  await expect(editDialog).toBeVisible({ timeout: 5_000 })
  return editDialog
}

for (const viewport of viewports) {
  test.describe(`Requirements specification detail edit action — ${viewport.name} (${viewport.width}×${viewport.height})`, () => {
    test.setTimeout(180_000)
    test.use({ viewport: { width: viewport.width, height: viewport.height } })

    test('SPEC-03: opens the specification edit dialog from the title action', async ({
      page,
    }) => {
      await gotoSpecificationDetail(page)

      await expect(
        page.getByRole('heading', {
          level: 1,
          name: 'Upphandling av e-tjänstplattform',
        }),
      ).toBeVisible()
      const splitPanel = page.locator(
        '[data-specification-detail-split-panel="true"]',
      )
      await expect(splitPanel).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Nytt unikt krav' }),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Fler åtgärder' }),
      ).toBeVisible()

      const splitPanelClassesBefore = await splitPanel.getAttribute('class')
      expect(splitPanelClassesBefore).not.toBeNull()
      if (splitPanelClassesBefore === null) {
        throw new Error('Specification detail split panel has no class list.')
      }

      const editDialog = await openSpecificationEditDialog(page)
      await expect(editDialog.getByLabel('Namn *')).toHaveValue(
        'Upphandling av e-tjänstplattform',
      )
      await expect(splitPanel).toHaveAttribute('class', splitPanelClassesBefore)
      const editForm = editDialog.locator('form#requirement-specification-form')
      const nameInput = editDialog.getByLabel('Namn *')
      const saveButton = editForm.getByRole('button', { name: 'Spara' })
      await expect(saveButton).toBeDisabled()
      await expect(saveButton).toHaveAttribute(
        'title',
        'Inga ändringar att spara',
      )
      await nameInput.fill('Upphandling av e-tjänstplattform ändrad')
      await expect(saveButton).toBeEnabled()
      await page.mouse.click(2, 2)
      await expect(editDialog).toBeVisible()
      await expect(
        page.getByRole('alertdialog', {
          name: 'Du har osparade ändringar. Vill du förkasta dem?',
        }),
      ).toBeHidden()
      await editDialog.getByRole('button', { name: 'Stäng' }).click()
      const discardDialog = page.getByRole('alertdialog', {
        name: 'Du har osparade ändringar. Vill du förkasta dem?',
      })
      await expect(discardDialog).toBeVisible()
      await discardDialog.getByRole('button', { name: 'Avbryt' }).click()
      await expect(discardDialog).toBeHidden()
      await expect(editDialog).toBeVisible()
      await expect(nameInput).toHaveValue(
        'Upphandling av e-tjänstplattform ändrad',
      )
      await nameInput.fill('Upphandling av e-tjänstplattform')
      await expect(saveButton).toBeDisabled()
      const responsibleInput = editForm.getByRole('textbox', {
        name: 'Kravunderlagsansvarigs HSA-id',
      })
      await expect(responsibleInput).toHaveAttribute('readonly', '')
      await expect(editForm.getByText('Ada Admin')).toBeVisible()

      const currentResponsibleHsaId = await responsibleInput.inputValue()
      await editForm
        .getByRole('button', { name: 'Byt kravunderlagsansvarig' })
        .click()

      const changeDialog = page.getByRole('dialog', {
        name: 'Byt kravunderlagsansvarig',
      })
      await expect(changeDialog).toBeVisible()
      await expect(
        changeDialog.getByRole('textbox', {
          name: 'Förra kravunderlagsansvarigs HSA-id',
        }),
      ).toHaveValue(currentResponsibleHsaId)
      await expect(
        changeDialog.getByRole('textbox', {
          name: 'Nya kravunderlagsansvarigs HSA-id',
        }),
      ).toBeVisible()
    })

    if (viewport.name === 'desktop') {
      test('SPEC-05: lets the specification-detail lists scroll independently while keeping the sticky title bars visible', async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: 560 })
        await gotoSpecificationDetail(page)
        const activeViewport = page.viewportSize()
        const activeViewportWidth = activeViewport?.width ?? viewport.width
        const activeViewportHeight = activeViewport?.height ?? 560

        const leftPanel = page.locator(
          '[data-specification-detail-list-panel="items"]',
        )
        const leftEmptyState = page.getByText(
          'Det finns inga krav kopplade till detta kravunderlag.',
        )
        const rightPanel = page.locator(
          '[data-specification-detail-list-panel="available"]',
        )
        const leftTopBar = leftPanel.locator(
          '[data-requirements-sticky-top-bar="true"], [role="tablist"]',
        )
        const leftTrigger = leftPanel.locator(
          '[data-column-picker-trigger="true"]',
        )
        const leftItemsTab = leftPanel.getByRole('tab', {
          name: /Krav i underlaget/,
        })
        const leftNeedsReferencesTab = leftPanel.getByRole('tab', {
          name: /Behovsreferenser/,
        })
        const leftHeaderLabel = leftPanel.locator(
          '[data-requirement-header-label="uniqueId"]',
        )
        const rightTopBar = rightPanel.locator(
          '[data-requirements-sticky-top-bar="true"]',
        )
        const rightTrigger = rightPanel.locator(
          '[data-column-picker-trigger="true"]',
        )
        const rightAvailableTab = rightTopBar.getByRole('tab', {
          name: /Tillgängliga krav/,
        })
        const rightQuestionsTab = rightTopBar.getByRole('tab', {
          name: /Kravurvalsfrågor/,
        })
        const requirementSelectionSwitch = rightTopBar.getByRole('switch', {
          name: 'Filtrera med kravurvalsfrågor',
        })
        const rightHeaderLabel = rightPanel.locator(
          '[data-requirement-header-label="uniqueId"]',
        )

        await expect(rightPanel).toBeVisible()
        await expect(rightTopBar).toBeVisible()
        await expect(rightTrigger).toBeVisible()
        await expect(rightAvailableTab).toBeVisible()
        await expect(rightQuestionsTab).toBeVisible()
        await expect(requirementSelectionSwitch).toBeVisible()
        await expect(requirementSelectionSwitch).not.toBeChecked()
        await requirementSelectionSwitch.click()
        await expect(requirementSelectionSwitch).toBeChecked()
        await expect(rightHeaderLabel).toBeVisible()
        const hasLeftPanel = (await leftPanel.count()) > 0
        if (hasLeftPanel) {
          await expect(leftPanel).toBeVisible()
          await expect(leftTopBar.first()).toBeVisible({ timeout: 30_000 })
          await expect(leftTrigger).toBeVisible()
          await expect(leftItemsTab).toBeVisible()
          await expect(leftNeedsReferencesTab).toBeVisible()
          await expect(leftHeaderLabel).toBeVisible()
        } else {
          await expect(leftEmptyState).toBeVisible()
        }
        await expect
          .poll(async () => page.evaluate(() => Math.round(window.scrollY)))
          .toBe(0)

        let leftHasOverflow = hasLeftPanel
          ? await leftPanel.evaluate(
              node => node.scrollHeight > node.clientHeight + 50,
            )
          : false
        let rightHasOverflow = await rightPanel.evaluate(
          node => node.scrollHeight > node.clientHeight + 50,
        )

        if (!leftHasOverflow && !rightHasOverflow && hasLeftPanel) {
          const firstLeftRow = leftPanel.locator('tbody tr').first()
          await firstLeftRow.click()
          await expect(
            leftPanel.locator('[data-expanded-detail-cell="true"]'),
          ).toBeVisible()

          ;[leftHasOverflow, rightHasOverflow] = await Promise.all([
            leftPanel.evaluate(
              node => node.scrollHeight > node.clientHeight + 50,
            ),
            rightPanel.evaluate(
              node => node.scrollHeight > node.clientHeight + 50,
            ),
          ])
        }

        const beforeLeftScrollTop = hasLeftPanel
          ? await leftPanel.evaluate(node => node.scrollTop)
          : 0
        const beforeRightScrollTop = await rightPanel.evaluate(
          node => node.scrollTop,
        )
        const desktopNavRailBox = await page
          .locator('[data-global-navigation-rail="desktop"]')
          .boundingBox()
        const rightPanelBox = await rightPanel.boundingBox()

        expect(desktopNavRailBox).not.toBeNull()
        if (!desktopNavRailBox) {
          throw new Error('Desktop side navigation rail did not expose a box.')
        }
        expect(rightPanelBox).not.toBeNull()
        if (!rightPanelBox) {
          throw new Error(
            'Available requirements split panel did not expose a bounding box.',
          )
        }

        expect(rightPanelBox.x + rightPanelBox.width).toBeGreaterThanOrEqual(
          activeViewportWidth - 8,
        )
        expect(rightPanelBox.y + rightPanelBox.height).toBeLessThanOrEqual(
          activeViewportHeight,
        )
        if (hasLeftPanel) {
          const leftPanelBox = await leftPanel.boundingBox()

          expect(leftPanelBox).not.toBeNull()
          if (!leftPanelBox) {
            throw new Error('Items split panel did not expose a bounding box.')
          }

          expect(leftPanelBox.x).toBeGreaterThanOrEqual(
            desktopNavRailBox.x + desktopNavRailBox.width - 1,
          )
          expect(leftPanelBox.y + leftPanelBox.height).toBeLessThanOrEqual(
            activeViewportHeight,
          )
        }
        // If neither panel overflows (e.g. in CI with a small fixture dataset
        // or a large viewport) the scroll-sync behaviour cannot be exercised.
        // Skip rather than assert on a precondition that isn't met.
        if (!rightHasOverflow && !leftHasOverflow) {
          return
        }

        const scrollPanel = rightHasOverflow ? rightPanel : leftPanel
        const beforeScrollTop = rightHasOverflow
          ? beforeRightScrollTop
          : beforeLeftScrollTop
        const beforeTopBarBox = await rightTopBar.boundingBox()
        expect(beforeTopBarBox).not.toBeNull()
        if (!beforeTopBarBox) {
          throw new Error(
            'Available requirements sticky title bar did not expose a bounding box.',
          )
        }

        await scrollPanel.evaluate(node => {
          node.scrollTop = 520
          node.dispatchEvent(new Event('scroll'))
        })

        await expect
          .poll(async () => scrollPanel.evaluate(node => node.scrollTop))
          .toBeGreaterThan(beforeScrollTop)
        if (hasLeftPanel && rightHasOverflow) {
          await expect
            .poll(async () => leftPanel.evaluate(node => node.scrollTop))
            .toBe(beforeLeftScrollTop)
        }
        await expect
          .poll(async () => page.evaluate(() => Math.round(window.scrollY)))
          .toBe(0)
        await expect(rightTopBar).toBeVisible()
        await expect(rightTrigger).toBeVisible()
        await expect(rightAvailableTab).toBeVisible()
        await expect(rightQuestionsTab).toBeVisible()
        await expect(rightHeaderLabel).toBeVisible()

        const afterTopBarBox = await rightTopBar.boundingBox()

        expect(afterTopBarBox).not.toBeNull()
        if (!afterTopBarBox) {
          throw new Error(
            'Available requirements sticky title bar lost its bounding box after panel scrolling.',
          )
        }

        expect(Math.round(afterTopBarBox.y)).toBe(Math.round(beforeTopBarBox.y))
      })

      test('SPEC-08: shows configured usage statuses in the editable status column', async ({
        page,
      }) => {
        await page.addInitScript(() => {
          globalThis.localStorage.clear()
        })
        await gotoSpecificationDetail(page)

        const leftPanel = page.locator(
          '[data-specification-detail-list-panel="items"]',
        )
        await expect(leftPanel).toBeVisible()

        const popover = await openColumnPicker(page, leftPanel)
        const statusCheckbox = popover.locator(
          '[data-column-picker-option="specificationItemStatus"] input[type="checkbox"]',
        )
        if (!(await statusCheckbox.isChecked())) {
          await statusCheckbox.check()
        }

        await leftPanel
          .locator('[data-requirements-scroll-container="true"]')
          .evaluate(node => {
            node.scrollLeft = node.scrollWidth
          })

        const statusSelect = leftPanel
          .getByRole('combobox', { name: 'Användningsstatus' })
          .first()
        await expect(
          statusSelect.getByRole('option', { name: 'Inkluderad', exact: true }),
        ).toHaveCount(1)
        const optionLabels = await statusSelect
          .locator('option')
          .evaluateAll(options =>
            options.map(option => option.textContent?.trim() ?? ''),
          )
        const optionValues = await statusSelect
          .locator('option')
          .evaluateAll(options =>
            options.map(option => option.getAttribute('value') ?? ''),
          )

        expect(optionLabels).toContain('Inkluderad')
        expect(optionLabels).toContain('Pågående')
        expect(optionLabels).not.toContain('—')
        expect(optionValues).not.toContain('')
      })

      test('SPEC-11: resets column views for specification requirement lists', async ({
        page,
      }) => {
        await page.addInitScript(() => {
          globalThis.localStorage.clear()
        })
        await gotoSpecificationDetail(page)

        const leftPanel = page.locator(
          '[data-specification-detail-list-panel="items"]',
        )
        const areaHeader = leftPanel.locator(
          '[data-requirement-header-label="area"]',
        )
        const usageStatusHeader = leftPanel.locator(
          '[data-requirement-header-label="specificationItemStatus"]',
        )

        await expect(leftPanel).toHaveCount(1)
        await expect(areaHeader).toHaveCount(1)
        await expect(usageStatusHeader).toHaveCount(1)
        await expect(
          page.locator(
            '[data-specification-detail-list-panel="available"] [data-requirement-header-label="specificationItemStatus"]',
          ),
        ).toHaveCount(0)

        const popover = await openColumnPicker(page, leftPanel)
        const areaCheckbox = popover.locator(
          '[data-column-picker-option="area"] input[type="checkbox"]',
        )
        await expect(areaCheckbox).toBeChecked({ timeout: 30_000 })
        await areaCheckbox.uncheck()
        await expect(areaHeader).toHaveCount(0)
        const usageStatusCheckbox = popover.locator(
          '[data-column-picker-option="specificationItemStatus"] input[type="checkbox"]',
        )
        await expect(usageStatusCheckbox).toBeChecked()
        await usageStatusCheckbox.uncheck()
        await expect(usageStatusHeader).toHaveCount(0)

        await popover
          .getByRole('button', { name: 'Återställ standardvy' })
          .click()
        await expect(areaHeader).toHaveCount(1)
        await expect(usageStatusHeader).toHaveCount(1)
      })

      test('SPEC-12: answers requirement-selection questions and updates progress', async ({
        page,
      }) => {
        let selectedAnswerIds: number[] = []
        let releaseInitialQuestions!: () => void
        let resolveInitialQuestionsRequested!: () => void
        const initialQuestionsCanResolve = new Promise<void>(resolve => {
          releaseInitialQuestions = resolve
        })
        const initialQuestionsRequested = new Promise<void>(resolve => {
          resolveInitialQuestionsRequested = resolve
        })
        const saveRequests: unknown[] = []

        await page.route(
          `**/api/requirements-specifications/${specificationId}/requirement-selection-answers`,
          async (route: Route) => {
            resolveInitialQuestionsRequested()
            await initialQuestionsCanResolve
            await route.fulfill({
              contentType: 'application/json',
              json: {
                questions: requirementSelectionQuestions(selectedAnswerIds),
              },
            })
          },
        )
        await page.route(
          `**/api/requirements-specifications/${specificationId}/requirement-selection-answers/901`,
          async route => {
            const body = route.request().postDataJSON() as {
              answerIds?: number[]
            }
            saveRequests.push(body)
            selectedAnswerIds = body.answerIds ?? []
            await route.fulfill({
              contentType: 'application/json',
              json: {
                questions: requirementSelectionQuestions(selectedAnswerIds),
              },
            })
          },
        )

        await gotoSpecificationDetail(page)
        await page.getByRole('tab', { name: 'Kravurvalsfrågor' }).click()
        await initialQuestionsRequested

        const rightPanel = page.locator(
          '[data-specification-detail-list-panel="available"]',
        )
        await expect(rightPanel).toContainText('Laddar kravurvalsfrågor...')
        await expect(rightPanel).not.toContainText('Besvarade: 0/1')

        releaseInitialQuestions()
        await expect(rightPanel).toContainText('Besvarade: 0/1')
        await expect(rightPanel).toContainText('Obesvarad')

        await rightPanel
          .locator('label')
          .filter({ hasText: 'Ja, använd e-legitimation' })
          .click()

        await expect
          .poll(() => saveRequests)
          .toEqual([{ answerIds: [9001], confirmHiddenAnswerClear: false }])
        await expect(rightPanel).toContainText('Besvarade: 1/1')
        await expect(rightPanel).toContainText('Besvarad')
      })

      test('SPEC-13: shows RFI scope switches and the included-only view filter', async ({
        page,
      }) => {
        await mockRfiList(page)
        await gotoSpecificationDetail(page, rfiSpecificationId)

        await test.step('open the RFI question list tab', async () => {
          await openDetailTab(page, 'RFI-frågelista')
          await expect(
            page.getByRole('button', {
              name: 'Visa endast de som ingår i RFI',
            }),
          ).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
          const areaSection = page.getByRole('region', {
            name: 'PWT-MANUAL Playwright manual cases',
            exact: true,
          })
          await expect(areaSection).toContainText('PWM-RFI001')
          await expect(areaSection).toContainText('PWM-RFI002')
          await expect(areaSection).toContainText(
            'PWT-MANUAL vilken information ska leverantören lämna?',
          )
          await expect(areaSection).toContainText(
            'PWT-MANUAL hur ska området besvaras samlat?',
          )
        })

        await test.step('toggle question scope and included-only filter', async () => {
          const areaSection = page.getByRole('region', {
            name: 'PWT-MANUAL Playwright manual cases',
            exact: true,
          })
          const primaryQuestion = areaSection
            .locator('article')
            .filter({ hasText: 'PWM-RFI001' })
          const primaryScopeSwitch = primaryQuestion.getByRole('switch', {
            name: /Ändra om PWM-RFI001 ingår i RFI/u,
          })
          await expect(primaryScopeSwitch.locator('svg')).toHaveClass(
            /lucide-check/u,
          )
          await primaryScopeSwitch.click()
          await expect(primaryScopeSwitch).toBeEnabled()
          await expect(primaryScopeSwitch).toHaveAttribute(
            'title',
            'Ingår inte i RFI',
          )
          await expect(primaryScopeSwitch.locator('svg')).toHaveClass(
            /lucide-x/u,
          )
          const areaScopeSwitch = areaSection.getByRole('switch', {
            name: /Ändra om kravområdet .+ ingår i RFI/u,
          })
          await expect(areaScopeSwitch).toHaveAttribute('title', /Delvis/u)
          await expect(areaScopeSwitch).toHaveAccessibleDescription(
            'Delvis: några RFI-frågor ingår i RFI',
          )
          await expect(areaScopeSwitch.locator('svg')).toHaveCount(0)
          await expect(
            areaSection.getByText('Delvis', { exact: true }),
          ).toBeVisible()

          await primaryScopeSwitch.click()
          await expect(primaryScopeSwitch).toHaveAttribute(
            'title',
            'Ingår i RFI',
          )
          await expect(primaryScopeSwitch.locator('svg')).toHaveClass(
            /lucide-check/u,
          )

          await primaryScopeSwitch.click()
          await expect(primaryScopeSwitch).toHaveAttribute(
            'title',
            'Ingår inte i RFI',
          )

          const filterButton = page.getByRole('button', {
            name: 'Visa endast de som ingår i RFI',
          })
          await filterButton.click()
          const activeFilterButton = page.getByRole('button', {
            name: 'Visar endast de som ingår i RFI',
          })
          await expect(activeFilterButton).toHaveAttribute(
            'aria-pressed',
            'true',
          )
          await expect(areaSection).not.toContainText('PWM-RFI001')
          await expect(areaSection).toContainText('PWM-RFI002')
          await activeFilterButton.click()
          await expect(
            page.getByRole('button', {
              name: 'Visa endast de som ingår i RFI',
            }),
          ).toHaveAttribute('aria-pressed', 'false')
        })

        await test.step('toggle area scope and verify export actions', async () => {
          const areaSection = page.getByRole('region', {
            name: 'PWT-MANUAL Playwright manual cases',
            exact: true,
          })
          const areaScopeSwitch = areaSection.getByRole('switch', {
            name: /Ändra om kravområdet .+ ingår i RFI/u,
          })
          await areaScopeSwitch.click()
          await expect(areaScopeSwitch).toHaveAttribute('title', 'Ingår i RFI')
          await expect(
            areaSection.getByRole('switch', {
              name: /Ändra om PWM-RFI001 ingår i RFI/u,
            }),
          ).toHaveAttribute('title', 'Ingår i RFI')

          await areaScopeSwitch.click()
          await expect(areaScopeSwitch).toHaveAttribute(
            'title',
            'Ingår inte i RFI',
          )

          await page
            .getByRole('button', { name: 'Visa endast de som ingår i RFI' })
            .click()
          await expect(areaSection).toHaveCount(0)
          await expect(page.getByRole('link', { name: 'CSV' })).toHaveAttribute(
            'href',
            /\/rfi-list\/export\?format=csv/u,
          )
          await expect(page.getByRole('link', { name: 'PDF' })).toHaveAttribute(
            'href',
            /\/rfi-list\/export\?format=pdf/u,
          )
        })
      })
    }
  })
}

test('SPEC-102: preserves inline SQL error references until saved-state inspection', async ({
  browser,
}) => {
  for (const field of ['needs-reference', 'status'] as const) {
    await withVariantPage(browser, field, {}, async page => {
      const item = {
        id: 910001,
        requirementId: 910001,
        itemRef: 'lib:910001',
        kind: 'library',
        uniqueId: 'PWT-INLINE',
        needsReferenceId: null,
        needsReference: null,
        specificationItemStatusId: 1,
        version: {
          description: 'Inline save requirement',
          status: 3,
          statusNameSv: 'Publicerad',
          statusNameEn: 'Published',
          versionNumber: 1,
        },
      }
      await page.route(
        `**/api/requirements-specifications/${specificationId}/items?*`,
        route =>
          route.fulfill({
            json: {
              items: [item],
              pagination: {
                count: 1,
                hasMore: false,
                limit: 50,
                nextCursor: null,
              },
            },
          }),
      )
      await page.route(
        `**/api/requirements-specifications/${specificationId}/needs-references`,
        route =>
          route.fulfill({
            json: { needsReferences: [{ id: 81, text: 'Inline reference' }] },
          }),
      )
      let attempts = 0
      await page.route(
        `**/api/requirements-specifications/${specificationId}/items/*`,
        route => {
          attempts++
          return route.fulfill({
            status: 500,
            json: {
              code: 'sql_failure',
              correlationId: 'inline-browser-reference',
              timestamp: '2026-11-17T12:00:00.000Z',
            },
          })
        },
      )
      await page.route(
        `**/api/specification-item-resolutions/${specificationId}?*`,
        route => route.fulfill({ json: { items: [item] } }),
      )
      await gotoSpecificationDetail(page)
      const panel = page.locator(
        '[data-specification-detail-list-panel="items"]',
      )
      const column =
        field === 'status' ? 'specificationItemStatus' : 'needsReference'
      const popover = await openColumnPicker(page, panel)
      const columnChoice = popover.locator(
        `[data-column-picker-option="${column}"] input[type="checkbox"]`,
      )
      if (!(await columnChoice.isChecked())) await columnChoice.check()
      await page.keyboard.press('Escape')
      const control = panel
        .getByRole('row')
        .filter({ hasText: 'PWT-INLINE' })
        .getByRole('combobox', {
          name: field === 'status' ? 'Användningsstatus' : 'Behovsreferens',
          exact: true,
        })
      await control.selectOption(field === 'status' ? '2' : '81')
      const results = page
        .getByRole('status')
        .filter({ hasText: 'Resultat av sparandet' })
      await expect(results).toContainText('inline-browser-reference')
      await expect(results).toContainText('sql_failure')
      await expect(results).toContainText('2026-11-17T12:00:00.000Z')
      await expect(results).toContainText('Okänt resultat: PWT-INLINE.')
      await control.selectOption(field === 'status' ? '2' : '81')
      expect(attempts).toBe(1)
      await expect(
        results.getByRole('button', { name: 'Läs in sparat tillstånd' }),
      ).toBeEnabled()
    })
  }
})

test.describe('Requirements specification deterministic manual cases', () => {
  test.setTimeout(180_000)
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('REQ-105: keyboard opening focuses a filter option in the specification table', async ({
    page,
  }) => {
    await gotoSpecificationDetail(page)
    const items = page.locator('[data-specification-detail-list-panel="items"]')
    const trigger = items.getByRole('button', {
      name: 'Filtrera efter Kravområde',
    })
    const panel = page.locator('[data-filter-variant="flat"]')
    await test.step('open the filter and leave its first option with Shift+Tab', async () => {
      await trigger.press('Space')
      await expect(panel.getByRole('checkbox').first()).toBeFocused()
      await page.keyboard.press('Shift+Tab')
      await expect(panel.locator(':focus')).toHaveCount(0)
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })
    await test.step('dismiss the open filter and return to its own table', async () => {
      await page.keyboard.press('Escape')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await expect(trigger).toBeFocused()
    })
  })

  test('SPEC-42: language changes preserve each tab’s workspace', async ({
    context,
    page,
  }) => {
    const library = await context.newPage()
    await library.goto('/sv/requirements?selected=INT0001&tab=library#detail')
    const row = library.getByRole('button', { name: /^INT0001\b/ })
    await expect(row).toHaveAttribute('aria-expanded', 'true')
    await expect(library).toHaveURL('/sv/requirements?tab=library#detail')

    const specPath = `/specifications/${rfiSpecificationId}`
    const workspace = `${specPath}?areaId=${rfiAreaId}&leftTab=needs-references#workspace`
    const navigateAndCheckWorkspace = async (
      locale: 'sv' | 'en',
      navigate: () => Promise<unknown>,
    ) => {
      await Promise.all([
        page.waitForResponse(response => {
          const url = new URL(response.url())
          return (
            response.ok() &&
            url.pathname ===
              `/api/requirements-specifications/${rfiSpecificationId}/items` &&
            url.searchParams.get('areaIds') === String(rfiAreaId) &&
            url.searchParams.get('locale') === locale
          )
        }),
        navigate(),
      ])
      await expect(page).toHaveURL(`/${locale}${workspace}`)
      await expect(
        page.getByRole('tab', {
          name: locale === 'sv' ? /Behovsreferenser/ : /Needs references/,
        }),
      ).toHaveAttribute('aria-selected', 'true')
      await expect(library).toHaveURL(
        `/${locale}/requirements?tab=library#detail`,
      )
      await expect(row).toHaveAttribute('aria-expanded', 'true')
    }
    await test.step('open the filtered Swedish specification', () =>
      navigateAndCheckWorkspace('sv', () => page.goto(`/sv${workspace}`)))
    await test.step('switch both workspaces to English', () =>
      navigateAndCheckWorkspace('en', () =>
        page.getByRole('button', { name: 'Byt språk' }).click(),
      ))
    await test.step('return to Swedish and inspect the area filter', async () => {
      await navigateAndCheckWorkspace('sv', () =>
        page.getByRole('button', { name: 'Switch language' }).click(),
      )
      await page.getByRole('tab', { name: 'Krav i underlaget' }).click()
      await expect(
        page.getByRole('button', {
          name: 'Ta bort PWT-MANUAL Playwright manual cases',
        }),
      ).toHaveCount(1)
    })
  })

  for (const scenario of [
    {
      id: 'SPEC-37',
      title: 'rejects needs-reference conflicts until renewed review',
      mode: 'conflict',
    },
    {
      id: 'SPEC-38',
      title: 'retains mixed deviation results when refresh fails',
      mode: 'mixed',
    },
    {
      id: 'SPEC-39',
      title: 'retains all successful deviation results when refresh fails',
      mode: 'saved',
    },
    {
      id: 'SPEC-40',
      title: 'reports atomic removal rejection without partial success',
      mode: 'remove',
    },
  ]) {
    test(`${scenario.id}: ${scenario.title}`, async ({ page }) => {
      let refreshFails = false
      let baseline = 81
      let assignmentCalls = 0
      const deviationCalls: string[] = []
      const deviationTraceParents = new Set<string | null>()
      if (scenario.mode === 'mixed' || scenario.mode === 'saved') {
        await page.addInitScript(() => {
          // Expose the telemetry response to the browser runner via keepalive.
          Reflect.deleteProperty(globalThis, 'fetchLater')
        })
      }
      const items = [1, 2, 3].map(number => ({
        id: 910000 + number,
        requirementId: 910000 + number,
        itemRef: `lib:${910000 + number}`,
        kind: 'library',
        uniqueId: `PWT-BULK-${number}`,
        needsReferenceId: 81,
        needsReference: 'Reviewed reference',
        specificationItemStatusId: 1,
        version: {
          description: `Bulk requirement ${number}`,
          status: 3,
          statusNameSv: 'Publicerad',
          statusNameEn: 'Published',
          versionNumber: 1,
        },
      }))
      await page.route(
        `**/api/requirements-specifications/${specificationId}/items?*`,
        async route => {
          if (refreshFails)
            return route.fulfill({
              status: 503,
              json: { error: 'Refresh unavailable' },
            })
          return route.fulfill({
            json: {
              items,
              pagination: {
                count: 3,
                hasMore: false,
                limit: 50,
                nextCursor: null,
              },
            },
          })
        },
      )
      await page.route(
        `**/api/specification-item-resolutions/${specificationId}?*`,
        async route => {
          const refs = new URL(route.request().url()).searchParams.getAll(
            'refs',
          )
          return route.fulfill({
            json: {
              items: items
                .filter(item => refs.includes(item.itemRef))
                .map(item => ({ ...item, needsReferenceId: baseline })),
            },
          })
        },
      )
      await page.route(
        `**/api/requirements-specifications/${specificationId}/needs-references`,
        route =>
          route.fulfill({
            json: {
              needsReferences: [
                { id: 81, text: 'Reviewed reference' },
                { id: 82, text: 'Target reference' },
              ],
            },
          }),
      )
      await page.route(
        `**/api/requirements-specifications/${specificationId}/items`,
        async route => {
          if (route.request().method() === 'DELETE')
            return route.fulfill({
              status: 409,
              json: { code: 'conflict', error: 'Selection changed' },
            })
          if (route.request().method() !== 'PATCH') return route.continue()
          assignmentCalls += 1
          const body = route.request().postDataJSON()
          expect(body.reviewedNeedsReferences).toEqual(
            items.map(item => ({
              itemRef: item.itemRef,
              needsReferenceId: assignmentCalls === 1 ? 81 : 82,
            })),
          )
          if (assignmentCalls === 1) {
            baseline = 82
            return route.fulfill({
              status: 409,
              json: {
                code: 'conflict',
                details: { reason: 'needs_reference_conflict' },
              },
            })
          }
          return route.fulfill({ json: { ok: true, updatedCount: 3 } })
        },
      )
      await page.route(
        '**/api/specification-item-deviations/*',
        async route => {
          if (route.request().method() !== 'POST')
            return route.fulfill({ json: { deviations: [] } })
          const ref = decodeURIComponent(
            new URL(route.request().url()).pathname.split('/').at(-1) ?? '',
          )
          deviationCalls.push(ref)
          deviationTraceParents.add(
            await route.request().headerValue('traceparent'),
          )
          refreshFails = true
          if (scenario.mode === 'mixed' && ref === 'lib:910002')
            return route.fulfill({ status: 409, json: { error: 'Rejected' } })
          if (scenario.mode === 'mixed' && ref === 'lib:910003')
            return route.fulfill({
              status: 500,
              json: {
                code: 'sql_failure',
                correlationId: 'bulk-save-reference',
                timestamp: '2026-11-17T12:00:00.000Z',
                error: 'Safe server fallback',
              },
            })
          return route.fulfill({ status: 201, json: { ok: true, id: 900001 } })
        },
      )
      await test.step('Open the reviewed selection', async () => {
        await gotoSpecificationDetail(page)
        const panel = page.locator(
          '[data-specification-detail-list-panel="items"]',
        )
        for (const item of items)
          await panel
            .getByRole('checkbox', { name: `Markera ${item.uniqueId}` })
            .check()
      })
      const panel = page.locator(
        '[data-specification-detail-list-panel="items"]',
      )
      if (scenario.mode === 'conflict') {
        const openAssignment = async () => {
          await panel
            .getByRole('button', {
              name: 'Tilldela behovsreferens',
              exact: true,
            })
            .click()
          const dialog = page.getByRole('dialog', {
            name: 'Tilldela behovsreferens till valda krav',
          })
          await dialog
            .getByLabel('Behovsreferens', { exact: true })
            .selectOption('82')
          await dialog
            .getByRole('button', { name: 'Bekräfta', exact: true })
            .click()
          return dialog
        }
        const dialog = await openAssignment()
        await expect(dialog.getByRole('alert')).toContainText(
          'granska urvalet igen',
        )
        await dialog
          .getByRole('button', { name: 'Bekräfta', exact: true })
          .click()
        expect(assignmentCalls).toBe(1)
        await dialog
          .getByRole('button', { name: 'Avbryt', exact: true })
          .click()
        await openAssignment()
        await expect(
          page.getByText('Sparade: PWT-BULK-1, PWT-BULK-2, PWT-BULK-3.', {
            exact: false,
          }),
        ).toHaveCount(1)
        expect(assignmentCalls).toBe(2)
      } else if (scenario.mode === 'remove') {
        await panel
          .getByRole('button', { name: 'Ta bort valda (3)', exact: true })
          .click()
        await page
          .getByRole('alertdialog')
          .getByRole('button', { name: 'Ta bort', exact: true })
          .click()
        await expect(
          page.getByText('Inte sparade: PWT-BULK-1, PWT-BULK-2, PWT-BULK-3.', {
            exact: false,
          }),
        ).toHaveCount(1)
        for (const item of items)
          await expect(
            panel.getByRole('checkbox', { name: `Markera ${item.uniqueId}` }),
          ).toBeChecked()
      } else {
        const dialog = page.getByRole('dialog', {
          name: 'Begär ett avsteg',
          exact: true,
        })
        await test.step('Enter the common reason for the selected requirements', async () => {
          await panel
            .getByRole('button', { name: 'Begär avsteg för valda (3)' })
            .click()
          await dialog
            .getByRole('textbox', { name: /^Motivering/u })
            .fill('A reviewed common reason')
        })

        const observation = page.waitForResponse(
          response =>
            new URL(response.url()).pathname ===
            '/api/telemetry/specification-deviations',
        )
        const results = page
          .getByRole('status')
          .filter({ hasText: 'Resultat av sparandet' })

        await test.step('Save the deviations and inspect the results after the failed refresh', async () => {
          await dialog
            .getByRole('button', { name: 'Registrera avsteg', exact: true })
            .click()
          await expect(results).toContainText('vyn kunde inte uppdateras')
          await expect(results).toContainText(
            scenario.mode === 'mixed'
              ? 'Sparade: PWT-BULK-1.'
              : 'Sparade: PWT-BULK-1, PWT-BULK-2, PWT-BULK-3.',
          )
          if (scenario.mode === 'mixed') {
            await expect(results).toContainText('Inte sparade: PWT-BULK-2.')
            await expect(results).toContainText('Okänt resultat: PWT-BULK-3.')
            await expect(results).toContainText('PWT-BULK-3:')
            await expect(results).toContainText('bulk-save-reference')
            await expect(results).toContainText('sql_failure')
            await expect(results).toContainText('2026-11-17T12:00:00.000Z')
            await expect(
              panel.getByRole('checkbox', { name: 'Markera PWT-BULK-2' }),
            ).toBeChecked()
          }
        })

        await test.step('Verify the reported outcomes and trace across all deviation requests', async () => {
          expect(deviationCalls.sort()).toEqual(items.map(item => item.itemRef))
          const observed = await observation
          expect(observed.status()).toBe(204)
          expect(observed.request().postDataJSON()).toMatchObject({
            coverage: 'complete',
            sent: 3,
            confirmed: scenario.mode === 'mixed' ? 1 : 3,
            rejected: scenario.mode === 'mixed' ? 1 : 0,
            uncertain: scenario.mode === 'mixed' ? 1 : 0,
            refresh: 'failed',
          })
          const traceParent = await observed
            .request()
            .headerValue('traceparent')
          expect(traceParent).toMatch(/^00-[a-f0-9]{32}-[a-f0-9]{16}-01$/)
          expect([...deviationTraceParents]).toEqual([traceParent])
        })

        await test.step('Reload the saved state without making more deviation requests', async () => {
          refreshFails = false
          await results
            .getByRole('button', { name: 'Läs in sparat tillstånd' })
            .click()
          await expect(
            panel.getByRole('checkbox', { name: 'Markera PWT-BULK-1' }),
          ).not.toBeChecked()
          expect(deviationCalls).toHaveLength(3)
        })
      }
    })
  }

  test('SPEC-21: intent prefetch reuses one main request in both requirement lists', async ({
    page,
  }) => {
    // Start with both lists open: clicking the collapsed rail can leave the
    // pointer over a newly revealed row and prefetch it during setup.
    await page.addInitScript(id => {
      localStorage.setItem(
        'specification-panel-layout-v1',
        JSON.stringify({ specificationId: id, layout: 'both' }),
      )
    }, specificationId)
    await page.clock.install()
    const libraryDetailRequests = await countDetailRequests(
      page,
      /\/api\/requirements\/\d+$/u,
    )
    const localDetailRequests = await countDetailRequests(
      page,
      new RegExp(
        `/api/requirements-specifications/${specificationId}/local-requirements/\\d+$`,
        'u',
      ),
    )
    const agreementDetailRequests = await countDetailRequests(
      page,
      new RegExp(
        `/api/requirements-specifications/${specificationId}/agreement\\?itemRefs=lib(?:%3A|:)\\d+$`,
        'u',
      ),
    )
    const leftPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    const localMarker = leftPanel
      .locator('[data-specification-local-marker="true"]')
      .first()
    const localRow = localMarker.locator('xpath=ancestor::tr[1]')
    const localButton = localRow.getByRole('button').first()
    const leftLibraryRow = leftPanel
      .locator('tbody tr:not(:has([data-specification-local-marker="true"]))')
      .filter({ has: page.getByRole('button') })
      .first()
    const leftLibraryButton = leftLibraryRow.getByRole('button').first()
    const rightPanel = page.locator(
      '[data-specification-detail-list-panel="available"]',
    )
    const libraryButton = rightPanel
      .getByRole('table', { name: 'Lista över krav' })
      .locator('tbody tr')
      .first()
      .getByRole('button')
      .first()
    const libraryRow = libraryButton.locator('xpath=ancestor::tr[1]')
    const navigateAndWaitForSpecificationItems = async (
      navigate: () => Promise<unknown>,
    ) => {
      // SSR rows appear before hydration; wait for the client list requests
      // before testing an immediate click without a preceding intent event.
      const initializedLists = ['items', 'available-requirements'].map(list =>
        page.waitForResponse(response => {
          const url = new URL(response.url())
          return (
            response.request().method() === 'GET' &&
            url.pathname ===
              `/api/requirements-specifications/${specificationId}/${list}`
          )
        }),
      )
      await navigate()
      for (const response of await Promise.all(initializedLists)) {
        expect(response.ok()).toBe(true)
      }
      await expect(localMarker).toBeVisible()
      await expect(leftLibraryButton).toBeVisible()
      await expect(libraryButton).toBeVisible()
      await expect(leftPanel.locator('tbody').first()).not.toHaveClass(
        /pointer-events-none/u,
      )
    }

    await navigateAndWaitForSpecificationItems(() =>
      gotoSpecificationDetail(page),
    )

    await test.step('pointer hover cancels short intent and reuses held prefetches', async () => {
      await expect(localMarker).toBeVisible()
      expect(libraryDetailRequests.count).toBe(0)
      expect(localDetailRequests.count).toBe(0)
      // Control the intent timer so runner latency cannot turn a short hover
      // into a held hover while Playwright completes its mouse actions.
      await page.clock.pauseAt(Date.now() + 1_000)
      await localRow.hover()
      await page.mouse.move(0, 0)
      await page.clock.runFor(200)
      expect(localDetailRequests.count).toBe(0)

      const heldLocalRequest = localDetailRequests.holdNext()
      await localRow.hover()
      await page.clock.runFor(200)
      await heldLocalRequest.started
      await localButton.click()
      expect(localDetailRequests.count).toBe(1)
      heldLocalRequest.release()
      await expect(
        localRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(localDetailRequests.count).toBe(1)

      await leftLibraryRow.hover()
      await page.mouse.move(0, 0)
      await page.clock.runFor(200)
      expect(libraryDetailRequests.count).toBe(0)

      const heldLeftLibraryRequest = libraryDetailRequests.holdNext()
      await leftLibraryRow.hover()
      await page.clock.runFor(200)
      await heldLeftLibraryRequest.started
      await leftLibraryButton.click()
      expect(libraryDetailRequests.count).toBe(1)
      heldLeftLibraryRequest.release()
      await expect(
        leftLibraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(1)

      await libraryRow.hover()
      await page.mouse.move(0, 0)
      await page.clock.runFor(200)
      expect(libraryDetailRequests.count).toBe(1)

      const heldRightLibraryRequest = libraryDetailRequests.holdNext()
      await libraryRow.hover()
      await page.clock.runFor(200)
      await heldRightLibraryRequest.started
      await libraryButton.click()
      expect(libraryDetailRequests.count).toBe(2)
      heldRightLibraryRequest.release()
      await expect(
        libraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(2)
      await page.clock.resume()
    })

    await test.step('keyboard focus prefetches each supported detail resource', async () => {
      libraryDetailRequests.reset()
      localDetailRequests.reset()
      await navigateAndWaitForSpecificationItems(() => page.reload())

      const heldLocalRequest = localDetailRequests.holdNext()
      await localButton.focus()
      await heldLocalRequest.started
      await localButton.click()
      expect(localDetailRequests.count).toBe(1)
      heldLocalRequest.release()
      await expect(
        localRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(localDetailRequests.count).toBe(1)

      const heldLeftLibraryRequest = libraryDetailRequests.holdNext()
      await leftLibraryButton.focus()
      await heldLeftLibraryRequest.started
      await leftLibraryButton.click()
      expect(libraryDetailRequests.count).toBe(1)
      heldLeftLibraryRequest.release()
      await expect(
        leftLibraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(1)

      const heldRightLibraryRequest = libraryDetailRequests.holdNext()
      await libraryButton.focus()
      await heldRightLibraryRequest.started
      await libraryButton.click()
      expect(libraryDetailRequests.count).toBe(2)
      heldRightLibraryRequest.release()
      await expect(
        libraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(2)
    })

    await test.step('immediate clicks load agreement content and uncached details once', async () => {
      await page.clock.pauseAt(Date.now() + 1_000)
      agreementDetailRequests.reset()
      libraryDetailRequests.reset()
      localDetailRequests.reset()
      await navigateAndWaitForSpecificationItems(() => page.reload())

      await localButton.click()
      await expect(
        localRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(localDetailRequests.count).toBe(1)

      await leftLibraryButton.click()
      await expect(
        leftLibraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(0)
      expect(agreementDetailRequests.count).toBe(1)

      await libraryButton.click()
      await expect(
        libraryRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      expect(libraryDetailRequests.count).toBe(1)
      await page.clock.resume()
    })

    await test.step('add and remove invalidate the moved library requirement detail', async () => {
      const libraryRequirementUniqueId = (
        (await libraryButton.textContent()) ?? ''
      ).trim()
      expect(libraryRequirementUniqueId).not.toBe('')
      const libraryRequirementId = requireTestValue(
        (await libraryButton.getAttribute('aria-controls'))?.match(
          /^requirement-row-detail-(\d+)$/u,
        )?.[1],
      )

      const readSpecificationCount = async (
        row: typeof libraryRow,
      ): Promise<number> => {
        const detailRow = row.locator('xpath=following-sibling::tr[1]')
        const countSection = detailRow
          .getByRole('heading', { name: 'Används i kravunderlag' })
          .locator('..')
        await expect(countSection).toBeVisible()
        const countValue = countSection.locator(':scope > div')
        await expect(countValue).toHaveCount(1)
        const count = Number(await countValue.innerText())
        expect(Number.isInteger(count)).toBe(true)
        return count
      }

      const baselineCount = await readSpecificationCount(libraryRow)
      await libraryRow.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Lägg till valda (1)' }).click()
      const addDialog = page.getByRole('dialog').filter({
        hasText: 'Lägger till 1 krav i underlaget',
      })
      await addDialog.getByRole('button', { name: 'Lägg till' }).click()

      const movedLeftRow = leftPanel
        .locator('tbody tr')
        .filter({ hasText: libraryRequirementUniqueId })
        .first()
      await expect(movedLeftRow).toBeVisible()
      const movedLeftButton = movedLeftRow.getByRole('button').first()
      await movedLeftButton.click()
      await expect(
        movedLeftRow.locator('xpath=following-sibling::tr[1]'),
      ).toContainText('Kravtext')
      // Ignore unrelated hover prefetches and obsolete requests cancelled by
      // invalidation; the moved requirement must receive one fresh response.
      const removedRequirementResponses: Response[] = []
      const recordRemovedRequirementResponse = (response: Response) => {
        if (
          new URL(response.url()).pathname ===
            `/api/requirements/${libraryRequirementId}` &&
          response.ok()
        ) {
          removedRequirementResponses.push(response)
        }
      }
      page.on('response', recordRemovedRequirementResponse)
      await page.route(
        `**/api/requirements-specifications/${specificationId}/items`,
        async route => {
          if (route.request().method() !== 'DELETE') {
            await route.fallback()
            return
          }
          const response = await route.fetch()
          // Invalidation may abort an older intent prefetch. Measure requests
          // after the mutation response reaches the application instead.
          removedRequirementResponses.length = 0
          await route.fulfill({ response })
        },
      )

      await movedLeftRow.getByRole('checkbox').check()
      await page.getByRole('button', { name: 'Ta bort valda (1)' }).click()
      const refreshedItems = page.waitForResponse(response => {
        const url = new URL(response.url())
        return (
          response.request().method() === 'GET' &&
          url.pathname ===
            `/api/requirements-specifications/${specificationId}/items`
        )
      })
      const refreshedAvailableRequirements = page.waitForResponse(response => {
        const url = new URL(response.url())
        return (
          response.request().method() === 'GET' &&
          url.pathname ===
            `/api/requirements-specifications/${specificationId}/available-requirements`
        )
      })
      // Available rows can return before the auxiliary package refresh finishes.
      // Their preserved expansion must already read freshly invalidated detail.
      const packageRefresh = await deferRoute(
        page,
        `**/api/requirements-specifications/${specificationId}/requirement-packages?**`,
        route => route.continue(),
      )
      try {
        await page
          .getByRole('alertdialog', { name: 'Ta bort valda (1)' })
          .getByRole('button', { name: 'Ta bort' })
          .click()
        await Promise.all([refreshedItems, refreshedAvailableRequirements])

        const movedRightRow = rightPanel
          .locator('tbody tr')
          .filter({ hasText: libraryRequirementUniqueId })
          .first()
        await expect(movedLeftRow).toHaveCount(0)
        await expect(movedRightRow).toBeVisible()
        const movedRightButton = movedRightRow.getByRole('button').first()
        await expect(movedRightButton).toHaveAttribute('aria-expanded', 'true')
        await expect.poll(() => removedRequirementResponses.length).toBe(1)
        expect(await readSpecificationCount(movedRightRow)).toBe(baselineCount)
      } finally {
        page.off('response', recordRemovedRequirementResponse)
        packageRefresh.fulfill()
        await packageRefresh.cleanup()
      }
    })
  })

  test('SPEC-18: sorts the complete specification item list in both directions', async ({
    page,
  }) => {
    await gotoSpecificationDetail(page)

    const specificationItemsPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    const table = specificationItemsPanel.getByRole('table', {
      name: 'Lista över krav',
    })
    const descriptionHeader = table.locator(
      '[data-requirement-semantic-header-label="description"]',
    )
    const descriptionSortButton = specificationItemsPanel.getByRole('button', {
      name: 'Sortera efter Kravtext',
    })
    const getVisibleRows = () =>
      table.getByRole('row').evaluateAll(rows =>
        rows
          .slice(1)
          .map(row => row.textContent?.replace(/\s+/g, ' ').trim() ?? '')
          .filter(Boolean),
      )

    await expect
      .poll(async () => (await getVisibleRows()).length)
      .toBeGreaterThan(1)
    await descriptionSortButton.click()
    await expect(descriptionHeader).toHaveAttribute('aria-sort', 'ascending')
    const ascendingRows = await getVisibleRows()

    await descriptionSortButton.click()
    await expect(descriptionHeader).toHaveAttribute('aria-sort', 'descending')
    await expect.poll(getVisibleRows).not.toEqual(ascendingRows)
  })

  test('SPEC-19: pages and recovers the bounded specification item list', async ({
    page,
  }) => {
    const item = (
      id: number,
      itemRef: string,
      uniqueId: string,
      description: string,
    ) => ({
      area: { name: 'PWT-MANUAL Playwright manual cases' },
      deviationCount: 0,
      hasApprovedDeviation: false,
      hasPendingDeviation: false,
      id,
      isArchived: false,
      itemRef,
      kind: 'library',
      specificationItemId: id,
      uniqueId,
      version: {
        categoryNameEn: 'Business requirement',
        categoryNameSv: 'Verksamhetskrav',
        description,
        priorityLevelColor: null,
        priorityLevelIconName: null,
        priorityLevelId: null,
        priorityLevelNameEn: null,
        priorityLevelNameSv: null,
        priorityLevelSortOrder: null,
        qualityCharacteristicNameEn: null,
        qualityCharacteristicNameSv: null,
        status: 3,
        statusColor: '#22c55e',
        statusIconName: 'CheckCircle2',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        typeNameEn: 'Business requirement',
        typeNameSv: 'Verksamhetskrav',
        verifiable: true,
        versionNumber: 1,
      },
    })
    const firstItem = item(
      980001,
      'lib:980001',
      'PWT-PAGE-1',
      'PWT first bounded page.',
    )
    const secondItem = item(
      980002,
      'lib:980002',
      'PWT-PAGE-2',
      'PWT continuation page.',
    )
    const restartedItem = item(
      980003,
      'lib:980003',
      'PWT-PAGE-3',
      'PWT restarted first page.',
    )
    const firstPageItems = [
      firstItem,
      ...Array.from({ length: 11 }, (_, index) =>
        item(
          980010 + index,
          `lib:${980010 + index}`,
          `PWT-PAGE-A${String(index + 1).padStart(2, '0')}`,
          `PWT first-page filler ${index + 1}.`,
        ),
      ),
    ]
    const secondPageItems = [
      secondItem,
      ...Array.from({ length: 11 }, (_, index) =>
        item(
          980030 + index,
          `lib:${980030 + index}`,
          `PWT-PAGE-B${String(index + 1).padStart(2, '0')}`,
          `PWT continuation-page filler ${index + 1}.`,
        ),
      ),
    ]
    let invalidCursorObserved = false
    let recoveryFirstPageRequests = 0
    let markInvalidCursorStarted: (() => void) | undefined
    let releaseInvalidCursor: (() => void) | undefined
    const invalidCursorStarted = new Promise<void>(resolve => {
      markInvalidCursorStarted = resolve
    })
    const invalidCursorGate = new Promise<void>(resolve => {
      releaseInvalidCursor = resolve
    })

    await page.route(
      `**/api/requirements-specifications/${specificationId}/items?*`,
      async route => {
        const cursor = new URL(route.request().url()).searchParams.get('cursor')
        if (cursor === 'cursor-1') {
          await route.fulfill({
            contentType: 'application/json',
            json: {
              items: secondPageItems,
              pagination: {
                count: secondPageItems.length,
                hasMore: true,
                limit: 50,
                nextCursor: 'cursor-2',
              },
            },
          })
          return
        }
        if (cursor === 'cursor-2') {
          invalidCursorObserved = true
          markInvalidCursorStarted?.()
          await invalidCursorGate
          await route.fulfill({
            contentType: 'application/json',
            json: { code: 'invalid_cursor', error: 'Invalid cursor' },
            status: 400,
          })
          return
        }

        if (!invalidCursorObserved) {
          await route.fulfill({
            contentType: 'application/json',
            json: {
              items: firstPageItems,
              pagination: {
                count: firstPageItems.length,
                hasMore: true,
                limit: 50,
                nextCursor: 'cursor-1',
              },
            },
          })
          return
        }
        recoveryFirstPageRequests += 1
        if (recoveryFirstPageRequests < 3) {
          await route.fulfill({
            contentType: 'application/json',
            json: { error: 'PWT recovery unavailable' },
            status: 503,
          })
          return
        }
        await route.fulfill({
          contentType: 'application/json',
          json: {
            items: [restartedItem],
            pagination: {
              count: 1,
              hasMore: false,
              limit: 50,
              nextCursor: null,
            },
          },
        })
      },
    )

    await gotoSpecificationDetail(page)
    const specificationItemsPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    await specificationItemsPanel
      .getByRole('button', { name: 'Sortera efter Kravtext' })
      .click()
    await expect(
      specificationItemsPanel.getByRole('button', { name: /^PWT-PAGE-1\b/u }),
    ).toHaveCount(1)
    await specificationItemsPanel.evaluate(element => {
      element.scrollTop = element.scrollHeight
    })
    await expect(
      specificationItemsPanel.getByRole('button', { name: /^PWT-PAGE-2\b/u }),
    ).toHaveCount(1)
    await specificationItemsPanel.evaluate(element => {
      element.scrollTop = element.scrollHeight
    })
    await invalidCursorStarted
    const loadingSentinel = specificationItemsPanel
      .locator('.animate-spin')
      .locator('..')
    await expect(loadingSentinel).toHaveCount(1)
    await loadingSentinel.evaluate(element => {
      element.setAttribute('hidden', '')
    })
    await specificationItemsPanel.evaluate(element => {
      element.scrollTop = 0
    })
    await expect(
      specificationItemsPanel.getByRole('button', {
        name: 'Läs in fler krav',
      }),
    ).toHaveCount(0)
    await specificationItemsPanel
      .getByRole('checkbox', { name: 'Markera PWT-PAGE-1' })
      .check()
    releaseInvalidCursor?.()
    const recoveryAlert = specificationItemsPanel.getByRole('alert')
    await expect(recoveryAlert).toContainText(
      'Fortsättningen har upphört att gälla',
    )
    await expect(
      specificationItemsPanel.getByRole('button', { name: /^PWT-PAGE-1\b/u }),
    ).toHaveCount(1)

    await recoveryAlert.getByRole('button', { name: 'Försök igen' }).click()
    await expect(
      recoveryAlert.getByRole('button', { name: 'Försök igen' }),
    ).toBeFocused()
    await recoveryAlert.getByRole('button', { name: 'Försök igen' }).click()

    await expect(
      specificationItemsPanel.getByText(
        'Listan startade om från första sidan med samma fråga.',
      ),
    ).toHaveCount(1)
    await expect(
      specificationItemsPanel.getByRole('button', { name: /^PWT-PAGE-3\b/u }),
    ).toHaveCount(1)
    await expect(
      specificationItemsPanel.getByText(/1 krav markerat/u),
    ).toHaveCount(1)
  })

  test('SPEC-20: limits shared actions for more than 200 selected items', async ({
    page,
  }) => {
    const items = Array.from({ length: 201 }, (_, index) => {
      const number = String(index + 1).padStart(3, '0')
      const isHiddenItem = index === 200
      const requirementId = index === 0 ? 920005 : 981000 + index
      return {
        area: { name: 'PWT-MANUAL Playwright manual cases' },
        deviationCount: 0,
        hasApprovedDeviation: false,
        hasPendingDeviation: false,
        id: requirementId,
        isArchived: false,
        itemRef: `lib:${requirementId}`,
        kind: 'library',
        specificationItemId: requirementId,
        specificationItemStatusId: 1,
        uniqueId: isHiddenItem
          ? 'PWT-LIMIT-HIDDEN'
          : `PWT-LIMIT-KEEP-${number}`,
        version: {
          categoryNameEn: 'Business requirement',
          categoryNameSv: 'Verksamhetskrav',
          description: `PWT selected-item action limit ${number}.`,
          priorityLevelColor: null,
          priorityLevelIconName: null,
          priorityLevelId: null,
          priorityLevelNameEn: null,
          priorityLevelNameSv: null,
          priorityLevelSortOrder: null,
          qualityCharacteristicNameEn: null,
          qualityCharacteristicNameSv: null,
          status: 3,
          statusColor: '#22c55e',
          statusIconName: 'CheckCircle2',
          statusNameEn: 'Published',
          statusNameSv: 'Publicerad',
          typeNameEn: 'Business requirement',
          typeNameSv: 'Verksamhetskrav',
          verifiable: true,
          versionNumber: 1,
        },
      }
    })

    await page.route(
      `**/api/requirements-specifications/${specificationId}/items?*`,
      async route => {
        const params = new URL(route.request().url()).searchParams
        const filteredItems =
          params.get('uniqueIdSearch') === 'KEEP' ? items.slice(0, 200) : items
        const requestedLimit = Number(params.get('limit') ?? 50)
        const limit = Math.min(
          Number.isInteger(requestedLimit) && requestedLimit > 0
            ? requestedLimit
            : 50,
          100,
        )
        const offset = Number(params.get('cursor')?.replace('page-', '') ?? 0)
        const responseItems = filteredItems.slice(offset, offset + limit)
        const nextOffset = offset + responseItems.length
        const hasMore = nextOffset < filteredItems.length
        await route.fulfill({
          contentType: 'application/json',
          json: {
            items: responseItems,
            pagination: {
              count: responseItems.length,
              hasMore,
              limit,
              nextCursor: hasMore ? `page-${nextOffset}` : null,
            },
          },
        })
      },
    )

    await page.route(
      `**/api/requirements-specifications/${specificationId}/agreement?*`,
      async route => {
        const url = new URL(route.request().url())
        const requestedRefs = (url.searchParams.get('itemRefs') ?? '').split(
          ',',
        )
        const response = await route.fetch()
        const view = (await response.json()) as SpecificationAgreementView
        await route.fulfill({
          json: {
            ...view,
            deviations: [],
            deviationEndings: [],
            items: items
              .filter(item => requestedRefs.includes(item.itemRef))
              .map(item => ({
                acceptanceCriteria: null,
                description: item.version.description,
                itemRef: item.itemRef,
                needsReference: null,
                needsReferenceId: null,
                newerPublishedVersionId: null,
                normReferenceIds: [],
                normReferences: null,
                note: null,
                priorityLevelId: null,
                qualityCharacteristicId: null,
                requirementCategoryId: null,
                requirementId: item.id,
                requirementTypeId: null,
                requirementVersionId: 1,
                sourceRequirementVersionId: null,
                sourceUniqueId: null,
                sourceVersionNumber: null,
                specificationItemStatusId: 1,
                uniqueId: item.uniqueId,
                validFrom: '2026-01-01T00:00:00.000Z',
                validUntil: null,
                verifiable: item.version.verifiable,
                verificationMethod: null,
                versionNumber: item.version.versionNumber,
              })),
          },
        })
      },
    )

    await gotoSpecificationDetail(page)
    const specificationItemsPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    await specificationItemsPanel
      .getByRole('button', { name: 'Filtrera efter Krav-ID' })
      .click()
    const requirementIdFilter = page.getByRole('textbox', { name: 'Krav-ID' })
    await requirementIdFilter.fill('LIMIT')
    await requirementIdFilter.press('Enter')

    const selectionCheckboxes = specificationItemsPanel.getByRole('checkbox', {
      name: /^Markera PWT-LIMIT-/u,
    })
    const loadAllVisibleItems = async (expectedCount: number) => {
      await expect(selectionCheckboxes.first()).toBeVisible()
      while ((await selectionCheckboxes.count()) < expectedCount) {
        const loadedCount = await selectionCheckboxes.count()
        await selectionCheckboxes.nth(loadedCount - 1).scrollIntoViewIfNeeded()
        await expect
          .poll(() => selectionCheckboxes.count())
          .toBeGreaterThan(loadedCount)
      }
      await expect(selectionCheckboxes).toHaveCount(expectedCount)
    }

    await loadAllVisibleItems(201)
    for (const checkbox of await selectionCheckboxes.all()) {
      await checkbox.check()
    }

    const sharedActions = [
      specificationItemsPanel.getByRole('button', {
        name: 'Tilldela behovsreferens',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Rensa behovsreferenser',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Begär avsteg för valda (201)',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Ta bort valda (201)',
      }),
    ]
    for (const action of sharedActions) {
      await expect(action).toBeDisabled()
    }
    const selectionStatus = specificationItemsPanel
      .locator('div[role="status"]')
      .filter({ hasText: /krav markerad/u })
    await expect(selectionStatus).toContainText(
      '201 krav markerade; inga dolda. Gemensamma åtgärder stöder högst 200 krav. Avmarkera exakt 1 krav för att fortsätta.',
    )

    await specificationItemsPanel
      .getByRole('button', { name: /^PWT-LIMIT-KEEP-001\b/u })
      .click()
    await expect(
      specificationItemsPanel.getByRole('button', {
        name: 'Ta bort krav',
      }),
    ).toBeEnabled()

    await specificationItemsPanel
      .getByRole('button', { name: 'Filtrera efter Krav-ID' })
      .click()
    await requirementIdFilter.fill('KEEP')
    await requirementIdFilter.press('Enter')
    await expect
      .poll(() => selectionCheckboxes.count())
      .toBeLessThan(items.length)
    await loadAllVisibleItems(200)

    const deselectNotShown = specificationItemsPanel.getByRole('button', {
      name: 'Avmarkera de som inte visas (1)',
    })
    await expect(deselectNotShown).toBeEnabled()
    await expect(selectionStatus).toContainText(
      '201 krav markerade; 1 är inte inläst. Gemensamma åtgärder stöder högst 200 krav. Avmarkera exakt 1 krav för att fortsätta.',
    )
    await deselectNotShown.click()

    await expect(selectionStatus).toContainText(
      '200 krav markerade; inga dolda.',
    )
    await expect(selectionStatus).not.toContainText(
      'Gemensamma åtgärder stöder högst 200 krav.',
    )
    for (const action of [
      specificationItemsPanel.getByRole('button', {
        name: 'Tilldela behovsreferens',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Rensa behovsreferenser',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Begär avsteg för valda (200)',
      }),
      specificationItemsPanel.getByRole('button', {
        name: 'Ta bort valda (200)',
      }),
    ]) {
      await expect(action).toBeEnabled()
    }
  })

  test('SPEC-06: adds, selects, and removes a requirement in the specification detail UI', async ({
    page,
  }) => {
    const addRequests: unknown[] = []
    const catalogPageRequests: string[] = []
    const leftPackageFilterRequests: string[] = []
    const removeRequests: unknown[] = []
    const rightPackageFilterRequests: string[] = []
    let reportRequirementAdded = false
    let editSourceRemoved = false
    let catalogState: 'empty' | 'failed' | 'loaded' = 'loaded'
    let holdNextCatalogRefresh = false
    let signalCatalogRefreshStarted: (() => void) | undefined
    let releaseCatalogRefresh: (() => void) | undefined
    const catalogRefreshStarted = new Promise<void>(resolve => {
      signalCatalogRefreshStarted = resolve
    })
    const catalogRefreshGate = new Promise<void>(resolve => {
      releaseCatalogRefresh = resolve
    })
    const sourcePackage = {
      id: 920001,
      name: 'PWT-MANUAL källpaket',
      purposeAndScope:
        'Paket som används för att verifiera att publicering ersätter medlemskap.',
    }
    const replacementPackage = {
      id: 920002,
      name: 'PWT-MANUAL ersättningspaket',
      purposeAndScope:
        'Paket som används för att verifiera nytt publicerat medlemskap.',
    }
    const firstCatalogPage = [
      sourcePackage,
      ...Array.from({ length: 49 }, (_, index) => ({
        id: 921000 + index,
        name: `PWT-MANUAL paket ${String(index + 1).padStart(2, '0')}`,
        purposeAndScope: `Paket ${index + 1} på katalogens första API-sida.`,
      })),
    ]
    const secondCatalogPage = [replacementPackage]
    const completeCatalog = [...firstCatalogPage, ...secondCatalogPage]
    const reportRequirementItem = {
      area: { name: 'PWT-MANUAL Playwright manual cases' },
      deviationCount: 0,
      hasApprovedDeviation: false,
      hasPendingDeviation: false,
      id: 920005,
      isArchived: false,
      itemRef: 'lib:920005',
      kind: 'library',
      needsReference: 'PWT SPEC-06 behov',
      needsReferenceId: 990006,
      normReferenceIds: [],
      requirementPackageIds: [],
      requirementPackages: [],
      specificationItemId: 990006,
      specificationItemStatusColor: '#2563eb',
      specificationItemStatusIconName: 'check-circle',
      specificationItemStatusId: 1,
      specificationItemStatusNameEn: 'Included',
      specificationItemStatusNameSv: 'Inkluderad',
      uniqueId: 'PWT-REPORT-A',
      version: {
        categoryNameEn: null,
        categoryNameSv: null,
        description: 'PWT-MANUAL report fixture requirement A.',
        priorityLevelColor: null,
        priorityLevelIconName: null,
        priorityLevelId: null,
        priorityLevelNameEn: null,
        priorityLevelNameSv: null,
        priorityLevelSortOrder: null,
        qualityCharacteristicNameEn: null,
        qualityCharacteristicNameSv: null,
        verifiable: false,
        status: 3,
        statusColor: '#16a34a',
        statusIconName: 'check-circle',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        typeNameEn: null,
        typeNameSv: null,
        versionNumber: 1,
      },
    }
    // Keep the agreement detail consistent with the list fixture's lack of cases.
    await page.route(
      `**/api/requirements-specifications/${editSpecificationId}/agreement?*`,
      async route => {
        const response = await route.fetch()
        const view = (await response.json()) as SpecificationAgreementView
        await route.fulfill({
          json: {
            ...view,
            deviations: view.deviations.filter(
              deviation => deviation.itemRef !== 'lib:920001',
            ),
            deviationEndings: view.deviationEndings.filter(
              ending => ending.itemRef !== 'lib:920001',
            ),
          },
        })
      },
    )
    await page.route(
      new RegExp(
        `/api/specification-item-resolutions/${editSpecificationId}(?:\\?.*)?$`,
        'u',
      ),
      async route => {
        const response = await route.fetch()
        const data = (await response.json()) as {
          items?: Array<{
            hasApprovedDeviation: boolean
            hasPendingDeviation: boolean
            itemRef: string
            kind: string
            needsReference: string | null
            specificationItemStatusId: number
            uniqueId: string
          }>
        }
        const refs = new URL(route.request().url()).searchParams.getAll('refs')
        const items = (data.items ?? [])
          .filter(item => !editSourceRemoved || item.itemRef !== 'lib:920001')
          .map(item =>
            item.itemRef === 'lib:920001'
              ? {
                  ...item,
                  hasApprovedDeviation: false,
                  hasPendingDeviation: false,
                }
              : item,
          )
        if (
          reportRequirementAdded &&
          refs.includes(reportRequirementItem.itemRef) &&
          !items.some(item => item.itemRef === reportRequirementItem.itemRef)
        ) {
          items.push({
            hasApprovedDeviation: reportRequirementItem.hasApprovedDeviation,
            hasPendingDeviation: reportRequirementItem.hasPendingDeviation,
            itemRef: reportRequirementItem.itemRef,
            kind: 'library',
            needsReference: reportRequirementItem.needsReference,
            specificationItemStatusId:
              reportRequirementItem.specificationItemStatusId,
            uniqueId: reportRequirementItem.uniqueId,
          })
        }
        await route.fulfill({
          contentType: 'application/json',
          json: { items },
        })
      },
    )
    await page.route(
      new RegExp(
        `/api/requirements-specifications/${editSpecificationId}/available-requirements(?:\\?.*)?$`,
        'u',
      ),
      async route => {
        const requestUrl = new URL(route.request().url())
        const packageIds = requestUrl.searchParams.getAll(
          'requirementPackageIds',
        )
        if (packageIds.length === 0) {
          await route.continue()
          return
        }
        rightPackageFilterRequests.push(requestUrl.search)
        if (
          packageIds.length === 1 &&
          packageIds[0] === String(replacementPackage.id)
        ) {
          await route.fulfill({
            contentType: 'application/json',
            json: {
              pagination: {
                count: 0,
                hasMore: false,
                limit: 50,
                nextCursor: null,
              },
              requirements: [],
            },
          })
          return
        }
        await route.continue()
      },
    )
    await page.route(
      new RegExp(
        `/api/requirements-specifications/${editSpecificationId}/requirement-packages(?:\\?.*)?$`,
        'u',
      ),
      async route => {
        const requestUrl = new URL(route.request().url())
        catalogPageRequests.push(requestUrl.search)
        if (holdNextCatalogRefresh) {
          holdNextCatalogRefresh = false
          signalCatalogRefreshStarted?.()
          await catalogRefreshGate
        }
        if (catalogState === 'failed') {
          await route.fulfill({
            contentType: 'application/json',
            json: { code: 'internal', error: 'An internal error occurred' },
            status: 500,
          })
          return
        }

        const includeIds = requestUrl.searchParams.getAll('includeIds')
        const selectedRequirementPackages = [
          sourcePackage,
          replacementPackage,
        ].filter(requirementPackage =>
          includeIds.includes(String(requirementPackage.id)),
        )
        if (catalogState === 'empty') {
          await route.fulfill({
            contentType: 'application/json',
            json: {
              pagination: {
                count: 0,
                hasMore: false,
                limit: 50,
                nextCursor: null,
              },
              requirementPackages: [],
              selectedRequirementPackages: [],
            },
          })
          return
        }

        const continuation =
          requestUrl.searchParams.get('cursor') === 'package-page-2'
        const requirementPackages = continuation
          ? secondCatalogPage
          : firstCatalogPage
        await route.fulfill({
          contentType: 'application/json',
          json: {
            pagination: {
              count: requirementPackages.length,
              hasMore: !continuation,
              limit: 50,
              nextCursor: continuation ? null : 'package-page-2',
            },
            requirementPackages,
            selectedRequirementPackages,
          },
        })
      },
    )
    await page.route(
      new RegExp(
        `/api/requirements-specifications/${editSpecificationId}/items(?:\\?.*)?$`,
        'u',
      ),
      async route => {
        const method = route.request().method()
        if (method === 'GET') {
          const requestUrl = new URL(route.request().url())
          if (
            requestUrl.searchParams.has('requirementPackageIds') &&
            !requestUrl.searchParams.has('probeRequirementIds')
          ) {
            leftPackageFilterRequests.push(requestUrl.search)
          }
          const response = await route.fetch()
          const data = (await response.json()) as {
            items?: unknown[]
            pagination?: unknown
          }
          let items = (data.items ?? []).map(item =>
            typeof item === 'object' &&
            item !== null &&
            'uniqueId' in item &&
            item.uniqueId === 'PWT-SPEC-EDIT-SOURCE'
              ? {
                  ...item,
                  deviationCount: 0,
                  hasApprovedDeviation: false,
                  hasPendingDeviation: false,
                }
              : item,
          )
          if (editSourceRemoved) {
            items = items.filter(
              item =>
                !(
                  typeof item === 'object' &&
                  item !== null &&
                  'uniqueId' in item &&
                  item.uniqueId === 'PWT-SPEC-EDIT-SOURCE'
                ),
            )
          }
          if (
            reportRequirementAdded &&
            (!requestUrl.searchParams.has('requirementPackageIds') ||
              requestUrl.searchParams
                .getAll('requirementPackageIds')
                .includes(String(sourcePackage.id))) &&
            (!requestUrl.searchParams.has('uniqueIdSearch') ||
              reportRequirementItem.uniqueId.includes(
                requestUrl.searchParams.get('uniqueIdSearch') ?? '',
              )) &&
            (!requestUrl.searchParams.has('probeRequirementIds') ||
              requestUrl.searchParams
                .getAll('probeRequirementIds')
                .includes(String(reportRequirementItem.id))) &&
            !items.some(
              item =>
                typeof item === 'object' &&
                item !== null &&
                'uniqueId' in item &&
                item.uniqueId === 'PWT-REPORT-A',
            )
          ) {
            items = [reportRequirementItem, ...items]
          }
          await route.fulfill({
            contentType: 'application/json',
            json: {
              ...data,
              items,
            },
          })
          return
        }
        if (method === 'POST') {
          addRequests.push(route.request().postDataJSON())
          reportRequirementAdded = true
          await route.fulfill({
            contentType: 'application/json',
            json: { addedCount: 1, ok: true },
            status: 201,
          })
          return
        }
        if (method === 'DELETE') {
          const body = route.request().postDataJSON() as {
            itemRefs?: string[]
          }
          removeRequests.push(body)
          if (body.itemRefs?.includes('lib:920001')) {
            editSourceRemoved = true
            catalogState = 'empty'
          }
          if (body.itemRefs?.includes('lib:920005')) {
            reportRequirementAdded = false
            catalogState = 'failed'
          }
          await route.fulfill({
            contentType: 'application/json',
            json: {
              ok: true,
              removedCount: body.itemRefs?.length ?? 0,
            },
          })
          return
        }
        await route.continue()
      },
    )

    const specificationItemsPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    const availableRequirementsPanel = page.locator(
      '[data-specification-detail-list-panel="available"]',
    )
    const leftPackageBand = specificationItemsPanel.getByRole('group', {
      name: 'Kravpaket',
    })
    const rightPackageBand = availableRequirementsPanel.getByRole('group', {
      name: 'Kravpaket',
    })
    const rightPackageTrigger = rightPackageBand.getByRole('button', {
      name: 'Filtrera kravpaket',
    })
    const leftPackageTrigger = leftPackageBand.getByRole('button', {
      name: 'Filtrera kravpaket',
    })
    const leftSelectedPackage = leftPackageBand.getByRole('button', {
      name: 'Ta bort PWT-MANUAL källpaket från kravpaketsfiltret',
    })
    const rightSelectedReplacementPackage = rightPackageBand.getByRole(
      'button',
      {
        name: 'Ta bort PWT-MANUAL ersättningspaket från kravpaketsfiltret',
      },
    )

    await test.step('use independent package filters across both list tabs', async () => {
      await gotoSpecificationDetail(page, editSpecificationId)

      await expect(
        specificationItemsPanel.getByRole('button', { name: /^KRAV0001\b/u }),
      ).toBeVisible()
      await specificationItemsPanel
        .locator('[data-requirement-header-label="uniqueId"]')
        .click()

      await rightPackageTrigger.click()
      const rightPackageChooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })

      await expect(
        rightPackageChooser.getByRole('button', {
          name: 'Lägg till PWT-MANUAL källpaket i kravpaketsfiltret',
        }),
      ).toHaveCount(1)
      await rightPackageChooser
        .getByRole('button', {
          name: 'Lägg till PWT-MANUAL ersättningspaket i kravpaketsfiltret',
        })
        .click()
      await expect(rightSelectedReplacementPackage).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect
        .poll(() => rightPackageFilterRequests.at(-1))
        .toContain('requirementPackageIds=920002')
      await expect(
        availableRequirementsPanel.locator('tbody').getByRole('checkbox'),
      ).toHaveCount(0)
      await expect(
        rightPackageChooser.getByRole('button', {
          name: 'Lägg till PWT-MANUAL källpaket i kravpaketsfiltret',
        }),
      ).toHaveCount(1)
      await page.keyboard.press('Escape')

      await leftPackageTrigger.click()
      const leftPackageChooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })
      await leftPackageChooser
        .getByRole('button', {
          name: 'Lägg till PWT-MANUAL källpaket i kravpaketsfiltret',
        })
        .click()
      await expect(leftSelectedPackage).toHaveAttribute('aria-pressed', 'true')
      await expect(rightSelectedReplacementPackage).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await expect(
        specificationItemsPanel.getByRole('button', { name: /^KRAV0001\b/u }),
      ).toHaveCount(0)

      await specificationItemsPanel
        .getByRole('tab', { name: /Behovsreferenser/u })
        .click()
      await page.getByRole('tab', { name: /Krav i underlaget/u }).click()
      await expect(leftSelectedPackage).toHaveAttribute('aria-pressed', 'true')

      await availableRequirementsPanel
        .getByRole('tab', { name: /Kravurvalsfrågor/u })
        .click()
      await availableRequirementsPanel
        .getByRole('tab', { name: /Tillgängliga krav/u })
        .click()
      await rightSelectedReplacementPackage.click()
      await page.keyboard.press('Escape')
      await expect(rightPackageTrigger).toHaveAttribute(
        'aria-expanded',
        'false',
      )
    })

    await test.step('add a requirement hidden by the active left filter', async () => {
      await specificationItemsPanel
        .getByRole('button', { name: 'Filtrera efter Krav-ID' })
        .click()
      const leftRequirementIdFilter = page.getByRole('textbox', {
        name: 'Krav-ID',
      })
      await leftRequirementIdFilter.fill('DOES-NOT-MATCH')
      await leftRequirementIdFilter.press('Enter')

      await filterAvailableRequirementById(page, 'PWT-REPORT-A')
      await page.getByRole('checkbox', { name: 'Markera PWT-REPORT-A' }).check()
      await page.getByRole('button', { name: 'Lägg till valda (1)' }).click()
      const addDialog = page.getByRole('dialog').filter({
        hasText: 'Lägger till 1 krav i underlaget',
      })
      await expect(addDialog).toBeVisible()
      await addDialog
        .getByRole('combobox', { name: 'Behovsreferens (valfri)' })
        .selectOption('new')
      await addDialog
        .getByRole('textbox', { name: 'Ny behovsreferens' })
        .fill('PWT SPEC-06 behov')
      holdNextCatalogRefresh = true
      catalogPageRequests.length = 0
      await addDialog.getByRole('button', { name: 'Lägg till' }).click()
      await catalogRefreshStarted
      // The saving modal isolates this visible background until refresh finishes.
      const pendingPackageBand = specificationItemsPanel.getByRole('group', {
        includeHidden: true,
        name: 'Kravpaket',
      })
      await expect(pendingPackageBand).toHaveCount(1)
      await expect(pendingPackageBand).toContainText('Läser in kravpaket…')
      releaseCatalogRefresh?.()
      await expect(addDialog).toBeHidden()
      await expect(leftPackageBand).not.toContainText('Läser in kravpaket…')
      await expect.poll(() => catalogPageRequests).toHaveLength(2)
      expect(new URLSearchParams(catalogPageRequests[0]).get('limit')).toBe(
        '50',
      )
      expect(new URLSearchParams(catalogPageRequests[0]).has('cursor')).toBe(
        false,
      )
      expect(new URLSearchParams(catalogPageRequests[1]).get('cursor')).toBe(
        'package-page-2',
      )

      await expect
        .poll(() => addRequests)
        .toEqual([
          expect.objectContaining({
            needsReferenceText: 'PWT SPEC-06 behov',
            requirementIds: expect.arrayContaining([920005]),
          }),
        ])
      await expect(
        specificationItemsPanel.getByRole('status').filter({
          hasText:
            'Ett eller flera tillagda krav döljs av de aktuella filtren.',
        }),
      ).toContainText(
        'Ett eller flera tillagda krav döljs av de aktuella filtren.',
      )

      await specificationItemsPanel
        .getByRole('button', { name: 'Filtrera efter Krav-ID' })
        .click()
      await page.getByRole('textbox', { name: 'Krav-ID' }).fill('PWT-REPORT-A')
      await page.getByRole('textbox', { name: 'Krav-ID' }).press('Enter')
      await leftPackageTrigger.click()
      const refreshedLeftPackageChooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })
      await expect(leftSelectedPackage).toHaveAttribute('aria-pressed', 'true')
      await expect(
        refreshedLeftPackageChooser.locator('[data-requirement-package]'),
      ).toHaveCount(50)
      for (const requirementPackage of completeCatalog) {
        await expect(
          page.locator(`[data-requirement-package="${requirementPackage.id}"]`),
        ).toHaveCount(1)
      }
      await expect(
        refreshedLeftPackageChooser.getByRole('button', {
          name: 'Lägg till PWT-MANUAL paket 49 i kravpaketsfiltret',
        }),
      ).toBeVisible()
      await expect(
        refreshedLeftPackageChooser.getByRole('button', {
          name: 'Lägg till PWT-MANUAL ersättningspaket i kravpaketsfiltret',
        }),
      ).toBeVisible()
      await refreshedLeftPackageChooser
        .getByRole('button', {
          name: 'Lägg till PWT-MANUAL ersättningspaket i kravpaketsfiltret',
        })
        .click()
      await page.keyboard.press('Escape')
      await expect
        .poll(() => leftPackageFilterRequests.at(-1))
        .toContain('requirementPackageIds=920001')
      await expect
        .poll(() => leftPackageFilterRequests.at(-1))
        .toContain('requirementPackageIds=920002')
      await expect
        .poll(() => leftPackageFilterRequests.at(-1))
        .toContain('uniqueIdSearch=PWT-REPORT-A')
      await expect(
        specificationItemsPanel.getByRole('button', {
          name: /^PWT-REPORT-A\b/u,
        }),
      ).toHaveCount(1)
      await expect(
        specificationItemsPanel.getByRole('status').filter({
          hasText: 'Följande krav-ID:n lades till: PWT-REPORT-A.',
        }),
      ).not.toContainText(
        'Ett eller flera tillagda krav döljs av de aktuella filtren.',
      )
      await expect(
        specificationItemsPanel.getByRole('checkbox', { name: 'Markera alla' }),
      ).toHaveCount(0)

      await specificationItemsPanel
        .getByRole('button', { name: 'Filtrera efter Krav-ID' })
        .click()
      await page.getByRole('textbox', { name: 'Krav-ID' }).fill('')
      await page.getByRole('textbox', { name: 'Krav-ID' }).press('Enter')
      await leftPackageBand
        .getByRole('button', {
          name: 'Ta bort PWT-MANUAL ersättningspaket från kravpaketsfiltret',
        })
        .click()
      await page.keyboard.press('Escape')
      await expect(leftPackageTrigger).toHaveAttribute('aria-expanded', 'false')
    })

    await test.step('cancel removal and inspect the expanded row actions', async () => {
      const selectedRequirement = page.getByRole('checkbox', {
        name: 'Markera PWT-SPEC-EDIT-SOURCE',
      })
      await selectedRequirement.check()
      await expect(specificationItemsPanel).toContainText('1 krav markerat')
      await page.getByRole('button', { name: 'Ta bort valda (1)' }).click()
      const removeDialog = page.getByRole('alertdialog', {
        name: 'Ta bort valda (1)',
      })
      await expect(removeDialog).toHaveCount(1)
      await expect(removeDialog).toContainText('PWT-SPEC-EDIT-SOURCE')
      await removeDialog.getByRole('button', { name: 'Avbryt' }).click()
      await expect(removeDialog).toHaveCount(0)
      await expect(selectedRequirement).toBeChecked()
      expect(removeRequests).toEqual([])

      await page.route('**/api/requirement-statuses', route =>
        route.fulfill({ status: 500, json: {} }),
      )
      await specificationItemsPanel
        .getByRole('button', { name: /^PWT-SPEC-EDIT-SOURCE\b/u })
        .click()
      const requestDeviationAction = specificationItemsPanel.getByRole(
        'button',
        { name: 'Begär ett avsteg' },
      )
      const removeFromSpecificationAction = specificationItemsPanel.getByRole(
        'button',
        { name: 'Ta bort krav' },
      )
      await expect(requestDeviationAction).toBeEnabled()
      await expect(removeFromSpecificationAction).toBeEnabled()
      await expect(specificationItemsPanel.getByRole('alert')).toHaveCount(0)
      await expect(
        specificationItemsPanel.getByRole('button', { name: 'Försök igen' }),
      ).toHaveCount(0)
      await removeFromSpecificationAction.click()
      const detailRemoveDialog = page.getByRole('alertdialog')
      await expect(detailRemoveDialog).toContainText('PWT-SPEC-EDIT-SOURCE')
      await detailRemoveDialog.getByRole('button', { name: 'Avbryt' }).click()
      await expect(detailRemoveDialog).toHaveCount(0)
      expect(removeRequests).toEqual([])
    })

    await test.step('confirm removal and refresh the left package catalog', async () => {
      await page.getByRole('button', { name: 'Ta bort valda (1)' }).click()
      await page
        .getByRole('alertdialog', { name: 'Ta bort valda (1)' })
        .getByRole('button', { name: 'Ta bort' })
        .click()

      await expect
        .poll(() => removeRequests)
        .toEqual([
          expect.objectContaining({
            itemRefs: expect.arrayContaining(['lib:920001']),
          }),
        ])
      await expect(
        specificationItemsPanel.getByRole('button', {
          name: /^PWT-SPEC-EDIT-SOURCE\b/u,
        }),
      ).toHaveCount(0)
      await expect(leftPackageBand).toContainText(
        'Det finns inga kravpaket att filtrera på',
      )
      await expect(
        leftPackageBand.getByRole('button', { name: 'Filtrera kravpaket' }),
      ).toBeDisabled()
    })

    await test.step('distinguish a failed catalog from an empty catalog', async () => {
      const reportRequirement = specificationItemsPanel.getByRole('checkbox', {
        name: 'Markera PWT-REPORT-A',
      })
      await reportRequirement.check()
      await page.getByRole('button', { name: 'Ta bort valda (1)' }).click()
      await page
        .getByRole('alertdialog', { name: 'Ta bort valda (1)' })
        .getByRole('button', { name: 'Ta bort' })
        .click()

      await expect.poll(() => removeRequests).toHaveLength(2)
      await expect(leftPackageBand).toHaveCount(1)
      await expect(leftPackageBand).toContainText(
        'Kravpaketen kunde inte läsas in.',
      )
      await expect(
        page.getByRole('status').filter({
          hasText: 'Det gick inte att läsa in kravpaket för kravunderlaget.',
        }),
      ).toContainText('Det gick inte att läsa in kravpaket för kravunderlaget.')
      await expect(
        specificationItemsPanel.getByRole('button', { name: /^KRAV0001\b/u }),
      ).toBeVisible()
    })

    await test.step('expose the package controls in English as well as Swedish', async () => {
      catalogState = 'loaded'
      await page.goto(`/en/specifications/${editSpecificationId}`, {
        waitUntil: 'domcontentloaded',
      })
      await expect(
        page.getByRole('tab', { name: 'RFI question list' }),
      ).toHaveCount(1)
      const englishItemsPanel = page.locator(
        '[data-specification-detail-list-panel="items"]',
      )
      const englishAvailablePanel = page.locator(
        '[data-specification-detail-list-panel="available"]',
      )
      await expect(
        englishItemsPanel.getByRole('group', {
          name: 'Requirements packages',
        }),
      ).toBeVisible()
      await expect(
        englishAvailablePanel.getByRole('button', {
          name: 'Filter requirements packages',
        }),
      ).toBeVisible()
      // Hydration can still be refreshing items after the package controls
      // appear. Finish those route handlers before Playwright closes the page.
      await page.unrouteAll({ behavior: 'wait' })
    })
  })

  test('SPEC-07: graduates a real specification-local requirement as a copy-only draft', async ({
    page,
    request,
  }) => {
    const description = `PWT SPEC-07 unikt krav ${Date.now()}.`
    const editedDescription = `${description} Redigerat.`

    const localRequirement =
      await test.step('create a specification-local requirement', async () => {
        await gotoSpecificationDetail(page, editSpecificationId)
        await page.getByRole('button', { name: 'Nytt unikt krav' }).click()
        const createDialog = page.getByRole('dialog').filter({
          hasText: 'Nytt unikt krav',
        })
        await createDialog
          .getByRole('textbox', { name: /Kravtext/u })
          .fill(description)
        await createDialog
          .getByRole('textbox', { name: /Acceptanskriterium/u })
          .fill('Verifiera i UI.')
        await createDialog
          .getByRole('checkbox', { name: 'Verifierbar' })
          .check()
        await createDialog
          .getByRole('textbox', { name: /Verifieringsmetod/u })
          .fill('Playwright-test.')

        const createResponsePromise = page.waitForResponse(response => {
          const url = new URL(response.url())
          return (
            response.request().method() === 'POST' &&
            url.pathname ===
              `/api/requirements-specifications/${editSpecificationId}/local-requirements`
          )
        })
        await createDialog.getByRole('button', { name: 'Spara' }).click()
        const createResponse = await createResponsePromise
        expect(createResponse.ok()).toBe(true)
        const created = (await createResponse.json()) as {
          localRequirement: { id: number; uniqueId: string }
        }
        const localRequirement = created.localRequirement
        const localRow = page.getByRole('button', {
          name: new RegExp(`^${localRequirement.uniqueId}\\b`, 'u'),
        })
        await expect(localRow).toBeVisible({ timeout: 30_000 })
        await localRow.click()
        return localRequirement
      })

    const editedLocalRequirement =
      await test.step('edit the specification-local requirement', async () => {
        const localDetailRow = page
          .getByRole('row')
          .filter({ hasText: 'Lyft till kravbiblioteket' })
        await localDetailRow.getByRole('button', { name: 'Redigera' }).click()

        const editDialog = page.getByRole('dialog', {
          name: 'Redigera unikt krav',
        })
        await editDialog
          .getByRole('textbox', { name: /Kravtext/u })
          .fill(editedDescription)
        const updateResponsePromise = page.waitForResponse(response => {
          const url = new URL(response.url())
          return (
            response.request().method() === 'PUT' &&
            url.pathname ===
              `/api/requirements-specifications/${editSpecificationId}/local-requirements/${localRequirement.id}`
          )
        })
        await editDialog.getByRole('button', { name: 'Spara' }).click()
        const updateResponse = await updateResponsePromise
        expect(updateResponse.ok()).toBe(true)
        const updated = (await updateResponse.json()) as {
          localRequirement: {
            id: number
            uniqueId: string
            description: string
          }
        }
        expect(updated.localRequirement).toMatchObject({
          uniqueId: localRequirement.uniqueId,
          description: editedDescription,
        })
        await expect(editDialog).toBeHidden()
        const currentRow = page
          .getByRole('row')
          .filter({ hasText: editedDescription })
        await expect(currentRow).toBeVisible()
        await currentRow
          .getByRole('button', {
            name: new RegExp(`^${localRequirement.uniqueId}\\b`, 'u'),
          })
          .click()
        return updated.localRequirement
      })

    const sourceBeforeGraduation = await request.get(
      `/api/requirements-specifications/${editSpecificationId}/local-requirements/${editedLocalRequirement.id}`,
    )
    expect(sourceBeforeGraduation.ok()).toBe(true)
    const sourceSnapshot = await sourceBeforeGraduation.json()

    const graduation =
      await test.step('graduate the requirement to the library', async () => {
        const localDetailRow = page
          .getByRole('row')
          .filter({ hasText: 'Lyft till kravbiblioteket' })
        await localDetailRow
          .getByRole('button', { name: 'Lyft till kravbiblioteket' })
          .click()
        const liftDialog = page.getByRole('dialog', {
          name: 'Lyft unikt krav',
        })
        await liftDialog
          .getByRole('combobox', { name: 'Kravområde' })
          .selectOption(String(rfiAreaId))

        const graduationResponsePromise = page.waitForResponse(response => {
          const url = new URL(response.url())
          return (
            response.request().method() === 'POST' &&
            url.pathname ===
              `/api/requirements-specifications/${editSpecificationId}/local-requirements/${editedLocalRequirement.id}/graduate`
          )
        })
        await liftDialog.getByRole('button', { name: 'Lyft' }).click()
        const graduationResponse = await graduationResponsePromise
        expect(graduationResponse.ok()).toBe(true)
        const graduation = (await graduationResponse.json()) as {
          detail: {
            uniqueId: string
            versions: Array<{ description: string; status: number }>
          }
          newRequirementVersionNumber: number
        }
        expect(graduation.detail.versions[0]).toMatchObject({
          description: editedDescription,
          status: 1,
        })
        return graduation
      })

    await test.step('verify source preservation and the graduated draft', async () => {
      const sourceResponse = await request.get(
        `/api/requirements-specifications/${editSpecificationId}/local-requirements/${editedLocalRequirement.id}`,
      )
      expect(sourceResponse.ok()).toBe(true)
      expect(await sourceResponse.json()).toEqual(sourceSnapshot)
      const agreementResponse = await request.get(
        `/api/requirements-specifications/${editSpecificationId}/agreement?itemRefs=local:${editedLocalRequirement.id}`,
      )
      expect(agreementResponse.ok()).toBe(true)
      expect(await agreementResponse.json()).toMatchObject({
        items: [
          expect.objectContaining({
            description: editedDescription,
            itemRef: `local:${editedLocalRequirement.id}`,
            uniqueId: localRequirement.uniqueId,
          }),
        ],
      })

      await page.goto(
        `/sv/requirements/${encodeURIComponent(graduation.detail.uniqueId)}/${graduation.newRequirementVersionNumber}`,
      )
      await expect(
        page.getByRole('heading', {
          level: 1,
          name: graduation.detail.uniqueId,
        }),
      ).toBeVisible()
      await expect(page.locator('main')).toContainText(editedDescription)
      await expect(page.locator('main')).toContainText('Utkast')
    })
  })

  test('SPEC-07B: reads graduation errors and recovers the available target areas', async ({
    page,
  }) => {
    const localRequirementPath = `**/api/requirements-specifications/${editSpecificationId}/local-requirements/920001`
    const catalogPath = `${localRequirementPath}/graduation-target-areas`
    const internalError = 'Private graduation database fixture detail'
    const timestamp = '2026-12-10T12:00:00.000Z'
    const sqlFailure = {
      code: 'sql_failure',
      error: internalError,
      timestamp,
    }
    await page.route(catalogPath, route =>
      route.fulfill({
        status: 500,
        json: { ...sqlFailure, correlationId: 'graduation-catalog-reference' },
      }),
    )

    await gotoSpecificationDetail(page, editSpecificationId)
    const localRow = page.getByRole('button', { name: /^KRAV0001\b/u })
    const actions = page.getByRole('group', { name: 'Åtgärder för kravet' })
    const graduate = actions.getByRole('button', {
      name: 'Lyft till kravbiblioteket',
    })

    await test.step('read the error when the target areas cannot load', async () => {
      await localRow.click()
      const alert = actions.getByRole('alert')
      await expect(alert).toContainText('Databasåtgärden kunde inte bekräftas')
      await expect(alert).toContainText('graduation-catalog-reference')
      await expect(alert).toContainText('sql_failure')
      await expect(alert).toContainText(timestamp)
      await expect(alert).not.toContainText(internalError)
      const icon = alert.locator('svg')
      await expect(icon).toBeVisible()
      await expect(icon).toHaveAttribute('aria-hidden', 'true')
      await expect(graduate).toHaveCount(0)
      await expect(
        actions.getByRole('button', { name: 'Redigera' }),
      ).toBeEnabled()
    })

    const dialog = page.getByRole('dialog', { name: 'Lyft unikt krav' })
    await test.step('reopen the detail after the catalog recovers', async () => {
      await page.unroute(catalogPath)
      await localRow.click()
      await expect(actions).toHaveCount(0)
      await localRow.click()
      await expect(graduate).toBeEnabled()
      await expect(actions.getByRole('alert')).toHaveCount(0)
      await graduate.click()
      await dialog
        .getByRole('combobox', { name: 'Kravområde' })
        .selectOption(String(rfiAreaId))
    })

    await test.step('read the write error in the open graduation dialog', async () => {
      await page.route(`${localRequirementPath}/graduate`, route =>
        route.fulfill({
          status: 500,
          json: { ...sqlFailure, correlationId: 'graduation-write-reference' },
        }),
      )
      await dialog.getByRole('button', { name: 'Lyft', exact: true }).click()
      const alert = dialog.getByRole('alert')
      await expect(alert).toContainText('Databasåtgärden kunde inte bekräftas')
      await expect(alert).toContainText('graduation-write-reference')
      await expect(alert).toContainText('sql_failure')
      await expect(alert).toContainText(timestamp)
      await expect(alert).not.toContainText(internalError)
      const icon = alert.locator('svg')
      await expect(icon).toBeVisible()
      await expect(icon).toHaveAttribute('aria-hidden', 'true')
      await expect(
        dialog.getByRole('combobox', { name: 'Kravområde' }),
      ).toHaveValue(String(rfiAreaId))
      await dialog.getByRole('button', { name: 'Avbryt' }).click()
      await expect(dialog).toHaveCount(0)
      await expect(actions.getByRole('alert')).toHaveCount(0)
      await expect(graduate).toBeEnabled()
    })
  })

  test('SPEC-09: creates, edits, and deletes needs references from the detail tab', async ({
    page,
  }) => {
    const requests: Array<{ body: unknown; method: string }> = []
    type NeedsReferenceFixture = {
      createdAt: string
      description: string | null
      id: number
      libraryItemCount: number
      linkedItemCount: number
      specificationLocalRequirementCount: number
      text: string
      updatedAt: string
    }
    let needsReferences: NeedsReferenceFixture[] = [
      {
        createdAt: '2026-04-24T09:00:00.000Z',
        description: null,
        id: 920001,
        libraryItemCount: 1,
        linkedItemCount: 2,
        specificationLocalRequirementCount: 1,
        text: 'PWT-MANUAL ursprungligt behov',
        updatedAt: '2026-04-24T09:00:00.000Z',
      },
      {
        createdAt: '2026-04-24T09:00:00.000Z',
        description: null,
        id: 920002,
        libraryItemCount: 0,
        linkedItemCount: 0,
        specificationLocalRequirementCount: 0,
        text: 'PWT-MANUAL ersättningsbehov',
        updatedAt: '2026-04-24T09:00:00.000Z',
      },
    ]
    await page.route(
      `**/api/requirements-specifications/${editSpecificationId}/needs-references`,
      async route => {
        const method = route.request().method()
        if (method === 'GET') {
          await route.fulfill({
            contentType: 'application/json',
            json: { needsReferences },
          })
          return
        }
        if (method !== 'GET') {
          const body = route.request().postDataJSON() as {
            description?: string | null
            id?: number
            text?: string
          }
          requests.push({ body, method })
          if (method === 'POST') {
            needsReferences = [
              ...needsReferences,
              {
                createdAt: '2026-04-24T09:00:00.000Z',
                description: body.description ?? null,
                id: 920099,
                libraryItemCount: 0,
                linkedItemCount: 0,
                specificationLocalRequirementCount: 0,
                text: body.text ?? '',
                updatedAt: '2026-04-24T09:00:00.000Z',
              },
            ]
          } else if (method === 'PATCH') {
            needsReferences = needsReferences.map(reference =>
              reference.id === body.id
                ? {
                    ...reference,
                    description: body.description ?? null,
                    text: body.text ?? reference.text,
                  }
                : reference,
            )
          } else if (method === 'DELETE') {
            needsReferences = needsReferences.filter(
              reference => reference.id !== body.id,
            )
          }
          await route.fulfill({
            contentType: 'application/json',
            json: {
              needsReference: {
                description: body.description ?? null,
                id: body.id ?? 920099,
                text: body.text ?? 'PWT SPEC-09 behov',
              },
              ok: true,
            },
            status: method === 'POST' ? 201 : 200,
          })
          return
        }
        await route.continue()
      },
    )
    const usageItem = (id: number, uniqueId: string, description: string) => ({
      area: { name: 'PWT-MANUAL Playwright manual cases' },
      deviationCount: 0,
      hasApprovedDeviation: false,
      hasPendingDeviation: false,
      id,
      isArchived: false,
      itemRef: `lib:${id}`,
      kind: 'library',
      needsReferenceId: 920001,
      specificationItemId: id,
      specificationItemStatusNameSv: 'Inkluderad',
      uniqueId,
      version: {
        description,
        status: 3,
        statusNameSv: 'Publicerad',
        typeNameSv: 'Verksamhetskrav',
        verifiable: true,
        versionNumber: 1,
      },
    })
    await page.route(
      `**/api/requirements-specifications/${editSpecificationId}/items?*`,
      async route => {
        const query = new URL(route.request().url()).searchParams
        if (query.get('needsReferenceIds') !== '920001') {
          await route.continue()
          return
        }
        const continuation = query.get('cursor') === 'usage-page-2'
        const item = continuation
          ? usageItem(
              920102,
              'PWT-NEEDS-USAGE-2',
              'PWT behovsanvändning från sida två.',
            )
          : usageItem(
              920101,
              'PWT-NEEDS-USAGE-1',
              'PWT behovsanvändning från sida ett.',
            )
        await route.fulfill({
          contentType: 'application/json',
          json: {
            items: [item],
            pagination: {
              count: 1,
              hasMore: !continuation,
              limit: 100,
              nextCursor: continuation ? null : 'usage-page-2',
            },
          },
        })
      },
    )

    await gotoSpecificationDetail(page, editSpecificationId)
    await openDetailTab(page, 'Behovsreferenser')
    const linkedNeedsReferenceRow = page
      .getByRole('row')
      .filter({ hasText: 'PWT-MANUAL ursprungligt behov' })
    await linkedNeedsReferenceRow
      .getByRole('button', {
        name: 'Visa krav kopplade till PWT-MANUAL ursprungligt behov',
      })
      .click()
    await expect(page.getByText('PWT-NEEDS-USAGE-1')).toBeVisible()
    await expect(page.getByText('PWT-NEEDS-USAGE-2')).toBeVisible()
    const newNeedsReferenceButton = page.getByRole('button', {
      name: 'Ny behovsreferens',
    })
    await expect(newNeedsReferenceButton).toBeVisible({ timeout: 30_000 })
    await newNeedsReferenceButton.click()

    const createDialog = page.getByRole('dialog', {
      name: 'Ny behovsreferens',
    })
    await expect(createDialog).toBeVisible({ timeout: 30_000 })
    await createDialog
      .getByRole('textbox', { name: 'Behovsreferens' })
      .fill('PWT SPEC-09 behov')
    await createDialog
      .getByRole('textbox', { name: 'Beskrivning' })
      .fill('PWT SPEC-09 beskrivning')
    await createDialog.getByRole('button', { name: 'Spara' }).click()
    await expect(createDialog).toBeHidden({ timeout: 30_000 })

    const createdRow = page
      .getByRole('row')
      .filter({ hasText: 'PWT SPEC-09 behov' })
    await expect(createdRow).toBeVisible({ timeout: 30_000 })
    await createdRow
      .getByRole('button', { name: 'Redigera behovsreferens' })
      .click()
    const editDialog = page.getByRole('dialog', {
      name: 'Redigera behovsreferens',
    })
    await expect(editDialog).toBeVisible({ timeout: 30_000 })
    await expect(
      editDialog.getByRole('textbox', { name: 'Behovsreferens' }),
    ).toBeEnabled({ timeout: 30_000 })
    await editDialog
      .getByRole('textbox', { name: 'Behovsreferens' })
      .fill('PWT SPEC-09 ändrat behov')
    await editDialog.getByRole('button', { name: 'Spara' }).click()

    const editedRow = page
      .getByRole('row')
      .filter({ hasText: 'PWT SPEC-09 ändrat behov' })
    await expect(editedRow).toBeVisible()
    await editedRow
      .getByRole('button', { name: 'Ta bort behovsreferens' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Ta bort behovsreferens' })
      .getByRole('button', { name: 'Ta bort' })
      .click()

    await expect
      .poll(() => requests)
      .toEqual([
        {
          body: {
            description: 'PWT SPEC-09 beskrivning',
            text: 'PWT SPEC-09 behov',
          },
          method: 'POST',
        },
        {
          body: expect.objectContaining({
            text: 'PWT SPEC-09 ändrat behov',
          }),
          method: 'PATCH',
        },
        {
          body: expect.objectContaining({
            id: 920099,
          }),
          method: 'DELETE',
        },
      ])
  })

  test('SPEC-10: generates procurement report and CSV exports for a procurement specification', async ({
    page,
    request,
  }) => {
    const downloadRequests = await mockReportDownloads(page)

    await gotoSpecificationDetail(page, specificationId)
    await clickMenuItem(page, 'Rapporter', 'Kravbilaga för upphandling')
    await expect
      .poll(() =>
        downloadRequests.some(url =>
          url.includes(
            `/sv/specifications/${specificationId}/reports/pdf/procurement`,
          ),
        ),
      )
      .toBe(true)

    const procurementReport = await getStructuredReport(
      request,
      specificationId,
      'procurement',
    )
    expect(procurementReport.orientation).toBe('portrait')
    expect(
      procurementReport.sections?.find(
        section => section.type === 'specification-cover',
      ),
    ).toMatchObject({
      specificationCode,
      variant: 'minimal',
    })
    const procurementTable = reportTable(procurementReport)
    expect(procurementTable.columns.map(column => column.key)).toEqual([
      'uniqueId',
      'description',
      'qualityCharacteristic',
      'normReferences',
    ])
    expect(procurementTable.rows.length).toBeGreaterThan(0)

    const procurementCsv = await getCsvExport(
      request,
      csvExportSpecificationId,
      'procurement',
    )
    const procurementLines = procurementCsv
      .replace(/^\uFEFF/u, '')
      .split('\r\n')
    expect(procurementLines).toHaveLength(206)
    expect(procurementLines[1]).toMatch(/^Inget avtal;;;PWT-TRACE-001;/u)
    expect(procurementLines.at(-1)).toMatch(/^Inget avtal;;;PWT-TRACE-205;/u)
    expect(procurementLines[0]).toBe(
      'Avtalsreferens;Avtalsdatum;Avtalsstatus;Krav-ID;Kravtext;Kvalitetsegenskap;Normreferenser;Norm-URI',
    )

    const fullCsv = await getCsvExport(
      request,
      csvExportSpecificationId,
      'full',
    )
    const fullLines = fullCsv.replace(/^\uFEFF/u, '').split('\r\n')
    expect(fullLines).toHaveLength(206)
    expect(fullLines[1]).toMatch(/^Inget avtal;;;PWT-TRACE-001;/u)
    expect(fullLines.at(-1)).toMatch(/^Inget avtal;;;PWT-TRACE-205;/u)
    expect(fullLines[0]).toMatch(/^Avtalsreferens;Avtalsdatum;Avtalsstatus;/u)
    expect(fullLines[0]).toContain(
      'Krav-ID;Kravtext;Kravområde;Kategori;Typ;Kvalitetsegenskap;Prioritet',
    )
    expect(fullLines[0]).toContain('Behovsreferens;Användningsstatus')

    await gotoSpecificationDetail(page, csvExportSpecificationId)
    const csvRoutePattern = `**/api/requirements-specifications/${csvExportSpecificationId}/exports?**`
    const csvBody =
      '\uFEFFAvtalsreferens;Avtalsdatum;Avtalsstatus;Krav-ID;Kravtext\r\nInget avtal;;;PWT-TRACE-001;PWT-MANUAL first\r\nInget avtal;;;PWT-TRACE-205;PWT-MANUAL last'

    await test.step('procurement export completion', async () => {
      const procurementRoute = await deferRoute(
        page,
        csvRoutePattern,
        async route => {
          await route.fulfill({
            body: csvBody,
            headers: {
              'Content-Disposition':
                'attachment; filename="fallback.csv"; filename*=UTF-8\'\'anbuds-export.csv',
              'Content-Length': String(Buffer.byteLength(csvBody)),
              'Content-Type': 'text/csv; charset=utf-8',
            },
            status: 200,
          })
        },
      )

      try {
        const downloadPromise = page.waitForEvent('download')
        await clickMenuItem(page, 'Exportera', 'Anbuds-CSV')
        await procurementRoute.requestStarted
        const progressDialog = page.getByRole('dialog', {
          name: 'Förbereder CSV-export …',
        })
        await expect(progressDialog).toBeVisible()
        await expect(
          progressDialog.getByRole('button', { name: 'Avbryt' }),
        ).toBeFocused()
        procurementRoute.fulfill()
        const download = await downloadPromise
        expect(download.suggestedFilename()).toBe('anbuds-export.csv')
        await expect(progressDialog).toHaveCount(0)
        await expect(
          page
            .locator(
              '[data-floating-action-menu-trigger="more-actions"]:visible',
            )
            .first(),
        ).toBeFocused()
        await expect(
          page.getByText('Filen är klar', { exact: true }),
        ).toBeVisible()
      } finally {
        await procurementRoute.cleanup()
      }
    })

    await test.step('full-export cancellation', async () => {
      let cancelledDownloadCount = 0
      page.on('download', () => {
        cancelledDownloadCount += 1
      })
      const fullRoute = await deferRoute(page, csvRoutePattern, async route => {
        await route.fulfill({
          body: csvBody,
          headers: {
            'Content-Disposition': 'attachment; filename="full.csv"',
            'Content-Type': 'text/csv; charset=utf-8',
          },
          status: 200,
        })
      })

      try {
        await clickMenuItem(page, 'Exportera', 'Full CSV-export')
        await fullRoute.requestStarted
        const progressDialog = page.getByRole('dialog', {
          name: 'Förbereder CSV-export …',
        })
        await progressDialog.getByRole('button', { name: 'Avbryt' }).click()
        await expect(progressDialog).toHaveCount(0)
        await expect(
          page
            .locator(
              '[data-floating-action-menu-trigger="more-actions"]:visible',
            )
            .first(),
        ).toBeFocused()
      } finally {
        await fullRoute.cleanup()
      }
      expect(cancelledDownloadCount).toBe(0)
    })

    await test.step('limit-failure error handling', async () => {
      const limitFailure = async (route: Route) => {
        await route.fulfill({
          body: JSON.stringify({
            code: 'output_limit_exceeded',
            details: { limit: 100, limitKind: 'items', output: 'csv' },
            error: 'raw requirement identifiers must not be displayed',
          }),
          contentType: 'application/json',
          status: 422,
        })
      }
      await page.route(csvRoutePattern, limitFailure)
      try {
        await clickMenuItem(page, 'Exportera', 'Full CSV-export')
        const errorDialog = page.getByRole('alertdialog', {
          name: 'Nedladdningen misslyckades',
        })
        await expect(errorDialog).toContainText(
          'CSV-exporten innehåller fler än den tillåtna gränsen på 100 CSV-rader.',
        )
        await expect(errorDialog).not.toContainText(
          'raw requirement identifiers',
        )
        await errorDialog.getByRole('button', { name: 'Stäng' }).click()
        await expect(
          page
            .locator(
              '[data-floating-action-menu-trigger="more-actions"]:visible',
            )
            .first(),
        ).toBeFocused()
      } finally {
        await page.unroute(csvRoutePattern, limitFailure)
      }
    })
  })

  test('SPEC-17: imports reviewed JSON as specification-local requirements', async ({
    page,
  }) => {
    const importedDescription =
      'Playwright importerat lokalt krav ska kunna granskas.'
    const importPayload = {
      proposedNormReferences: [
        {
          issuer: 'Socialstyrelsen',
          key: 'LOCAL-NORM-1',
          name: 'Lokal importreferens',
          normReferenceId: 'LOCAL-NORM-1',
          reference: '1 kap. 1 §',
          type: 'Föreskrift',
          uri: 'https://example.test/local-norm',
          version: '2026',
        },
      ],
      requirements: [
        {
          description: importedDescription,
          proposedNormReferenceKeys: ['LOCAL-NORM-1'],
          requirementPackageNames: ['Ignorerat kravpaket'],
          verifiable: true,
          typeId: 1,
        },
      ],
      schemaVersion: 'requirement-import.v4',
    }
    const previewRequests: unknown[] = []
    const executeRequests: unknown[] = []

    await page.route(
      '**/api/specification-local-requirements/import/preview',
      async route => {
        previewRequests.push(route.request().postDataJSON())
        await route.fulfill({
          contentType: 'application/json',
          json: {
            previewToken: 'spec-local-import-preview-token',
            proposals: [
              {
                issuer: 'Socialstyrelsen',
                key: 'LOCAL-NORM-1',
                name: 'Lokal importreferens',
                normReferenceId: 'LOCAL-NORM-1',
                reference: '1 kap. 1 §',
                referencedCount: 1,
                resolvedNormReferenceDbId: 1,
                type: 'Föreskrift',
                uri: 'https://example.test/local-norm',
                version: '2026',
                warnings: [],
              },
            ],
            rows: [
              {
                errors: [
                  {
                    code: 'import_verification_method_required',
                    field: 'verificationMethod',
                    level: 'error',
                    message:
                      'Verification method is required when verifiable is true.',
                  },
                ],
                infos: [
                  {
                    code: 'import_requirement_packages_ignored_for_specification_local',
                    field: 'requirementPackageNames',
                    level: 'info',
                    message:
                      'Requirement packages in the import file are not used for specification-local requirements.',
                  },
                ],
                labels: {
                  category: null,
                  priorityLevel: null,
                  qualityCharacteristic: null,
                  type: 'Funktionellt',
                },
                proposedNormReferenceKeys: ['LOCAL-NORM-1'],
                reviewRowId: 'local-import-row-1',
                selected: true,
                sourceIndex: 0,
                values: {
                  acceptanceCriteria: null,
                  categoryId: null,
                  description: importedDescription,
                  needsReferenceId: null,
                  normReferenceIds: [1],
                  priorityLevelId: null,
                  qualityCharacteristicId: null,
                  requirementPackageIds: [],
                  verifiable: true,
                  typeId: 1,
                  verificationMethod: null,
                },
                warnings: [],
              },
            ],
            summary: { errorCount: 1, rowCount: 1, warningCount: 0 },
          },
          status: 200,
        })
      },
    )
    await page.route(
      '**/api/specification-local-requirements/import/execute',
      async route => {
        executeRequests.push(route.request().postDataJSON())
        await route.fulfill({
          contentType: 'application/json',
          json: {
            createdRows: [
              {
                acceptanceCriteria: null,
                categoryName: null,
                createdDatabaseId: 920099,
                createdVisibleId: 'KRAV0099',
                description: importedDescription,
                importMode: 'specification-local',
                needsReferenceId: 1,
                normReferences: ['LOCAL-NORM-1 - Lokal importreferens'],
                priorityLevelName: null,
                qualityCharacteristicName: null,
                requirementPackageNames: [],
                verifiable: true,
                sourceIndex: 0,
                targetAreaId: null,
                targetSpecificationId: 920001,
                typeName: 'Funktionellt',
                verificationMethod: 'Dokumentgranskning',
              },
            ],
            summary: { createdCount: 1 },
          },
          status: 200,
        })
      },
    )

    await gotoSpecificationDetail(page, editSpecificationId)
    const moreActionsTrigger = page
      .locator('[data-floating-action-menu-trigger="more-actions"]:visible')
      .first()
    await clickMenuItem(page, 'Fler åtgärder', 'Importera unika krav')

    const dialog = page.getByRole('dialog', {
      name: /Importera lokala krav för/,
    })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator(':focus')).toHaveCount(1)
    await expect(dialog.getByLabel('Kravområde')).toHaveCount(0)
    await expect(
      dialog.getByRole('button', { name: 'Förhandsgranska krav' }),
    ).toBeDisabled()

    await dialog.getByRole('button', { name: 'Stäng' }).click()
    await expect(dialog).toBeHidden()
    await expect(moreActionsTrigger).toBeFocused()
    await clickMenuItem(page, 'Fler åtgärder', 'Importera unika krav')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByLabel('Import-JSON')).toHaveValue('')

    await test.step('keep edited local requirements when file selection exceeds the limit', async () => {
      const editor = dialog.getByLabel('Import-JSON')
      const edited = JSON.stringify(importPayload, null, 2)
      await editor.fill(edited)
      const upload = dialog.getByRole('button', { name: /Släpp en JSON-fil/ })
      await upload.focus()
      const choosing = page.waitForEvent('filechooser')
      await upload.press('Enter')
      await (await choosing).setFiles({
        name: 'oversized.json',
        mimeType: 'application/json',
        buffer: Buffer.alloc(8 * 1024 * 1024 + 1),
      })
      await expect(dialog.getByRole('alert')).toContainText(
        'Innehållet överstiger 8 MiB',
      )
      await expect(upload).toBeFocused()
      await expect(editor).toHaveValue(edited)
    })
    await dialog.getByRole('button', { name: 'Förhandsgranska krav' }).click()

    await expect(page.getByLabel(/Import-JSON/)).toHaveCount(0)
    await expect(dialog.getByRole('tab', { name: /Krav 1/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await expect(
      dialog.getByRole('tab', { name: /Föreslagna normreferenser 1/ }),
    ).toHaveCount(1)
    await dialog
      .getByRole('button', { exact: true, name: 'Expandera rad #1' })
      .click()
    await expect(
      dialog.getByText('Kravpaket i importfilen används inte'),
    ).toBeVisible()
    await dialog.getByLabel('Behovsreferens').selectOption({ index: 1 })
    await dialog.getByLabel('Verifieringsmetod').fill('Dokumentgranskning')
    await expect(
      dialog.getByRole('button', { name: 'Importera valda' }),
    ).toBeEnabled()
    const candidateDownloadPromise = page.waitForEvent('download')
    await dialog
      .getByRole('button', { name: 'Ladda ner valda kandidater' })
      .click()
    const candidateDownload = await candidateDownloadPromise
    const candidatePath = await candidateDownload.path()
    if (!candidatePath) throw new Error('Candidate download has no local path')
    const candidatePayload = requirementsImportPayloadSchema.parse(
      JSON.parse(await readFile(candidatePath, 'utf8')),
    )
    expect(candidatePayload.requirements).toEqual([
      expect.objectContaining({
        description: importedDescription,
        verificationMethod: 'Dokumentgranskning',
        needsReferenceId: expect.any(Number),
        normReferenceIds: [expect.any(String)],
      }),
    ])
    await expect(dialog.getByLabel('Verifieringsmetod')).toHaveValue(
      'Dokumentgranskning',
    )
    await dialog.getByRole('button', { name: 'Importera valda' }).click()

    await expect.poll(() => previewRequests.length).toBe(1)
    expect(previewRequests[0]).toMatchObject({
      locale: 'sv',
      payload: importPayload,
      specificationId: editSpecificationId,
    })
    await expect.poll(() => executeRequests.length).toBe(1)
    expect(executeRequests[0]).toMatchObject({
      locale: 'sv',
      previewToken: 'spec-local-import-preview-token',
      rows: [
        expect.objectContaining({
          description: importedDescription,
          needsReferenceId: expect.any(Number),
          normReferenceIds: [1],
          reviewRowId: 'local-import-row-1',
          sourceIndex: 0,
          verificationMethod: 'Dokumentgranskning',
        }),
      ],
      specificationId: editSpecificationId,
    })
    await expect(page.getByText(/Importerade rader: 1/)).toBeVisible()
    await expect(dialog.getByRole('status')).toHaveText('Importerade rader: 1')

    const refreshedSpecificationItems = page.waitForRequest(request => {
      const url = new URL(request.url())
      return (
        request.method() === 'GET' &&
        url.pathname ===
          `/api/requirements-specifications/${editSpecificationId}/items`
      )
    })
    await dialog.getByRole('button', { name: 'Stäng' }).click()
    await refreshedSpecificationItems
    await expect(dialog).toBeHidden()
    await expect(moreActionsTrigger).toBeFocused()
  })

  test('SPEC-106: downloads the AI request template and reference data file for the kravunderlag', async ({
    page,
  }) => {
    const templateFileName = 'kravimport-ai-anropsmall-kravunderlag.md'
    const referenceDataFileName = `kravimport-referensdata-kravunderlag-${editSpecificationId}.json`

    await gotoSpecificationDetail(page, editSpecificationId)
    await clickMenuItem(page, 'Fler åtgärder', 'Importera unika krav')
    const dialog = page.getByRole('dialog', {
      name: /Importera lokala krav för/,
    })
    await expect(dialog).toBeVisible()
    const support = dialog.getByRole('complementary', {
      name: 'Låt en extern AI ta fram krav',
    })
    const templateButton = support.getByRole('button', {
      name: 'AI-anropsmall',
    })
    const referenceDataButton = support.getByRole('button', {
      name: 'Referensdatafil',
    })

    await test.step('show both file names for the kravunderlag', async () => {
      await expect(support).toContainText(
        'Referensdatafilen speglar kravunderlaget just nu.',
      )
      await expect(templateButton).toBeEnabled()
      await expect(templateButton).toHaveAccessibleDescription(templateFileName)
      await expect(referenceDataButton).toBeEnabled()
      await expect(referenceDataButton).toHaveAccessibleDescription(
        referenceDataFileName,
      )
    })

    await test.step('download the AI request template', async () => {
      const downloading = page.waitForEvent('download')
      await templateButton.click()
      const download = await downloading
      expect(download.suggestedFilename()).toBe(templateFileName)
      const path = await download.path()
      if (!path) throw new Error('Template download has no local path')
      const bytes = await readFile(path)
      expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
      const template = bytes.subarray(3).toString('utf8')
      const lines = template.replace(/\n$/u, '').split('\n')
      expect(lines[0]).toBe(
        '===== BÖRJAN PÅ AI-ANROPSMALL FÖR KRAVIMPORT =====',
      )
      expect(lines.at(-1)).toBe('===== SLUT PÅ AI-ANROPSMALL =====')
      expect(template).toContain(`\`${REQUIREMENTS_IMPORT_SCHEMA_VERSION}\``)
      expect(template).toContain('`requirements_specification` (kravunderlag)')
      expect(template).toContain('`needsReferences[].id`')
      expect(template.match(/```json\n/gu)).toHaveLength(1)
      expect(template).not.toContain('## Referensdata')
    })

    await test.step('download the reference data file with the kravunderlag id and name', async () => {
      const downloading = page.waitForEvent('download')
      await referenceDataButton.click()
      const download = await downloading
      expect(download.suggestedFilename()).toBe(referenceDataFileName)
      const path = await download.path()
      if (!path) throw new Error('Reference data download has no local path')
      const text = await readFile(path, 'utf8')
      expect(text.startsWith('{')).toBe(true)
      expect(text).not.toContain('\n')
      const file = JSON.parse(text) as {
        destination: { id: number; kind: string; name: string }
        referenceData: Record<string, unknown>
      }
      expect(file).toMatchObject({
        destination: {
          id: editSpecificationId,
          kind: 'requirements_specification',
        },
        locale: 'sv',
        schemaVersion: REQUIREMENTS_IMPORT_SCHEMA_VERSION,
      })
      expect(Object.keys(file.destination)).toEqual(['kind', 'id', 'name'])
      expect(file.destination.name).not.toBe('')
      await expect(dialog).toHaveAccessibleName(
        `Importera lokala krav för ${file.destination.name}`,
      )
      expect(Object.keys(file.referenceData).sort()).toEqual([
        'categories',
        'needsReferences',
        'normReferences',
        'priorityLevels',
        'requirementPackages',
        'types',
      ])
    })

    await expect(dialog.getByRole('alert')).toHaveCount(0)
  })

  // cSpell:ignore relocks
  test('SPEC-15: saves RFI evidence and confirms a changed version with preserved history', async ({
    page,
    request,
  }, testInfo) => {
    const questionText = `PWT SPEC-15 fråga ${Date.now()}`
    let createdQuestion: {
      id: number
      questionCode: string
    } | null = null
    const specificationResponsibleRequest = await newRoleContext(
      testInfo,
      'specificationResponsible',
    )

    try {
      const createResponse = await request.post('/api/rfi-questions', {
        data: {
          areaId: rfiAreaId,
          expectedAnswerFormat: 'PWT SPEC-15 fritext.',
          helpText: 'PWT SPEC-15 skapar en ny version för låst RFI-lista.',
          questionText,
        },
        timeout: 30_000,
      })
      await expectApiResponseOk(createResponse, 'create SPEC-15 RFI question')
      createdQuestion = (await createResponse.json()) as {
        id: number
        questionCode: string
      }

      const { questionCode } = createdQuestion
      const expectAssessmentExports = async (
        state: 'Bekräftad' | 'Väntar på bekräftelse',
        currentVersion: number,
      ) => {
        await test.step(`check CSV and PDF exports: ${state}`, async () => {
          const csvResponse = await specificationResponsibleRequest.get(
            `/api/requirements-specifications/${rfiSpecificationId}/rfi-list/export?format=csv&locale=sv`,
          )
          await expectApiResponseOk(csvResponse, 'export RFI assessment CSV')
          const [header, ...rows] = (await csvResponse.text()).split('\r\n')
          const columns = header.replace(/^\uFEFF/u, '').split(';')
          const questionRows = rows
            .filter(row => row.startsWith(`${questionCode};`))
            .map(row =>
              Object.fromEntries(
                row.split(';').map((value, index) => [columns[index], value]),
              ),
            )
          expect(questionRows).toEqual([
            expect.objectContaining({
              Posttyp: 'Aktuell fråga',
              Version: String(currentVersion),
              Relevans: currentVersion === 1 ? 'Inte relevant' : 'Ej bedömd',
              Bedömningsläge: state,
              'Bedömd version': '1',
              Bedömningsutfall: 'Inte relevant',
              Relevansmotivering: 'Driften omfattas av befintligt avtal',
              Dokumenthänvisning: 'Driftavtal 2026-14, avsnitt 3',
              Dokumentlänk: 'https://example.org/agreement',
            }),
            expect.objectContaining({
              Posttyp: 'Bedömningshistorik',
              Version: '1',
              Relevans: '',
              Bedömningsläge: 'Bedömningshistorik',
              'Bedömd version': '1',
              Bedömningsutfall: 'Inte relevant',
              Relevansmotivering: 'Driften omfattas av befintligt avtal',
            }),
          ])

          const pdfResponse = await specificationResponsibleRequest.get(
            `/api/requirements-specifications/${rfiSpecificationId}/rfi-list/export?format=pdf&locale=sv`,
          )
          await expectApiResponseOk(pdfResponse, 'export RFI assessment PDF')
          const { text } = await extractText(
            new Uint8Array(await pdfResponse.body()),
            { mergePages: true },
          )
          const normalizedText = text.replace(/\s+/gu, ' ')
          const historyStart = normalizedText.indexOf('Bedömningshistorik')
          expect(historyStart).toBeGreaterThan(0)
          const currentQuestions = normalizedText.slice(0, historyStart)
          const history = normalizedText.slice(historyStart)
          expect(currentQuestions).toContain(
            `${questionCode} v${currentVersion}`,
          )
          const questionPdf = currentQuestions
            .slice(
              currentQuestions.indexOf(`${questionCode} v${currentVersion}`),
            )
            .split('Önskat svarsformat')[0]
          expect(questionPdf).toContain(`Bedömningsläge ${state}`)
          expect(questionPdf).toContain('Bedömd version 1')
          expect(questionPdf).toContain('Bedömningsutfall Inte relevant')
          expect(questionPdf).toContain('Driftavtal 2026-14, avsnitt 3')
          expect(history).toContain(`${questionCode} v1`)
          expect(history).toContain('Driften omfattas av befintligt avtal')
        })
      }

      const resetResponse = await specificationResponsibleRequest.post(
        `/api/requirements-specifications/${rfiSpecificationId}/rfi-list/unlock`,
        { timeout: 30_000 },
      )
      await expectSpec15RfiMutationOk(resetResponse, {
        createdQuestion,
        label: 'reset SPEC-15 RFI list',
        operation: 'unlock',
        questionText,
        request: specificationResponsibleRequest,
        specificationCode: rfiSpecificationCode,
        specificationId: rfiSpecificationId,
        testInfo,
      })

      await gotoSpecificationDetail(page, rfiSpecificationId)
      await openDetailTab(page, 'RFI-frågelista')
      const initialLockSwitch = page.getByRole('switch', { name: 'Låst' })
      await expect(initialLockSwitch).not.toBeChecked()
      await expect(
        page.locator('article').filter({
          hasText: questionCode,
        }),
      ).toContainText(questionText, { timeout: 30_000 })

      const lockResponse = await specificationResponsibleRequest.post(
        `/api/requirements-specifications/${rfiSpecificationId}/rfi-list/lock`,
        { timeout: 30_000 },
      )
      await expectSpec15RfiMutationOk(lockResponse, {
        createdQuestion,
        label: 'lock SPEC-15 RFI list',
        operation: 'lock',
        questionText,
        request: specificationResponsibleRequest,
        specificationCode: rfiSpecificationCode,
        specificationId: rfiSpecificationId,
        testInfo,
      })
      await gotoSpecificationDetail(page, rfiSpecificationId)
      await openDetailTab(page, 'RFI-frågelista')
      await expect(page.getByRole('switch', { name: 'Låst' })).toBeChecked()

      const assessmentRow = page
        .locator('article')
        .filter({ hasText: questionCode })
      await test.step('save the initial assessment and reload its evidence', async () => {
        await assessmentRow
          .getByRole('radio', { name: 'Inte relevant', exact: true })
          .check()
        await assessmentRow
          .getByRole('textbox', {
            name: 'Relevansmotivering (frivillig)',
            exact: true,
          })
          .fill('Driften omfattas av befintligt avtal')
        await assessmentRow
          .getByRole('textbox', {
            name: 'Dokumenthänvisning (frivillig)',
            exact: true,
          })
          .fill('Driftavtal 2026-14, avsnitt 3')
        await assessmentRow
          .getByRole('textbox', {
            name: 'Dokumentlänk (frivillig)',
            exact: true,
          })
          .fill('https://example.org/agreement')
        await assessmentRow
          .getByRole('button', { name: 'Spara bedömning', exact: true })
          .click()
        await expect(assessmentRow.getByRole('status')).toContainText(
          'Bekräftad bedömning',
        )
        await page.reload()
        await expect(
          assessmentRow.getByRole('textbox', {
            name: 'Relevansmotivering (frivillig)',
            exact: true,
          }),
        ).toHaveValue('Driften omfattas av befintligt avtal')
        await expect(
          assessmentRow.getByRole('link', {
            name: 'https://example.org/agreement',
            exact: true,
          }),
        ).toHaveAttribute('href', 'https://example.org/agreement')
      })
      await expectAssessmentExports('Bekräftad', 1)

      const staleQuestion = page.locator('article').filter({
        hasText: questionCode,
      })

      await test.step('check stale versions and lock the updated question', async () => {
        await page.goto('/sv/requirements/stewardship?tab=information-requests')
        await expect(
          page.getByRole('heading', { level: 1, name: 'RFI-frågor' }),
        ).toBeVisible()
        const stewardshipRow = page
          .locator('li')
          .filter({ hasText: questionCode })
        await expect(stewardshipRow).toContainText(questionText, {
          timeout: 30_000,
        })
        await stewardshipRow
          .getByRole('button', {
            name: `Redigera RFI-fråga: ${questionCode}`,
          })
          .click()
        const editDialog = page.getByRole('dialog', {
          name: 'Redigera RFI-fråga',
        })
        await editDialog
          .getByRole('textbox', { name: 'Frågetext' })
          .fill(`${questionText} uppdaterad`)
        await editDialog
          .getByRole('button', { name: 'Spara RFI-fråga' })
          .click()
        await expect(editDialog).toBeHidden({ timeout: 30_000 })
        await expect(stewardshipRow).toContainText('v2', { timeout: 30_000 })

        await gotoSpecificationDetail(page, rfiSpecificationId)
        await openDetailTab(page, 'RFI-frågelista')

        await expect(staleQuestion.getByRole('status')).toContainText(
          'Bekräftad bedömning',
        )
        await expect(
          staleQuestion.getByRole('textbox', {
            name: 'Relevansmotivering (frivillig)',
            exact: true,
          }),
        ).toHaveValue('Driften omfattas av befintligt avtal')
        const staleLockSwitch = page.getByRole('switch', { name: 'Låst' })
        await expect(staleLockSwitch).toBeChecked()
        await staleLockSwitch.click()
        await expect(staleLockSwitch).not.toBeChecked()
        await expect(staleQuestion).toContainText('Nyare version finns', {
          timeout: 30_000,
        })
        await expect(staleQuestion).toContainText(`${questionText} uppdaterad`)
        await expect(
          staleQuestion.getByText('Nyare version finns'),
        ).toHaveCount(1)
        await staleLockSwitch.click()
        await expect(staleLockSwitch).toBeChecked()
        await expect(
          staleQuestion.getByText('Nyare version finns'),
        ).toHaveCount(0)
        await expect(staleQuestion.getByRole('status')).toContainText(
          'Bekräfta eller ändra den tidigare bedömningen',
        )
        await expect(
          staleQuestion.getByRole('link', {
            name: 'https://example.org/agreement',
            exact: true,
          }),
        ).toHaveAttribute('href', 'https://example.org/agreement')
      })
      await expectAssessmentExports('Väntar på bekräftelse', 2)
      await test.step('confirm the assessment for the new version', async () => {
        await expect(
          staleQuestion.getByRole('textbox', {
            name: 'Relevansmotivering (frivillig)',
            exact: true,
          }),
        ).toHaveValue('Driften omfattas av befintligt avtal')
        await staleQuestion
          .getByRole('button', { name: 'Bekräfta bedömning för denna version' })
          .click()
        await expect(staleQuestion.getByRole('status')).toContainText(
          'Bekräftad bedömning',
        )
      })
      await test.step('reassess with empty optional evidence', async () => {
        await staleQuestion
          .getByRole('radio', { name: 'Relevant', exact: true })
          .check()
        await staleQuestion
          .getByRole('textbox', {
            name: 'Relevansmotivering (frivillig)',
            exact: true,
          })
          .fill('')
        await staleQuestion
          .getByRole('textbox', {
            name: 'Dokumenthänvisning (frivillig)',
            exact: true,
          })
          .fill('')
        await staleQuestion
          .getByRole('textbox', {
            name: 'Dokumentlänk (frivillig)',
            exact: true,
          })
          .fill('')
        await staleQuestion
          .getByRole('button', { name: 'Spara bedömning', exact: true })
          .click()
        await expect(staleQuestion.getByRole('status')).toContainText(
          'Bekräftad bedömning',
        )
        await page.reload()
        await expect(
          staleQuestion.getByRole('radio', { name: 'Relevant', exact: true }),
        ).toBeChecked()
      })
      await test.step('check preserved assessment history', async () => {
        const history = page.locator('details').filter({
          has: page.locator('summary', { hasText: 'Bedömningshistorik' }),
        })
        await history.locator('summary').click()
        await expect(history).toContainText(
          'Driften omfattas av befintligt avtal',
        )
        await expect(history).toContainText(questionCode)
        const documentLinks = history
          .getByRole('listitem')
          .filter({ hasText: questionCode })
          .getByRole('link', {
            name: 'https://example.org/agreement',
            exact: true,
          })
        await expect(documentLinks).toHaveCount(2)
        for (const link of await documentLinks.all()) {
          await expect(link).toHaveAttribute(
            'href',
            'https://example.org/agreement',
          )
          await expect(link).toHaveAttribute('target', '_blank')
          await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
        }
      })
    } finally {
      const cleanupResponse = await specificationResponsibleRequest
        .post(
          `/api/requirements-specifications/${rfiSpecificationId}/rfi-list/unlock`,
          { timeout: 30_000 },
        )
        .catch(async error => {
          await testInfo.attach('cleanup SPEC-15 RFI list request error', {
            body: JSON.stringify(
              {
                createdQuestion,
                error: error instanceof Error ? error.message : String(error),
                label: 'cleanup SPEC-15 RFI list',
                questionText,
                timestamp: new Date().toISOString(),
              },
              null,
              2,
            ),
            contentType: 'application/json',
          })
          return null
        })
      if (cleanupResponse && !cleanupResponse.ok()) {
        await attachSpec15RfiMutationDiagnostics(cleanupResponse, {
          createdQuestion,
          label: 'cleanup SPEC-15 RFI list',
          operation: 'unlock',
          questionText,
          request: specificationResponsibleRequest,
          specificationCode: rfiSpecificationCode,
          specificationId: rfiSpecificationId,
          testInfo,
        })
      }
      await specificationResponsibleRequest.dispose()
      if (createdQuestion) {
        await request
          .delete(`/api/rfi-questions/${createdQuestion.id}`, {
            timeout: 30_000,
          })
          .catch(() => undefined)
      }
    }
  })

  test('SPEC-16: creates RFI question and area suggestions from the RFI list', async ({
    page,
  }) => {
    const rfiMock = await mockRfiList(page)
    const createRequests: unknown[] = []
    await page.route('**/api/rfi-question-suggestions', async route => {
      const body = route.request().postDataJSON() as {
        areaId: number
        content: string
        rfiQuestionId: number | null
        specificationId: number
      }
      createRequests.push(body)
      const suggestion = {
        areaId: body.areaId,
        content: body.content,
        id: 920100 + createRequests.length,
        isReviewRequested: false,
        resolution: null,
        rfiQuestionId: body.rfiQuestionId,
        specificationId: body.specificationId,
      }
      rfiMock.addSuggestion(suggestion)
      await route.fulfill({
        contentType: 'application/json',
        json: { suggestion },
        status: 201,
      })
    })

    await gotoSpecificationDetail(page, rfiSpecificationId)
    await openDetailTab(page, 'RFI-frågelista')

    await page
      .getByRole('button', {
        name: 'Skicka RFI-frågeförslag för PWM-RFI001',
      })
      .click()
    let dialog = page.getByRole('dialog', {
      name: 'Skicka RFI-frågeförslag',
    })
    await expect(dialog).toContainText('PWM-RFI001')
    await expect(dialog).toContainText(
      'Förslaget skickas till kravområdesansvariga för PWT-MANUAL Playwright manual cases.',
    )
    await dialog
      .getByRole('textbox', { name: /Förslag/u })
      .fill('PWT SPEC-16 frågeförslag')
    await dialog
      .getByRole('button', { name: 'Skicka RFI-frågeförslag' })
      .click()
    await expect(
      page.getByText('RFI-frågeförslaget har skickats.'),
    ).toHaveCount(1)
    await expect(
      page.getByRole('button', {
        name: 'Visa 1 RFI-frågeförslag för PWM-RFI001',
      }),
    ).toBeVisible()

    await page
      .getByRole('button', {
        name: 'Skicka RFI-frågeförslag för kravområdet PWT-MANUAL Playwright manual cases',
      })
      .click()
    dialog = page.getByRole('dialog', {
      name: 'Skicka RFI-frågeförslag',
    })
    await expect(dialog).toContainText('kravområdet')
    await expect(dialog).toContainText(
      'Förslaget skickas till kravområdesansvariga för PWT-MANUAL Playwright manual cases.',
    )
    await dialog
      .getByRole('textbox', { name: /Förslag/u })
      .fill('PWT SPEC-16 områdesförslag')
    await dialog
      .getByRole('button', { name: 'Skicka RFI-frågeförslag' })
      .click()
    await expect(
      page.getByRole('button', {
        name: 'Visa 1 RFI-frågeförslag för kravområdet PWT-MANUAL Playwright manual cases',
      }),
    ).toBeVisible()

    await expect
      .poll(() => createRequests)
      .toEqual([
        {
          areaId: rfiAreaId,
          content: 'PWT SPEC-16 frågeförslag',
          rfiQuestionId: rfiPrimaryQuestionId,
          specificationId: rfiSpecificationId,
        },
        {
          areaId: rfiAreaId,
          content: 'PWT SPEC-16 områdesförslag',
          rfiQuestionId: null,
          specificationId: rfiSpecificationId,
        },
      ])
  })

  test('SPEC-16a: views and deletes RFI suggestions from the specification RFI list', async ({
    page,
  }) => {
    const rfiMock = await mockRfiList(page, {
      suggestions: [
        ...seededRfiSuggestions(),
        {
          areaId: rfiAreaId,
          content: 'PWT-MANUAL RFI-förslag i granskning.',
          id: 920005,
          isReviewRequested: true,
          resolution: null,
          rfiQuestionId: rfiPrimaryQuestionId,
          specificationId: rfiSpecificationId,
        },
        {
          areaId: rfiAreaId,
          content: 'PWT-MANUAL samtidigt granskat RFI-förslag.',
          id: 920006,
          isReviewRequested: false,
          resolution: null,
          rfiQuestionId: rfiPrimaryQuestionId,
          specificationId: rfiSpecificationId,
        },
      ],
    })
    const deleteRequests: number[] = []
    await page.route('**/api/rfi-question-suggestions/920001', async route => {
      deleteRequests.push(920001)
      rfiMock.deleteSuggestion(920001)
      await route.fulfill({
        contentType: 'application/json',
        json: { ok: true },
      })
    })
    await page.route('**/api/rfi-question-suggestions/920006', async route => {
      rfiMock.requestSuggestionReview(920006)
      await route.fulfill({
        contentType: 'application/json',
        json: {
          code: 'conflict',
          details: { reason: 'rfi_question_suggestion_not_draft' },
          error: 'Only a draft RFI question suggestion can be deleted',
        },
        status: 409,
      })
    })

    await gotoSpecificationDetail(page, rfiSpecificationId)
    await openDetailTab(page, 'RFI-frågelista')

    await page
      .getByRole('button', {
        name: 'Visa 1 RFI-frågeförslag för kravområdet PWT-MANUAL Playwright manual cases',
      })
      .click()
    let suggestionsDialog = page.getByRole('dialog', {
      name: 'RFI-frågeförslag',
    })
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL öppet områdesförslag.',
    )
    await suggestionsDialog.getByRole('button', { name: 'Stäng' }).click()

    await page
      .getByRole('button', {
        name: 'Visa 4 RFI-frågeförslag för PWM-RFI001',
      })
      .click()
    suggestionsDialog = page.getByRole('dialog', {
      name: 'RFI-frågeförslag',
    })
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL öppet frågeförslag.',
    )
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL hanterat RFI-förslag.',
    )
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL RFI-förslag i granskning.',
    )
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL samtidigt granskat RFI-förslag.',
    )
    const openSuggestion = suggestionsDialog
      .locator('li')
      .filter({ hasText: 'PWT-MANUAL öppet frågeförslag.' })
    const inReviewSuggestion = suggestionsDialog
      .locator('li')
      .filter({ hasText: 'PWT-MANUAL RFI-förslag i granskning.' })
    const handledSuggestion = suggestionsDialog
      .locator('li')
      .filter({ hasText: 'PWT-MANUAL hanterat RFI-förslag.' })
    const concurrentlyReviewedSuggestion = suggestionsDialog
      .locator('li')
      .filter({ hasText: 'PWT-MANUAL samtidigt granskat RFI-förslag.' })
    await expect(
      openSuggestion.getByRole('button', {
        name: 'Ta bort RFI-frågeförslag',
      }),
    ).toBeVisible()
    await expect(
      inReviewSuggestion.getByRole('button', {
        name: 'Ta bort RFI-frågeförslag',
      }),
    ).toHaveCount(0)
    await expect(
      handledSuggestion.getByRole('button', {
        name: 'Ta bort RFI-frågeförslag',
      }),
    ).toHaveCount(0)
    await expect(
      concurrentlyReviewedSuggestion.getByRole('button', {
        name: 'Ta bort RFI-frågeförslag',
      }),
    ).toHaveCount(1)
    await openSuggestion
      .getByRole('button', { name: 'Ta bort RFI-frågeförslag' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Ta bort RFI-frågeförslag' })
      .getByRole('button', { name: 'Ta bort' })
      .click()

    await expect.poll(() => deleteRequests).toEqual([920001])
    await expect(suggestionsDialog).not.toContainText(
      'PWT-MANUAL öppet frågeförslag.',
    )
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL hanterat RFI-förslag.',
    )
    await expect(suggestionsDialog).toContainText(
      'PWT-MANUAL RFI-förslag i granskning.',
    )

    await concurrentlyReviewedSuggestion
      .getByRole('button', { name: 'Ta bort RFI-frågeförslag' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Ta bort RFI-frågeförslag' })
      .getByRole('button', { name: 'Ta bort' })
      .click()

    await expect(
      page.getByText(
        'Endast ett RFI-frågeförslag i utkast kan tas bort. Förslagen har lästs in på nytt.',
      ),
    ).toHaveCount(1)
    await expect(
      concurrentlyReviewedSuggestion.getByRole('button', {
        name: 'Ta bort RFI-frågeförslag',
      }),
    ).toHaveCount(0)
  })
})

test('SPEC-104: reads requirement text and area information in the split workspace', async ({
  browser,
}, testInfo) => {
  for (const width of [1440, 1920]) {
    const variant = `${width}px`
    await withVariantPage(browser, variant, {}, async page => {
      await page.setViewportSize({ width, height: width === 1440 ? 900 : 1080 })
      await gotoSpecificationDetail(page)
      const available = page.locator(
        '[data-specification-detail-list-panel="available"]',
      )
      await available
        .getByRole('button', { name: 'ANV0002', exact: true })
        .click()
      const heading = available.getByRole('heading', {
        name: 'Kravtext',
        exact: true,
      })
      await expect(heading).toHaveCount(1)
      const card = heading.locator('../../..')
      expect(
        (await card.getByRole('heading').allTextContents()).slice(0, 3),
      ).toEqual(['Kravtext', 'Acceptanskriterium', 'Verifieringsmetod'])
      await expect
        .poll(() => card.evaluate(el => el.scrollWidth <= el.clientWidth))
        .toBe(true)
      const info = card.getByRole('button', { name: /^Information om /u })
      await info.focus()
      await page.keyboard.press('Space')
      await expect(
        page.getByRole('region', { name: /^Information om /u }),
      ).toContainText('Kravområdesansvarig')
      await page.keyboard.press('Escape')
      await expect(info).toBeFocused()
      await testInfo.attach(`split-detail-${width}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
    })
  }
})
