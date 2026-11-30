import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from '@playwright/test'
import { extractText } from 'unpdf'
import type { RequirementVersionDetail } from '@/lib/requirements/types'
import { delay, escapeRegExp } from '@/tests/helpers/common'
import { expectApiResponseOk } from '@/tests/support/api-response-assertions'
import { expectApiResponseOkWithRetry } from '@/tests/support/api-retry-helpers'
import {
  newRoleContext,
  ROLE_STORAGE_STATE,
  type RoleContext,
  referenceManualCase,
} from '@/tests/support/authorization-test-helpers'
import { resolveIntegrationBaseUrl } from '@/tests/support/base-url'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

const STATUS_DRAFT = 1
const STATUS_REVIEW = 2
const STATUS_PUBLISHED = 3
const STATUS_ARCHIVED = 4

interface RequirementDetail {
  area: {
    id: number
  } | null
  id: number
  isArchived: boolean
  uniqueId: string
  versions: Array<
    Pick<
      RequirementVersionDetail,
      'createdAt' | 'editedAt' | 'publishedAt' | 'archivedAt'
    > & {
      archiveInitiatedAt?: string | null
      description: string
      id: number
      revisionToken: string
      status: number
      versionRequirementPackages?: Array<{
        requirementPackage: {
          id: number
          name: string | null
        }
      }>
      versionNumber: number
    }
  >
}

function latestVersion(detail: RequirementDetail) {
  const latest = [...detail.versions].sort(
    (left, right) => right.versionNumber - left.versionNumber,
  )[0]
  if (!latest) {
    throw new Error(`Requirement ${detail.uniqueId} has no versions.`)
  }

  return latest
}

function findVersion(detail: RequirementDetail, versionNumber: number) {
  const version = detail.versions.find(
    candidate => candidate.versionNumber === versionNumber,
  )
  if (!version) {
    throw new Error(
      `Requirement ${detail.uniqueId} has no version ${versionNumber}.`,
    )
  }

  return version
}

function requirementPackageNames(
  detail: RequirementDetail,
  versionNumber: number,
) {
  return (
    findVersion(detail, versionNumber).versionRequirementPackages?.map(
      versionRequirementPackage =>
        versionRequirementPackage.requirementPackage.name,
    ) ?? []
  )
}

async function createDraftRequirement(
  request: APIRequestContext,
  description: string,
  priorityLevelId?: number,
): Promise<RequirementDetail> {
  const areasResponse = await expectApiResponseOkWithRetry(
    'GET requirement areas',
    () => request.get('/api/requirement-areas', { timeout: 30_000 }),
  )
  const areasBody = (await areasResponse.json()) as {
    areas: Array<{ id: number }>
  }
  const area = areasBody.areas[0]
  expect(area).toBeDefined()

  const createResponse = await request.post('/api/requirements', {
    data: {
      areaId: area.id,
      description,
      priorityLevelId,
      verifiable: false,
    },
    timeout: 30_000,
  })
  await expectApiResponseOk(createResponse, 'POST requirement')
  const created = (await createResponse.json()) as {
    requirement: { id: number; uniqueId: string }
  }

  return getRequirement(request, created.requirement.uniqueId)
}

async function getRequirement(
  request: APIRequestContext,
  uniqueId: string,
): Promise<RequirementDetail> {
  const response = await expectApiResponseOkWithRetry(
    `GET requirement ${uniqueId}`,
    () => request.get(`/api/requirements/${uniqueId}`, { timeout: 30_000 }),
  )
  return (await response.json()) as RequirementDetail
}

async function transitionRequirement(
  request: APIRequestContext,
  uniqueId: string,
  statusId: number,
) {
  let lastFailure = 'unknown failure'

  for (let attempt = 0; attempt < 4; attempt += 1) {
    let response: Awaited<ReturnType<APIRequestContext['post']>>
    try {
      response = await request.post(
        `/api/requirement-transitions/${uniqueId}`,
        {
          data: { statusId },
          timeout: 30_000,
        },
      )
    } catch (error) {
      lastFailure = error instanceof Error ? error.message : String(error)
      const updated = await getRequirement(request, uniqueId).catch(() => null)
      if (updated && latestVersion(updated).status === statusId) return

      if (attempt === 3) {
        throw new Error(
          `POST transition ${uniqueId} to ${statusId} failed after retries: ${lastFailure}`,
        )
      }
      await delay(750 * (attempt + 1))
      continue
    }

    if (response.ok()) return

    lastFailure = `${response.status()} ${await response.text()}`
    const updated = await getRequirement(request, uniqueId).catch(() => null)
    if (updated && latestVersion(updated).status === statusId) return

    if (response.status() < 500) {
      throw new Error(
        `POST transition ${uniqueId} to ${statusId} failed with ${lastFailure}`,
      )
    }
    if (attempt === 3) {
      throw new Error(
        `POST transition ${uniqueId} to ${statusId} failed after retries: ${lastFailure}`,
      )
    }
    await delay(750 * (attempt + 1))
  }

  throw new Error(
    `POST transition ${uniqueId} to ${statusId} failed after retries: ${lastFailure}`,
  )
}

async function createRequirementInStatus(
  request: APIRequestContext,
  statusId: number,
  description: string,
  reviewerRequest?: APIRequestContext,
  priorityLevelId?: number,
): Promise<RequirementDetail> {
  const requirement = await createDraftRequirement(
    request,
    description,
    priorityLevelId,
  )
  if (statusId >= STATUS_REVIEW) {
    await transitionRequirement(request, requirement.uniqueId, STATUS_REVIEW)
  }
  if (statusId >= STATUS_PUBLISHED) {
    await transitionRequirement(
      reviewerRequest ?? request,
      requirement.uniqueId,
      STATUS_PUBLISHED,
    )
  }

  return getRequirement(request, requirement.uniqueId)
}

async function newRolePage(
  browser: Browser,
  testInfo: TestInfo,
  role: RoleContext,
) {
  const context = await browser.newContext({
    baseURL: resolveIntegrationBaseUrl(testInfo),
    storageState: ROLE_STORAGE_STATE[role],
    viewport: DESKTOP_VIEWPORT,
  })
  const page = await context.newPage()

  return { context, page }
}

async function openRequirement(
  page: Page,
  uniqueId: string,
  locale: 'en' | 'sv' = 'sv',
): Promise<Locator> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(
      `/${locale}/requirements?selected=${encodeURIComponent(uniqueId)}`,
      { timeout: 30_000, waitUntil: 'domcontentloaded' },
    )

    try {
      const rowButton = page.getByRole('button', {
        name: new RegExp(`^${escapeRegExp(uniqueId)}\\b`),
      })
      await expect(rowButton).toBeVisible({ timeout: 30_000 })

      const detailPaneId = await rowButton.getAttribute('aria-controls')
      if (!detailPaneId) {
        throw new Error(
          `Requirement row ${uniqueId} has no detail pane target.`,
        )
      }

      const detailPane = page.locator(`#${detailPaneId}`)
      await expect(detailPane).toBeVisible({ timeout: 30_000 })
      return detailPane
    } catch (error) {
      if (attempt === 2) throw error
      await delay(750 * (attempt + 1))
    }
  }

  throw new Error(`Requirement row ${uniqueId} did not load.`)
}

async function verifyPdfDownload(
  page: Page,
  action: Locator,
  expectedPath: string,
  expectedText: string[],
  unexpectedText: string[] = [],
) {
  const [response, download] = await Promise.all([
    page.waitForResponse(candidate => {
      const url = new URL(candidate.url())
      return (
        candidate.request().method() === 'GET' && url.pathname === expectedPath
      )
    }),
    page.waitForEvent('download'),
    action.click(),
  ])

  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('application/pdf')
  expect(download.suggestedFilename()).toMatch(/\.pdf$/u)

  const pdfStream = await download.createReadStream()
  if (!pdfStream) {
    throw new Error(`PDF download for ${expectedPath} exposed no stream.`)
  }

  const chunks: Buffer[] = []
  for await (const chunk of pdfStream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  }
  const pdfBuffer = Buffer.concat(chunks)
  expect(pdfBuffer.subarray(0, 4).toString('utf8')).toBe('%PDF')

  const { text: pdfText } = await extractText(Uint8Array.from(pdfBuffer), {
    mergePages: true,
  })
  for (const text of expectedText) {
    expect(pdfText).toContain(text)
  }
  for (const text of unexpectedText) {
    expect(pdfText).not.toContain(text)
  }
  return pdfText
}

async function openRequirementStandalone(
  page: Page,
  uniqueId: string,
  versionNumber?: number,
  locale: 'en' | 'sv' = 'sv',
): Promise<Locator> {
  const suffix = versionNumber === undefined ? '' : `/${versionNumber}`

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(`/${locale}/requirements/${uniqueId}${suffix}`, {
      timeout: 30_000,
      waitUntil: 'domcontentloaded',
    })

    try {
      const main = page.locator('main')
      await expect(
        main.getByRole('heading', {
          name: new RegExp(escapeRegExp(uniqueId)),
        }),
      ).toBeVisible({ timeout: 30_000 })
      await expect(main).toContainText(
        locale === 'sv' ? 'Kravtext' : 'Requirement text',
        { timeout: 30_000 },
      )
      return main
    } catch (error) {
      if (attempt === 2) throw error
      await delay(750 * (attempt + 1))
    }
  }

  throw new Error(`Requirement detail ${uniqueId}${suffix} did not load.`)
}

async function assertActiveStepperStep(
  container: Locator,
  expectedText: string,
) {
  const activeStep = container
    .getByRole('group', { name: 'Arbetsflöde för kravversionsstatus' })
    .locator('[aria-current="step"]')

  await expect(activeStep).toContainText(expectedText, { timeout: 30_000 })
}

async function expectLatestStatus(
  request: APIRequestContext,
  uniqueId: string,
  expectedStatus: number,
) {
  await expect
    .poll(
      async () => {
        const updated = await getRequirement(request, uniqueId)
        return latestVersion(updated).status
      },
      { timeout: 60_000 },
    )
    .toBe(expectedStatus)
}

async function confirmDialog(page: Page) {
  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Bekräfta' }).click()
  await expect(dialog).toBeHidden()
}

test.describe('Requirement lifecycle manual cases', () => {
  test.setTimeout(180_000)
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('LIFE-02: incomplete requirement creation stays client-side invalid', async ({
    page,
  }) => {
    let createRequests = 0
    page.on('request', request => {
      const url = new URL(request.url())
      if (request.method() === 'POST' && url.pathname === '/api/requirements') {
        createRequests += 1
      }
    })

    await page.goto('/sv/requirements/new')
    await expect(page.getByRole('button', { name: 'Spara' })).toBeDisabled()

    await page.locator('#description').fill('Ofullständigt Playwright-krav')
    await page.getByRole('button', { name: 'Spara' }).click()

    await expect(page).toHaveURL(/\/sv\/requirements\/new$/)
    await expect
      .poll(() =>
        page
          .locator('#areaId')
          .evaluate(element => (element as HTMLSelectElement).validity.valid),
      )
      .toBe(false)
    expect(createRequests).toBe(0)
  })

  test('LIFE-03: draft requirement can be sent to review from the UI', async ({
    page,
    request,
  }) => {
    const requirement = await createRequirementInStatus(
      request,
      STATUS_DRAFT,
      'Playwright LIFE-03 draft requirement',
    )
    const detailPane = await openRequirement(page, requirement.uniqueId)

    const sendToReview = detailPane.getByRole('button', {
      name: 'Granskning ↗',
    })
    await expect(sendToReview).toBeEnabled()
    await test.step('hide Draft actions while the Review catalog is pending', async () => {
      const catalog = Promise.withResolvers<void>()
      await page.route('**/api/requirement-statuses', async route => {
        await catalog.promise
        await route.continue()
      })
      try {
        const reviewCatalog = page.waitForRequest('**/api/requirement-statuses')
        await sendToReview.click()
        await reviewCatalog
        await expect(
          detailPane.getByRole('button', { name: 'Dela', exact: true }),
        ).toBeDisabled()
        await expect(sendToReview).toHaveCount(0)
      } finally {
        catalog.resolve()
      }
    })
    await test.step('show the Review actions available to an admin without reviewer permission', async () => {
      await expectLatestStatus(request, requirement.uniqueId, STATUS_REVIEW)
      await assertActiveStepperStep(detailPane, 'Granskning')
      await expect(
        detailPane.getByRole('button', { name: 'Dela', exact: true }),
      ).toBeEnabled()
      await expect(sendToReview).toHaveCount(0)
      await expect(
        detailPane.getByRole('button', { name: 'Publicera ↗' }),
      ).toHaveCount(0)
      await expect(
        detailPane.getByRole('link', { name: 'Redigera' }),
      ).toHaveCount(0)
    })
  })

  test('LIFE-04: requirement in review can be returned to draft from the UI by a Reviewer', async ({
    browser,
    request,
  }, testInfo) => {
    referenceManualCase(testInfo)
    const requirement = await createRequirementInStatus(
      request,
      STATUS_REVIEW,
      'Playwright LIFE-04 review requirement',
    )
    const reviewer = await newRolePage(browser, testInfo, 'reviewer')

    try {
      const detailPane = await openRequirement(
        reviewer.page,
        requirement.uniqueId,
      )

      await detailPane.getByRole('button', { name: '← Utkast' }).click()
      await confirmDialog(reviewer.page)
      await expectLatestStatus(request, requirement.uniqueId, STATUS_DRAFT)
      await assertActiveStepperStep(detailPane, 'Utkast')
    } finally {
      await reviewer.context.close()
    }
  })

  test('LIFE-21: requirement in review can be published from the UI by a Reviewer', async ({
    browser,
    request,
  }, testInfo) => {
    referenceManualCase(testInfo)
    const requirement = await createRequirementInStatus(
      request,
      STATUS_REVIEW,
      'Playwright LIFE-05 review requirement',
    )
    const reviewer = await newRolePage(browser, testInfo, 'reviewer')

    try {
      const detailPane = await openRequirement(
        reviewer.page,
        requirement.uniqueId,
      )

      await detailPane.getByRole('button', { name: 'Publicera ↗' }).click()
      await confirmDialog(reviewer.page)
      await expectLatestStatus(request, requirement.uniqueId, STATUS_PUBLISHED)
      await assertActiveStepperStep(detailPane, 'Publicerad')
    } finally {
      await reviewer.context.close()
    }
  })

  test('LIFE-05: publishing a successor archives the previous published version', async ({
    browser,
    page,
    request,
  }, testInfo) => {
    const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
    const reviewer = await newRolePage(browser, testInfo, 'reviewer')

    try {
      const requirement =
        await test.step('set up a reviewed successor to a published requirement', async () => {
          const created = await createRequirementInStatus(
            request,
            STATUS_PUBLISHED,
            'Playwright LIFE-05 published predecessor',
            reviewerRequest,
          )
          const predecessor = latestVersion(created)
          const editResponse = await request.put(
            `/api/requirements/${created.uniqueId}`,
            {
              data: {
                areaId: created.area?.id,
                baseRevisionToken: predecessor.revisionToken,
                baseVersionId: predecessor.id,
                description: 'Playwright LIFE-05 published successor',
                verifiable: false,
              },
            },
          )
          await expectApiResponseOk(editResponse, 'create LIFE-05 successor')
          await transitionRequirement(request, created.uniqueId, STATUS_REVIEW)
          return created
        })

      await test.step('publish the successor through the reviewer UI', async () => {
        const detailPane = await openRequirementStandalone(
          reviewer.page,
          requirement.uniqueId,
          2,
        )
        await detailPane.getByRole('button', { name: 'Publicera ↗' }).click()
        await confirmDialog(reviewer.page)
      })

      await test.step('verify the predecessor is archived and the successor is published', async () => {
        await expect
          .poll(async () => {
            const published = await getRequirement(
              request,
              requirement.uniqueId,
            )
            return {
              predecessor: findVersion(published, 1).status,
              successor: findVersion(published, 2).status,
            }
          })
          .toEqual({
            predecessor: STATUS_ARCHIVED,
            successor: STATUS_PUBLISHED,
          })

        await openRequirementStandalone(page, requirement.uniqueId, 1)
        await expect(page.locator('main')).toContainText('Arkiverad')
      })
    } finally {
      await reviewer.context.close()
      await reviewerRequest.dispose()
    }
  })

  test('LIFE-06: editing a published requirement creates a new draft version', async ({
    page,
    request,
  }, testInfo) => {
    const updatedDescription = 'Playwright LIFE-06 updated draft version'
    const requirement =
      await test.step('prepare a published requirement', async () => {
        const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
        try {
          return await createRequirementInStatus(
            request,
            STATUS_PUBLISHED,
            'Playwright LIFE-06 published requirement',
            reviewerRequest,
          )
        } finally {
          await reviewerRequest.dispose()
        }
      })

    await test.step('open the edit form and update the requirement text', async () => {
      const detailPane = await openRequirementStandalone(
        page,
        requirement.uniqueId,
      )

      await detailPane.getByRole('link', { name: 'Redigera' }).click()
      await expect(page).toHaveURL(
        new RegExp(`/sv/requirements/${requirement.uniqueId}/edit$`),
      )
      const descriptionField = page.getByRole('textbox', {
        name: 'Kravtext *',
      })
      await expect(descriptionField).toHaveValue(
        'Playwright LIFE-06 published requirement',
      )
      await descriptionField.fill(updatedDescription)
      await expect(descriptionField).toHaveValue(updatedDescription)
    })

    await test.step('save through the enabled form button', async () => {
      const saveButton = page.getByRole('button', { name: 'Spara' })
      await expect(saveButton).toBeEnabled()
      await saveButton.scrollIntoViewIfNeeded()
      const editForm = page.locator('form')
      await expect
        .poll(() =>
          editForm.evaluate(form => (form as HTMLFormElement).checkValidity()),
        )
        .toBe(true)
      await Promise.all([
        page.waitForRequest(request => {
          const url = new URL(request.url())
          return (
            request.method() === 'PUT' &&
            url.pathname === `/api/requirements/${requirement.uniqueId}`
          )
        }),
        saveButton.click(),
      ])
    })

    await test.step('verify a new draft version was created', async () => {
      await expect
        .poll(async () => {
          const updated = await getRequirement(request, requirement.uniqueId)
          const latest = latestVersion(updated)
          return {
            latestDescription: latest.description,
            latestStatus: latest.status,
            versionCount: updated.versions.length,
          }
        })
        .toEqual({
          latestDescription: updatedDescription,
          latestStatus: STATUS_DRAFT,
          versionCount: 2,
        })

      const publishedDetail = await openRequirementStandalone(
        page,
        requirement.uniqueId,
      )
      await expect(publishedDetail).toContainText(
        'Playwright LIFE-06 published requirement',
      )
      await expect(publishedDetail).not.toContainText(updatedDescription)
      await expect(
        publishedDetail.getByRole('button', { name: 'Arkivera' }),
      ).toBeDisabled()
    })
  })

  test('LIFE-11: authorized report menu matches requirement status', async ({
    page,
    request,
  }, testInfo) => {
    const reviewerRequest = await newRoleContext(testInfo, 'reviewer')

    async function expectReportMenu(
      uniqueId: string,
      expected: { reviewReportVisible: boolean },
    ) {
      const detailPane = await openRequirement(page, uniqueId)
      await detailPane.getByRole('button', { name: 'Rapporter' }).click()
      await expect(
        page.getByRole('menuitem', { name: 'Historikrapport' }),
      ).toBeVisible()
      await expect(
        page.getByRole('menuitem', {
          name: 'Förbättringsförslagshistorik',
        }),
      ).toBeVisible()
      await expect(
        page.getByRole('menuitem', { name: 'Granskningsrapport' }),
      ).toHaveCount(expected.reviewReportVisible ? 1 : 0)
      await page.keyboard.press('Escape')
    }

    try {
      const draft = await createRequirementInStatus(
        request,
        STATUS_DRAFT,
        'Playwright LIFE-11 draft report matrix',
      )
      const review = await createRequirementInStatus(
        request,
        STATUS_REVIEW,
        'Playwright LIFE-11 review report matrix',
      )
      const published = await createRequirementInStatus(
        request,
        STATUS_PUBLISHED,
        'Playwright LIFE-11 published report matrix',
        reviewerRequest,
      )

      await expectReportMenu(draft.uniqueId, { reviewReportVisible: false })
      await expectReportMenu(review.uniqueId, { reviewReportVisible: true })
      await expectReportMenu(published.uniqueId, { reviewReportVisible: false })
    } finally {
      await reviewerRequest.dispose()
    }
  })

  test('LIFE-14: report PDFs support Swedish and English locales', async ({
    page,
    request,
  }, testInfo) => {
    const reviewerRequest = await newRoleContext(testInfo, 'reviewer')

    try {
      const requirement = await createRequirementInStatus(
        request,
        STATUS_PUBLISHED,
        'Playwright LIFE-14 localized report structure',
        reviewerRequest,
        3,
      )

      const reviewVersionNumber =
        await test.step('edit the published requirement through the Swedish UI', async () => {
          const detail = await openRequirementStandalone(
            page,
            requirement.uniqueId,
          )
          await detail.getByRole('link', { name: 'Redigera' }).click()
          await page
            .getByRole('textbox', { name: 'Kravtext *' })
            .fill('Localized report metadata change')
          await page
            .getByRole('combobox', { name: 'Kategori' })
            .selectOption({ label: 'IT-krav' })
          await page
            .getByRole('combobox', { name: 'Prioritet' })
            .selectOption('4')

          const saveButton = page.getByRole('button', { name: 'Spara' })
          await expect(saveButton).toBeEnabled()
          await saveButton.scrollIntoViewIfNeeded()
          const editForm = page.locator('form')
          await expect
            .poll(() =>
              editForm.evaluate(form =>
                (form as HTMLFormElement).checkValidity(),
              ),
            )
            .toBe(true)
          await Promise.all([
            page.waitForRequest(candidate => {
              const url = new URL(candidate.url())
              return (
                candidate.method() === 'PUT' &&
                url.pathname === `/api/requirements/${requirement.uniqueId}`
              )
            }),
            saveButton.click(),
          ])

          await expect
            .poll(async () => {
              const updated = await getRequirement(
                request,
                requirement.uniqueId,
              )
              return {
                description: latestVersion(updated).description,
                status: latestVersion(updated).status,
              }
            })
            .toEqual({
              description: 'Localized report metadata change',
              status: STATUS_DRAFT,
            })

          const updated = await getRequirement(request, requirement.uniqueId)
          return latestVersion(updated).versionNumber
        })

      await test.step('send the edited requirement to review through the UI', async () => {
        const detailPane = await openRequirementStandalone(
          page,
          requirement.uniqueId,
          reviewVersionNumber,
        )
        await detailPane.getByRole('button', { name: 'Granskning ↗' }).click()
        await expectLatestStatus(request, requirement.uniqueId, STATUS_REVIEW)
        await assertActiveStepperStep(detailPane, 'Granskning')
      })

      async function verifyLocalizedReports(
        locale: 'en' | 'sv',
        labels: {
          combined: string
          history: string
          reports: string
          review: string
          select: string
        },
        pdfText: {
          combined: string[]
          history: string[]
          review: string[]
          unexpected: string[]
        },
      ) {
        const detailPane = await openRequirementStandalone(
          page,
          requirement.uniqueId,
          reviewVersionNumber,
          locale,
        )
        await expect(page).toHaveURL(
          new RegExp(
            `/${locale}/requirements/${requirement.uniqueId}/${reviewVersionNumber}$`,
          ),
        )
        const priorityRow =
          locale === 'sv'
            ? 'Prioritet P3 – Medelhög P4 – Hög'
            : 'Priority P3 – Medium high P4 – High'

        for (const report of [
          {
            label: labels.review,
            path: `/${locale}/requirements/reports/pdf/review/${requirement.uniqueId}`,
          },
          {
            label: labels.history,
            path: `/${locale}/requirements/reports/pdf/history/${requirement.uniqueId}`,
          },
        ]) {
          await detailPane.getByRole('button', { name: labels.reports }).click()
          const downloaded = await verifyPdfDownload(
            page,
            page.getByRole('menuitem', { name: report.label }),
            report.path,
            pdfText[report.label === labels.review ? 'review' : 'history'],
            pdfText.unexpected,
          )
          if (report.label === labels.review) {
            expect(downloaded.replace(/\s+/gu, ' ')).toContain(priorityRow)
          } else {
            const detail = await getRequirement(request, requirement.uniqueId)
            const headings = [...downloaded.matchAll(/^v(\d+)\b/gmu)]
            expect(headings.map(heading => Number(heading[1]))).toEqual(
              detail.versions
                .map(version => version.versionNumber)
                .sort((a, b) => b - a),
            )
            const dates =
              locale === 'sv'
                ? {
                    publishedAt: 'Publicerad',
                    archivedAt: 'Arkiverad',
                    editedAt: 'Redigerad',
                    createdAt: 'Skapad',
                  }
                : {
                    publishedAt: 'Published',
                    archivedAt: 'Archived',
                    editedAt: 'Edited',
                    createdAt: 'Created',
                  }
            for (const [index, heading] of headings.entries()) {
              const version = findVersion(detail, Number(heading[1]))
              const section = downloaded.slice(
                heading.index,
                headings[index + 1]?.index,
              )
              const keys = (
                ['publishedAt', 'archivedAt', 'editedAt'] as const
              ).filter(key => version[key])
              for (const key of keys.length ? keys : (['createdAt'] as const)) {
                const value = version[key]
                if (!value)
                  throw new Error(
                    `Version ${version.versionNumber} lacks ${key}`,
                  )
                expect(section, `version ${version.versionNumber}`).toContain(
                  `${dates[key]}: ${new Date(value).toLocaleDateString(locale)}`,
                )
              }
            }
          }
        }

        await openRequirement(page, requirement.uniqueId, locale)
        await page
          .getByRole('checkbox', {
            name: `${labels.select} ${requirement.uniqueId}`,
          })
          .check()
        await page.locator('[data-floating-action-id="reports"]').click()
        const combined = await verifyPdfDownload(
          page,
          page.getByRole('menuitem', { name: labels.combined }),
          `/${locale}/requirements/reports/pdf/review-combined`,
          pdfText.combined,
          pdfText.unexpected,
        )
        expect(combined.replace(/\s+/gu, ' ')).toContain(priorityRow)
      }

      await test.step('select English and download each report through the browser', async () => {
        await page.getByRole('button', { name: 'Byt språk' }).click()
        await expect(page).toHaveURL(/\/en\/requirements/)
        await verifyLocalizedReports(
          'en',
          {
            combined: 'Combined Review Report',
            history: 'History Report',
            reports: 'Reports',
            review: 'Review Report',
            select: 'Select',
          },
          {
            combined: [
              'Combined Review Report',
              'Contents',
              'REVIEW REPORTS',
              'Review Report',
              requirement.uniqueId,
              'Metadata Changes',
              'Field',
              'Previous',
              'New',
              'P3 – Medium high',
              'Category',
              'P4 – High',
              'Review',
            ],
            history: [
              'History Report',
              requirement.uniqueId,
              'Current Published Version',
              `Unpublished Version (v${reviewVersionNumber})`,
              'Category',
              'IT requirement',
              'P4 – High',
              'Published',
              'Review',
            ],
            review: [
              'Review Report',
              requirement.uniqueId,
              'Metadata Changes',
              'Field',
              'Previous',
              'New',
              'P3 – Medium high',
              'Category',
              'IT requirement',
              'P4 – High',
              'Review',
            ],
            unexpected: ['Metadataändringar', 'Kategori', 'Granskningsrapport'],
          },
        )
      })

      await test.step('select Swedish and download each report through the browser', async () => {
        await page.getByRole('button', { name: 'Switch language' }).click()
        await expect(page).toHaveURL(/\/sv\/requirements/)
        await verifyLocalizedReports(
          'sv',
          {
            combined: 'Kombinerad granskningsrapport',
            history: 'Historikrapport',
            reports: 'Rapporter',
            review: 'Granskningsrapport',
            select: 'Markera',
          },
          {
            combined: [
              'Kombinerad granskningsrapport',
              'Innehållsförteckning',
              'GRANSKNINGSRAPPORTER',
              'Granskningsrapport',
              requirement.uniqueId,
              'Metadataändringar',
              'Fält',
              'Tidigare',
              'Nytt',
              'P3 – Medelhög',
              'Kategori',
              'P4 – Hög',
              'Granskning',
            ],
            history: [
              'Historikrapport',
              requirement.uniqueId,
              'Nuvarande publicerad version',
              `Opublicerad version (v${reviewVersionNumber})`,
              'Kategori',
              'IT-krav',
              'P4 – Hög',
              'Publicerad',
              'Granskning',
            ],
            review: [
              'Granskningsrapport',
              requirement.uniqueId,
              'Metadataändringar',
              'Fält',
              'Tidigare',
              'Nytt',
              'P3 – Medelhög',
              'Kategori',
              'IT-krav',
              'P4 – Hög',
              'Granskning',
            ],
            unexpected: [
              'Combined Review Report',
              'History Report',
              'Review Report',
              'Metadata Changes',
              'Field',
              'Previous',
              'New',
              'P3 – Medium high',
              'Category',
              'Published',
              'Review',
            ],
          },
        )
      })
    } finally {
      await reviewerRequest.dispose()
    }
  })

  test('LIFE-07: restores an archived requirement version through the UI', async ({
    page,
    request,
  }, testInfo) => {
    const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
    try {
      const requirement = await createRequirementInStatus(
        request,
        STATUS_PUBLISHED,
        'Playwright LIFE-07 archived predecessor',
        reviewerRequest,
      )
      const firstPublishedVersion = latestVersion(requirement)
      const editResponse = await request.put(
        `/api/requirements/${requirement.uniqueId}`,
        {
          data: {
            areaId: requirement.area?.id,
            baseRevisionToken: firstPublishedVersion.revisionToken,
            baseVersionId: firstPublishedVersion.id,
            description: 'Playwright LIFE-07 published successor',
            verifiable: false,
          },
          timeout: 30_000,
        },
      )
      await expectApiResponseOk(editResponse, 'PUT LIFE-07 successor draft')
      await transitionRequirement(request, requirement.uniqueId, STATUS_REVIEW)
      await transitionRequirement(
        reviewerRequest,
        requirement.uniqueId,
        STATUS_PUBLISHED,
      )
      const beforeRestore = await getRequirement(request, requirement.uniqueId)
      expect(findVersion(beforeRestore, 1).status).toBe(STATUS_ARCHIVED)

      await page.goto(`/sv/requirements/${requirement.uniqueId}/1`)
      await expect(
        page.getByRole('button', { name: 'Återskapa version' }),
      ).toBeEnabled()
      await expect(page.getByRole('link', { name: 'Redigera' })).toHaveCount(0)

      await page.getByRole('button', { name: 'Återskapa version' }).click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Avbryt' })
        .click()
      expect(
        latestVersion(await getRequirement(request, requirement.uniqueId)),
      ).toMatchObject({
        description: 'Playwright LIFE-07 published successor',
        status: STATUS_PUBLISHED,
      })

      await page.getByRole('button', { name: 'Återskapa version' }).click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Bekräfta' })
        .click()

      await expect
        .poll(async () => {
          const restored = await getRequirement(request, requirement.uniqueId)
          const latest = latestVersion(restored)
          return {
            description: latest.description,
            status: latest.status,
            versionCount: restored.versions.length,
          }
        })
        .toEqual({
          description: 'Playwright LIFE-07 archived predecessor',
          status: STATUS_DRAFT,
          versionCount: beforeRestore.versions.length + 1,
        })
    } finally {
      await reviewerRequest.dispose()
    }
  })

  test('LIFE-12: publication replaces practical package membership', async ({
    browser,
    page,
    request,
  }, testInfo) => {
    const reviewer = await newRolePage(browser, testInfo, 'reviewer')

    try {
      const requirement =
        await test.step('verify package membership before publication', async () => {
          const current = await getRequirement(request, 'PWT-LIFE-PACKAGE-SWAP')
          const detailPane = await openRequirementStandalone(
            page,
            current.uniqueId,
            1,
          )
          await expect(
            detailPane.getByText('PWT-MANUAL källpaket'),
          ).toHaveCount(1, {
            timeout: 30_000,
          })
          await expect(
            detailPane.getByText('PWT-MANUAL ersättningspaket'),
          ).toHaveCount(0)

          expect(requirementPackageNames(current, 1)).toEqual([
            'PWT-MANUAL källpaket',
          ])
          expect(requirementPackageNames(current, 2)).toEqual([
            'PWT-MANUAL ersättningspaket',
          ])
          expect(latestVersion(current).status).toBe(STATUS_DRAFT)
          return current
        })

      await test.step('review and publish through the UI', async () => {
        const draftDetail = await openRequirementStandalone(
          page,
          requirement.uniqueId,
          2,
        )
        await draftDetail.getByRole('button', { name: 'Granskning ↗' }).click()
        await expectLatestStatus(request, requirement.uniqueId, STATUS_REVIEW)

        const reviewDetail = await openRequirementStandalone(
          reviewer.page,
          requirement.uniqueId,
          2,
        )
        await reviewDetail.getByRole('button', { name: 'Publicera ↗' }).click()
        await confirmDialog(reviewer.page)
        await expectLatestStatus(
          request,
          requirement.uniqueId,
          STATUS_PUBLISHED,
        )
      })

      await test.step('verify persisted package membership', async () => {
        const published = await getRequirement(request, requirement.uniqueId)
        expect(findVersion(published, 1).status).toBe(STATUS_ARCHIVED)
        expect(findVersion(published, 2).status).toBe(STATUS_PUBLISHED)
        expect(requirementPackageNames(published, 1)).toEqual([])
        expect(requirementPackageNames(published, 2)).toEqual([
          'PWT-MANUAL ersättningspaket',
        ])
      })

      await test.step('verify published package membership in the UI', async () => {
        const publishedDetail = await openRequirementStandalone(
          page,
          requirement.uniqueId,
        )
        await expect(
          publishedDetail.getByText('PWT-MANUAL ersättningspaket'),
        ).toHaveCount(1)
        await expect(
          publishedDetail.getByText('PWT-MANUAL källpaket'),
        ).toHaveCount(0)
      })
    } finally {
      await reviewer.context.close()
    }
  })

  test('LIFE-13: package membership remains visible for the archived package-history fixture', async ({
    page,
    request,
  }, testInfo) => {
    const reviewerRequest = await newRoleContext(testInfo, 'reviewer')

    try {
      await transitionRequirement(
        reviewerRequest,
        'PWT-LIFE-PACKAGE-ARCHIVE',
        STATUS_PUBLISHED,
      ).catch(() => undefined)
      const requirement = await getRequirement(
        request,
        'PWT-LIFE-PACKAGE-ARCHIVE',
      )
      const detailPane = await openRequirementStandalone(
        page,
        requirement.uniqueId,
      )
      await expect(detailPane.getByText('PWT-MANUAL källpaket')).toHaveCount(
        1,
        {
          timeout: 30_000,
        },
      )
      await page.getByRole('button', { name: 'Arkivera' }).click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Avbryt' })
        .click()
      expect(
        latestVersion(await getRequirement(request, requirement.uniqueId)),
      ).toMatchObject({
        archiveInitiatedAt: null,
        status: STATUS_PUBLISHED,
      })

      await page.getByRole('button', { name: 'Arkivera' }).click()
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Bekräfta' })
        .click()

      expect(requirementPackageNames(requirement, 1)).toEqual([
        'PWT-MANUAL källpaket',
      ])
      await expect
        .poll(async () => {
          const archived = await getRequirement(request, requirement.uniqueId)
          const latest = latestVersion(archived)
          return {
            archiveInitiated: latest.archiveInitiatedAt != null,
            packageNames: requirementPackageNames(archived, 1),
            status: latest.status,
          }
        })
        .toEqual({
          archiveInitiated: true,
          packageNames: ['PWT-MANUAL källpaket'],
          status: STATUS_REVIEW,
        })

      await transitionRequirement(
        reviewerRequest,
        requirement.uniqueId,
        STATUS_ARCHIVED,
      )
      const archived = await getRequirement(request, requirement.uniqueId)
      expect(requirementPackageNames(archived, 1)).toEqual([
        'PWT-MANUAL källpaket',
      ])
      expect(latestVersion(archived).status).toBe(STATUS_ARCHIVED)

      const archivedDetail = await openRequirementStandalone(
        page,
        requirement.uniqueId,
        1,
      )
      await expect(
        archivedDetail.getByText('PWT-MANUAL källpaket'),
      ).toHaveCount(1)

      const packageId = findVersion(archived, 1).versionRequirementPackages?.[0]
        ?.requirementPackage.id
      expect(packageId).toBeDefined()
      const packageResponse = await request.get(
        `/api/requirement-packages/${packageId}`,
      )
      await expectApiResponseOk(packageResponse, 'GET LIFE-13 package')
      const packageBody = (await packageResponse.json()) as {
        linkedRequirements: Array<{ uniqueId: string }>
      }
      expect(
        packageBody.linkedRequirements.map(item => item.uniqueId),
      ).not.toContain(requirement.uniqueId)
    } finally {
      await reviewerRequest.dispose()
    }
  })
})
