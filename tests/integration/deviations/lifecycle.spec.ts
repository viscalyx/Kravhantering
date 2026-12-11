import { randomUUID } from 'node:crypto'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  type TestInfo,
  test,
} from '@playwright/test'
import { escapeRegExp } from '@/tests/helpers/common'
import { requireTestValue } from '@/tests/helpers/require-test-value'
import { expectApiResponseStatus } from '@/tests/support/api-response-assertions'
import { expectApiResponseOkWithRetry } from '@/tests/support/api-retry-helpers'
import {
  expectOk,
  newRoleContext,
  type RequirementListResponse,
  ROLE_STORAGE_STATE,
  type RoleContext,
  referenceManualCase,
} from '@/tests/support/authorization-test-helpers'
import { resolveIntegrationBaseUrl } from '@/tests/support/base-url'
import { tabTo } from '@/tests/support/keyboard-focus'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

interface DeviationData {
  applicability: string
  decidedAt: string | null
  decision: number | null
  decisionMotivation: string | null
  id: number
  isReviewRequested: number
  motivation: string
}

const SPECIFICATION_ID = 11
const SPECIFICATION_HEADING = 'Playwright lifecycle fixtures'
const MANUAL_SPECIFICATION_ID = 920001
const MANUAL_SPECIFICATION_HEADING = 'PWT-MANUAL redigerbart kravunderlag'
const DEVIATION_ERROR_TIMESTAMP = '2026-12-10T12:00:00.000Z'

const viewports = [{ ...DESKTOP_VIEWPORT, name: 'desktop' }] as const

const deviationCases = [
  {
    action: 'approve',
    caseId: 'DEV-04',
    decision: 1 as const,
    expectedStatus: 'Godkänd',
    fixtures: {
      desktop: { itemRef: 'lib:39', uniqueId: 'PWT0001' },
      mobile: { itemRef: 'lib:40', uniqueId: 'PWT0002' },
    },
    itemKind: 'library',
    radioLabel: 'Godkänn',
  },
  {
    action: 'reject',
    caseId: 'DEV-05',
    decision: 2 as const,
    expectedStatus: 'Avslaget',
    fixtures: {
      desktop: { itemRef: 'lib:41', uniqueId: 'PWT0003' },
      mobile: { itemRef: 'lib:42', uniqueId: 'PWT0004' },
    },
    itemKind: 'library',
    radioLabel: 'Avslå',
  },
  {
    action: 'approve',
    caseId: 'DEV-50',
    decision: 1 as const,
    expectedStatus: 'Godkänd',
    fixtures: {
      desktop: { itemRef: 'local:920001', uniqueId: 'KRAV0001' },
      mobile: { itemRef: 'local:920001', uniqueId: 'KRAV0001' },
    },
    itemKind: 'specification-local',
    radioLabel: 'Godkänn',
  },
] as const

async function listDeviations(
  request: APIRequestContext,
  itemRef: string,
): Promise<DeviationData[]> {
  const response = await expectApiResponseOkWithRetry(
    `list deviations for ${itemRef}`,
    () =>
      request.get(
        `/api/specification-item-deviations/${encodeURIComponent(itemRef)}`,
        { maxRetries: 2, timeout: 30_000 },
      ),
  )
  const body = (await response.json()) as { deviations: DeviationData[] }
  return body.deviations
}

async function closeLatestPendingDeviation(
  authorRequest: APIRequestContext,
  reviewerRequest: APIRequestContext,
  itemRef: string,
) {
  const deviations = await listDeviations(authorRequest, itemRef)
  const latest = deviations.at(-1)

  if (!latest || latest.decision !== null) return

  if (latest.isReviewRequested !== 1) {
    const reviewPath = itemRef.startsWith('local:')
      ? `/api/specification-local-deviations/${latest.id}/request-review`
      : `/api/deviations/${latest.id}/request-review`
    await expectApiResponseOkWithRetry(
      `request review for deviation ${latest.id}`,
      () =>
        authorRequest.post(reviewPath, {
          timeout: 30_000,
        }),
    )
  }

  const decisionPath = itemRef.startsWith('local:')
    ? `/api/specification-local-deviations/${latest.id}/decision`
    : `/api/deviations/${latest.id}/decision`
  await expectApiResponseOkWithRetry(`close deviation ${latest.id}`, () =>
    reviewerRequest.post(decisionPath, {
      data: {
        decision: 2,
        decisionMotivation: 'Closed before rerunning the Playwright flow.',
      },
      timeout: 30_000,
    }),
  )
}

async function createDeviationInReview(
  authorRequest: APIRequestContext,
  reviewerRequest: APIRequestContext,
  itemRef: string,
  motivation: string,
): Promise<number> {
  await closeLatestPendingDeviation(authorRequest, reviewerRequest, itemRef)
  const latestApproval = (await listDeviations(authorRequest, itemRef))
    .filter(deviation => deviation.decision === 1)
    .sort(
      (a, b) =>
        new Date(b.decidedAt ?? 0).getTime() -
          new Date(a.decidedAt ?? 0).getTime() || b.id - a.id,
    )[0]

  const createResponse = await expectApiResponseOkWithRetry(
    `create deviation for ${itemRef}`,
    () =>
      authorRequest.post(
        `/api/specification-item-deviations/${encodeURIComponent(itemRef)}`,
        {
          data: {
            motivation,
            ...(latestApproval && latestApproval.applicability !== 'closed'
              ? { renewsDeviationId: latestApproval.id }
              : {}),
          },
          timeout: 30_000,
        },
      ),
  )
  const created = (await createResponse.json()) as { id: number }

  const reviewPath = itemRef.startsWith('local:')
    ? `/api/specification-local-deviations/${created.id}/request-review`
    : `/api/deviations/${created.id}/request-review`
  await expectApiResponseOkWithRetry(
    `request review for deviation ${created.id}`,
    () =>
      authorRequest.post(reviewPath, {
        timeout: 30_000,
      }),
  )

  return created.id
}

async function withTemporarySpecification<T>(
  owner: APIRequestContext,
  run: (specification: {
    heading: string
    specificationId: number
  }) => Promise<T>,
) {
  const code = `DEV-${randomUUID().slice(0, 8).toUpperCase()}`
  const heading = `Avsteg ${code}`
  const response = await expectOk(
    await owner.post('/api/requirements-specifications', {
      data: {
        name: heading,
        specificationCode: code,
        specificationLifecycleStatusId: 4,
      },
    }),
    'create temporary deviation specification',
  )
  const { id: specificationId } = (await response.json()) as { id: number }
  try {
    return await run({ heading, specificationId })
  } finally {
    await expectOk(
      await owner.delete(`/api/requirements-specifications/${specificationId}`),
      'remove temporary deviation specification',
    )
  }
}

async function addTemporaryRequirement(
  owner: APIRequestContext,
  specificationId: number,
  kind: 'library' | 'local',
) {
  const base = `/api/requirements-specifications/${specificationId}`
  if (kind === 'local') {
    const response = await expectOk(
      await owner.post(`${base}/local-requirements`, {
        data: { description: 'Tillfälligt avstegskrav', verifiable: false },
      }),
      'create temporary local requirement',
    )
    const { localRequirement } = (await response.json()) as {
      localRequirement: { id: number; uniqueId: string }
    }
    return {
      itemRef: `local:${localRequirement.id}`,
      uniqueId: localRequirement.uniqueId,
    }
  }

  const response = await expectOk(
    await owner.get('/api/requirements?limit=1&statuses=3'),
    'find a published library requirement',
  )
  const { requirements } = (await response.json()) as RequirementListResponse
  const requirement = requireTestValue(requirements[0])
  await expectOk(
    await owner.post(`${base}/items`, {
      data: { requirementIds: [requirement.id] },
    }),
    'link a published library requirement',
  )
  const items = await expectOk(
    await owner.get(`${base}/items`),
    'read the linked application',
  )
  const { items: applications } = (await items.json()) as {
    items: Array<{ itemRef: string; uniqueId: string }>
  }
  return requireTestValue(
    applications.find(
      application => application.uniqueId === requirement.uniqueId,
    ),
  )
}

async function expectLatestDeviationState(
  request: APIRequestContext,
  itemRef: string,
  expected: Partial<
    Pick<
      DeviationData,
      'decision' | 'decisionMotivation' | 'isReviewRequested' | 'motivation'
    >
  >,
) {
  await expect
    .poll(async () => {
      const latest = (await listDeviations(request, itemRef)).at(-1)

      if (!latest) return null

      return {
        decision: latest.decision,
        decisionMotivation: latest.decisionMotivation,
        isReviewRequested: latest.isReviewRequested,
        motivation: latest.motivation,
      }
    })
    .toMatchObject(expected)
}

async function openSpecificationFixtureRow(
  page: Page,
  uniqueId: string,
  options: {
    heading?: string
    specificationId?: number
  } = {},
) {
  const isManualLocalFixture = uniqueId === 'KRAV0001'
  const specificationId =
    options.specificationId ??
    (isManualLocalFixture ? MANUAL_SPECIFICATION_ID : SPECIFICATION_ID)
  const heading =
    options.heading ??
    (isManualLocalFixture
      ? MANUAL_SPECIFICATION_HEADING
      : SPECIFICATION_HEADING)

  const itemsPanel = page.locator(
    '[data-specification-detail-list-panel="items"]',
  )
  const rowButton = itemsPanel.getByRole('button', {
    name: new RegExp(`^${escapeRegExp(uniqueId)}\\b`),
  })

  await page.goto(`/sv/specifications/${specificationId}`, {
    waitUntil: 'commit',
  })
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: heading,
    }),
  ).toBeVisible()
  await expect(rowButton).toBeVisible()
  const detailPaneId = await rowButton.getAttribute('aria-controls')
  if (!detailPaneId) {
    throw new Error(
      `Requirement application row ${uniqueId} does not control a detail pane`,
    )
  }

  const detailPane = itemsPanel.locator(`#${detailPaneId}`)
  await expect(async () => {
    if ((await rowButton.getAttribute('aria-expanded')) !== 'true') {
      await rowButton.click()
    }
    await expect(rowButton).toHaveAttribute('aria-expanded', 'true', {
      timeout: 1_500,
    })
  }).toPass({ timeout: 15_000 })
  await expect(detailPane).toBeVisible()
  await expect(
    detailPane.getByRole('heading', { name: 'Kravtext' }),
  ).toBeVisible()
  return detailPane
}

async function newRolePage(
  browser: Browser,
  testInfo: TestInfo,
  role: RoleContext,
  viewport: (typeof viewports)[number],
  timezoneId?: string,
) {
  const context = await browser.newContext({
    baseURL: resolveIntegrationBaseUrl(testInfo),
    storageState: ROLE_STORAGE_STATE[role],
    timezoneId,
    viewport: { height: viewport.height, width: viewport.width },
  })
  try {
    return { context, page: await context.newPage() }
  } catch (error) {
    await context.close().catch(() => {})
    throw error
  }
}

async function assertDeviationStatus(container: Locator, expectedText: string) {
  await expect(
    container
      .getByRole('article')
      .getByRole('status')
      .filter({ hasText: expectedText })
      .first(),
  ).toBeVisible()
}

async function failNextDeviationWrite(
  page: Page,
  path: string,
  correlationId: string,
) {
  await page.route(
    path,
    route =>
      route.fulfill({
        status: 500,
        json: {
          code: 'sql_failure',
          correlationId,
          timestamp: DEVIATION_ERROR_TIMESTAMP,
          error: 'Private database fixture detail',
        },
      }),
    { times: 1 },
  )
}

async function expectDeviationDialogError(
  page: Page,
  dialog: Locator,
  reference: string,
) {
  const alert = dialog.getByRole('alert')
  await expect(alert).toContainText(reference)
  await expect(alert).toContainText('sql_failure')
  await expect(alert).toContainText(DEVIATION_ERROR_TIMESTAMP)
  await expect(alert).not.toContainText('Private database fixture detail')
  await expect(alert.locator('svg')).toHaveAttribute('aria-hidden', 'true')
  await expect(
    page.getByRole('alert').filter({ hasText: reference }),
  ).toHaveCount(1)
}

test('A11Y-01: opens and closes field help by keyboard in a form and a dialog', async ({
  page,
}) => {
  async function checkFieldHelp(name: string, content: string) {
    const button = page.getByRole('button', { name: `Hjälp: ${name}` })
    const help = page.getByText(content, { exact: false })
    await tabTo(page, button)
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Enter')
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(help).toBeVisible()
    await expect(button).toBeFocused()
    await page.keyboard.press('Space')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(help).toBeHidden()
    await expect(button).toBeFocused()
  }

  await page.goto('/sv/requirements/new')
  await checkFieldHelp('Kravtext', 'Formulera kravet tydligt')

  const detail = await openSpecificationFixtureRow(page, 'PWT0001')
  await detail
    .getByRole('button', {
      name: /^Begär (ett avsteg|förnyelse)$|^Redigera avsteg$/,
    })
    .click()
  const dialog = page.getByRole('dialog')
  await checkFieldHelp('Motivering', 'Motivera vad skälet är')
  await dialog.getByRole('button', { name: 'Avbryt', exact: true }).click()
  await expect(dialog).toHaveCount(0)
})

for (const viewport of viewports) {
  test.describe(`Deviation lifecycle — ${viewport.name} (${viewport.width}×${viewport.height})`, () => {
    test.use({ viewport: { height: viewport.height, width: viewport.width } })

    test('DEV-01: saves and reopens a draft for library and local requirements', async ({
      page,
      request,
    }) => {
      await withTemporarySpecification(request, async specification => {
        for (const kind of ['library', 'local'] as const) {
          await test.step(kind, async () => {
            const { uniqueId } = await addTemporaryRequirement(
              request,
              specification.specificationId,
              kind,
            )
            const motivation = `Motivering för ${uniqueId}`
            const detail = await openSpecificationFixtureRow(
              page,
              uniqueId,
              specification,
            )
            await detail
              .getByRole('button', { name: 'Begär ett avsteg', exact: true })
              .click()
            const dialog = page.getByRole('dialog', {
              name: 'Begär ett avsteg',
            })
            await dialog.locator('#deviation-motivation').fill(motivation)
            await dialog
              .getByRole('button', { name: 'Registrera avsteg' })
              .click()
            await expect(dialog).toBeHidden()

            const reopened = await openSpecificationFixtureRow(
              page,
              uniqueId,
              specification,
            )
            const draft = reopened.getByRole('article', {
              name: motivation,
              exact: true,
            })
            await expect(
              draft.getByRole('status').filter({ hasText: 'Utkast' }),
            ).toBeVisible()
            await expect(draft).toContainText(motivation)
          })
        }
      })
    })

    test('DEV-02: shows different review actions to the author and reviewer', async ({
      browser,
      page,
      request,
    }, testInfo) => {
      const reviewer = await newRolePage(
        browser,
        testInfo,
        'reviewer',
        viewport,
      )
      try {
        await withTemporarySpecification(request, async specification => {
          const { itemRef, uniqueId } = await addTemporaryRequirement(
            request,
            specification.specificationId,
            'library',
          )
          const motivation = 'Kontrollera avsteget före beslut'
          await expectOk(
            await request.post(
              `/api/specification-item-deviations/${encodeURIComponent(itemRef)}`,
              {
                data: { motivation },
              },
            ),
            'prepare a draft for review',
          )

          const authorDetail = await openSpecificationFixtureRow(
            page,
            uniqueId,
            specification,
          )
          const authorCard = authorDetail.getByRole('article', {
            name: motivation,
            exact: true,
          })
          await authorCard
            .getByRole('button', { name: 'Granskning ↗', exact: true })
            .click()
          await expect(
            authorCard
              .getByRole('status')
              .filter({ hasText: 'Granskning begärd' }),
          ).toBeVisible()
          await expect(
            authorCard.getByRole('button', { name: '← Utkast', exact: true }),
          ).toBeEnabled()
          await expect(
            authorCard.getByRole('button', {
              name: 'Registrera beslut',
              exact: true,
            }),
          ).toHaveCount(0)

          const reviewerDetail = await openSpecificationFixtureRow(
            reviewer.page,
            uniqueId,
            specification,
          )
          const reviewerCard = reviewerDetail.getByRole('article', {
            name: motivation,
            exact: true,
          })
          await expect(
            reviewerCard
              .getByRole('status')
              .filter({ hasText: 'Granskning begärd' }),
          ).toBeVisible()
          await expect(
            reviewerCard.getByRole('button', {
              name: 'Registrera beslut',
              exact: true,
            }),
          ).toBeEnabled()
          await expect(
            reviewerCard.getByRole('button', { name: '← Utkast', exact: true }),
          ).toHaveCount(0)
        })
      } finally {
        await reviewer.context.close()
      }
    })

    test('DEV-06: preserves original decisions when a separate renewal is added', async ({
      browser,
    }, testInfo) => {
      const disposals: (() => Promise<void>)[] = []
      const errors: unknown[] = []
      try {
        const owner = await newRoleContext(testInfo, 'specificationResponsible')
        disposals.push(() => owner.dispose())
        const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
        disposals.push(() => reviewerRequest.dispose())
        const reviewer = await newRolePage(
          browser,
          testInfo,
          'reviewer',
          viewport,
        )
        disposals.push(() => reviewer.context.close())
        await withTemporarySpecification(owner, async specification => {
          for (const kind of ['library', 'local'] as const) {
            await test.step(kind, async () => {
              const { itemRef, uniqueId } = await addTemporaryRequirement(
                owner,
                specification.specificationId,
                kind,
              )
              const motivation = `Ursprungligt avsteg för ${uniqueId}`
              const originalId = await createDeviationInReview(
                owner,
                reviewerRequest,
                itemRef,
                motivation,
              )
              const decision = kind === 'local' ? 1 : 2
              const decisionMotivation = `Ursprunglig beslutsmotivering för ${uniqueId}`
              const decisionPath =
                kind === 'local'
                  ? `/api/specification-local-deviations/${originalId}/decision`
                  : `/api/deviations/${originalId}/decision`
              await expectOk(
                await reviewerRequest.post(decisionPath, {
                  data: { decision, decisionMotivation },
                }),
                'record the original decision',
              )

              if (kind === 'local') {
                await expectOk(
                  await owner.post(
                    `/api/specification-item-deviations/${encodeURIComponent(itemRef)}`,
                    {
                      data: {
                        motivation: 'Separat förnyelse av godkännandet',
                        renewsDeviationId: originalId,
                      },
                    },
                  ),
                  'prepare a separate linked renewal',
                )
              }

              const detail = await openSpecificationFixtureRow(
                reviewer.page,
                uniqueId,
                specification,
              )
              const original = detail.getByRole('article', {
                name: motivation,
                exact: true,
              })
              await expect(
                original
                  .getByRole('status')
                  .filter({ hasText: decision === 1 ? 'Godkänd' : 'Avslaget' }),
              ).toBeVisible()
              await expect(original).toContainText(decisionMotivation)
              for (const action of [
                'Registrera beslut',
                'Redigera avsteg',
                'Ta bort avsteg',
              ]) {
                await expect(
                  original.getByRole('button', { name: action, exact: true }),
                ).toHaveCount(0)
              }
              if (kind === 'local') {
                const renewal = detail.getByRole('article', {
                  name: 'Separat förnyelse av godkännandet',
                  exact: true,
                })
                await expect(renewal).toContainText(
                  `Förnyelse av godkännande #${originalId}`,
                )
              }
            })
          }
        })
      } catch (error) {
        errors.push(error)
      } finally {
        const results = await Promise.allSettled(
          disposals.map(async dispose => dispose()),
        )
        for (const result of results) {
          if (result.status === 'rejected') errors.push(result.reason)
        }
      }
      if (errors.length === 1) throw errors[0]
      if (errors.length > 1) {
        throw new AggregateError(
          errors,
          `Deviation test or context disposal failed\n${errors.join('\n')}`,
        )
      }
    })

    test('DEV-03: cancels returning a deviation review to draft', async ({
      page,
      request,
    }, testInfo) => {
      const fixture = deviationCases[0].fixtures[viewport.name]
      const motivation = `${fixture.uniqueId} ${viewport.name} cancel revert deviation`
      const reviewerRequest = await newRoleContext(testInfo, 'reviewer')

      try {
        await createDeviationInReview(
          request,
          reviewerRequest,
          fixture.itemRef,
          motivation,
        )

        const detailPane = await openSpecificationFixtureRow(
          page,
          fixture.uniqueId,
        )
        await assertDeviationStatus(detailPane, 'Granskning begärd')

        await detailPane.getByRole('button', { name: '← Utkast' }).click()
        const confirmDialog = page.getByRole('alertdialog').filter({
          hasText:
            'Är du säker på att du vill återställa detta avsteg till utkast?',
        })
        await expect(confirmDialog).toContainText(
          'Är du säker på att du vill återställa detta avsteg till utkast?',
        )
        await confirmDialog.getByRole('button', { name: 'Avbryt' }).click()

        await assertDeviationStatus(detailPane, 'Granskning begärd')
      } finally {
        await closeLatestPendingDeviation(
          request,
          reviewerRequest,
          fixture.itemRef,
        )
        await reviewerRequest.dispose()
      }
    })

    for (const deviationCase of deviationCases) {
      test(`${deviationCase.caseId}: can ${deviationCase.action} a ${deviationCase.itemKind} requirement deviation after review is requested`, async ({
        browser,
        page,
        request,
      }, testInfo) => {
        referenceManualCase(testInfo)
        const fixture = deviationCase.fixtures[viewport.name]
        const motivation = `${fixture.uniqueId} ${viewport.name} ${deviationCase.action} deviation`
        const decisionMotivation = `${fixture.uniqueId} ${viewport.name} ${deviationCase.action} decision`
        const recordDecisionActionName = 'Registrera beslut'
        let detailPane = page.locator('body')
        const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
        const reviewer = await newRolePage(
          browser,
          testInfo,
          'reviewer',
          viewport,
          'America/New_York',
        )

        try {
          await test.step('prepare fixture and open the requirement application', async () => {
            await closeLatestPendingDeviation(
              request,
              reviewerRequest,
              fixture.itemRef,
            )
            detailPane = await openSpecificationFixtureRow(
              page,
              fixture.uniqueId,
            )
            await expect(
              detailPane.getByRole('button', {
                name: /^Begär (ett avsteg|förnyelse)$/,
              }),
            ).toBeVisible()
          })

          await test.step('create a draft deviation', async () => {
            await detailPane
              .getByRole('button', { name: /^Begär (ett avsteg|förnyelse)$/ })
              .click()

            const dialog = page.getByRole('dialog', {
              name: 'Begär ett avsteg',
            })
            const motivationField = dialog.locator('#deviation-motivation')
            const submit = dialog.getByRole('button', {
              name: 'Registrera avsteg',
            })
            await motivationField.fill(motivation)
            if (deviationCase.caseId === 'DEV-04') {
              const reference = 'deviation-create-test-reference'
              await failNextDeviationWrite(
                page,
                `**/api/specification-item-deviations/${encodeURIComponent(fixture.itemRef)}`,
                reference,
              )
              await submit.press('Enter')
              await expectDeviationDialogError(page, dialog, reference)
              await expect(motivationField).toHaveValue(motivation)
            }
            await submit.click()
            await expect(dialog).toBeHidden()

            if (deviationCase.itemKind === 'specification-local') {
              await expect(
                detailPane.getByRole('button', { name: 'Granskning ↗' }),
              ).toBeVisible()
            } else {
              await assertDeviationStatus(detailPane, 'Utkast')
            }
            await expect(detailPane).toContainText(motivation)
          })

          await test.step('request review', async () => {
            await detailPane
              .getByRole('button', { name: 'Granskning ↗' })
              .click()
            await expectLatestDeviationState(request, fixture.itemRef, {
              isReviewRequested: 1,
              motivation,
            })
            if (deviationCase.itemKind === 'specification-local') {
              await expect(
                detailPane.getByRole('button', { name: '← Utkast' }),
              ).toBeVisible()
            } else {
              await assertDeviationStatus(detailPane, 'Granskning begärd')
            }
            await expect(
              detailPane.getByRole('button', {
                name: recordDecisionActionName,
              }),
            ).toHaveCount(0)
          })

          await test.step(`record a ${deviationCase.expectedStatus.toLowerCase()} decision as Reviewer`, async () => {
            const reviewerDetailPane = await openSpecificationFixtureRow(
              reviewer.page,
              fixture.uniqueId,
            )
            if (deviationCase.itemKind === 'specification-local') {
              await expect(
                reviewerDetailPane.getByRole('button', {
                  name: recordDecisionActionName,
                }),
              ).toBeVisible()
            } else {
              await assertDeviationStatus(
                reviewerDetailPane,
                'Granskning begärd',
              )
            }
            await expect(
              reviewerDetailPane.getByRole('button', { name: '← Utkast' }),
            ).toHaveCount(0)
            await reviewerDetailPane
              .getByRole('button', { name: recordDecisionActionName })
              .click()

            const decisionDialog = reviewer.page.getByRole('dialog', {
              name: 'Registrera beslut',
            })
            await decisionDialog
              .getByRole('radio', {
                name: deviationCase.radioLabel,
                exact: true,
              })
              .check()
            await decisionDialog
              .locator('#decision-motivation')
              .fill(decisionMotivation)
            if (deviationCase.action === 'approve') {
              await decisionDialog
                .getByLabel('Villkor för godkännandet', { exact: true })
                .fill('Veckovis behörighetskontroll')
              await decisionDialog
                .getByLabel('Ange slutdatum', { exact: true })
                .check()
              await decisionDialog
                .getByLabel('Gäller till och med', { exact: true })
                .fill('2099-09-30')
            }
            const submit = decisionDialog.getByRole('button', {
              name: 'Registrera beslut',
            })
            if (deviationCase.caseId === 'DEV-04') {
              const reference = 'deviation-decision-test-reference'
              await failNextDeviationWrite(
                reviewer.page,
                '**/api/deviations/*/decision',
                reference,
              )
              await submit.press('Enter')
              await expectDeviationDialogError(
                reviewer.page,
                decisionDialog,
                reference,
              )
              await expect(
                decisionDialog.locator('#decision-motivation'),
              ).toHaveValue(decisionMotivation)
              await expect(
                decisionDialog.getByLabel('Villkor för godkännandet', {
                  exact: true,
                }),
              ).toHaveValue('Veckovis behörighetskontroll')
              await expect(
                decisionDialog.getByLabel('Gäller till och med', {
                  exact: true,
                }),
              ).toHaveValue('2099-09-30')
            }
            await submit.click()
            await expect(decisionDialog).toBeHidden()

            if (deviationCase.action === 'approve') {
              const approved = reviewerDetailPane
                .getByRole('article', { name: motivation, exact: true })
                .first()
              await expect(approved).toContainText(
                'Gäller till och med 2099-09-30',
              )
              await approved
                .getByText('Registrerande information', { exact: true })
                .click()
              const decidedAt = requireTestValue(
                (await listDeviations(reviewerRequest, fixture.itemRef)).at(-1)
                  ?.decidedAt,
              )
              const localDecisionTime = new Intl.DateTimeFormat('sv', {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'America/New_York',
              }).format(new Date(decidedAt))
              await expect(approved).toContainText(localDecisionTime)
            }

            await assertDeviationStatus(
              reviewerDetailPane,
              deviationCase.expectedStatus,
            )
            await expect(reviewerDetailPane).toContainText(
              deviationCase.expectedStatus,
            )
            await expect(reviewerDetailPane).toContainText(decisionMotivation)
            await expect(
              reviewerDetailPane.getByRole('button', {
                name: recordDecisionActionName,
              }),
            ).toHaveCount(0)
            await expect(
              reviewerDetailPane.getByRole('button', { name: '← Utkast' }),
            ).toHaveCount(0)
            await expect(
              reviewerDetailPane.getByRole('button', {
                name: 'Redigera avsteg',
              }),
            ).toHaveCount(0)
            await expect(
              reviewerDetailPane.getByRole('button', {
                name: 'Ta bort avsteg',
              }),
            ).toHaveCount(0)
          })

          await test.step('verify persisted API state', async () => {
            const deviations = await listDeviations(request, fixture.itemRef)
            const latest = deviations.at(-1)

            expect(latest).toBeDefined()
            expect(latest?.decision).toBe(deviationCase.decision)
            expect(latest?.decisionMotivation).toBe(decisionMotivation)
            expect(latest?.isReviewRequested).toBe(1)
            expect(latest?.motivation).toBe(motivation)

            if (viewport.name === 'desktop') {
              const deviatedAfterDecision = await request.patch(
                `/api/requirements-specifications/${fixture.itemRef.startsWith('local:') ? MANUAL_SPECIFICATION_ID : SPECIFICATION_ID}/items/${encodeURIComponent(fixture.itemRef)}`,
                {
                  data: { specificationItemStatusId: 5 },
                },
              )
              if (deviationCase.decision === 1) {
                expect(deviatedAfterDecision.ok()).toBe(true)
              } else {
                await expectApiResponseStatus(
                  deviatedAfterDecision,
                  400,
                  `assign Deviated after rejection for ${fixture.itemRef}`,
                )
              }
            }
          })
        } finally {
          await reviewer.context.close()
          await reviewerRequest.dispose()
        }
      })
    }

    test('DEV-07: specification coauthors can request review but only reviewers can decide deviations', async ({
      browser,
    }, testInfo) => {
      referenceManualCase(testInfo)
      const fixture = {
        itemRef: 'lib:920001',
        uniqueId: 'PWT-SPEC-EDIT-SOURCE',
      }
      const motivation = `${fixture.uniqueId} ${viewport.name} authorization boundary`
      const decisionMotivation = `${fixture.uniqueId} ${viewport.name} reviewer decision`
      const coauthorRequest = await newRoleContext(
        testInfo,
        'specificationCoauthor',
      )
      const reviewerRequest = await newRoleContext(testInfo, 'reviewer')
      const noRolesRequest = await newRoleContext(testInfo, 'noRoles')
      const coauthor = await newRolePage(
        browser,
        testInfo,
        'specificationCoauthor',
        viewport,
      )
      let latestDeviationId: number | null = null

      try {
        await test.step('create a deviation and request review as specification coauthor', async () => {
          await closeLatestPendingDeviation(
            coauthorRequest,
            reviewerRequest,
            fixture.itemRef,
          )

          let detailPane = await openSpecificationFixtureRow(
            coauthor.page,
            fixture.uniqueId,
            {
              heading: MANUAL_SPECIFICATION_HEADING,
              specificationId: MANUAL_SPECIFICATION_ID,
            },
          )

          await detailPane
            .getByRole('button', { name: /^Begär (ett avsteg|förnyelse)$/ })
            .click()

          const dialog = coauthor.page.getByRole('dialog', {
            name: 'Begär ett avsteg',
          })
          await dialog.locator('#deviation-motivation').fill(motivation)
          await dialog
            .getByRole('button', { name: 'Registrera avsteg' })
            .click()
          await expect(dialog).toBeHidden()

          await expectLatestDeviationState(coauthorRequest, fixture.itemRef, {
            decision: null,
            isReviewRequested: 0,
            motivation,
          })

          detailPane = await openSpecificationFixtureRow(
            coauthor.page,
            fixture.uniqueId,
            {
              heading: MANUAL_SPECIFICATION_HEADING,
              specificationId: MANUAL_SPECIFICATION_ID,
            },
          )
          const deviationActions = detailPane
            .getByRole('button', { name: 'Redigera avsteg', exact: true })
            .locator('..')
          await deviationActions
            .getByRole('button', { name: 'Granskning ↗', exact: true })
            .click()
          await expectLatestDeviationState(coauthorRequest, fixture.itemRef, {
            decision: null,
            isReviewRequested: 1,
            motivation,
          })
          await assertDeviationStatus(detailPane, 'Granskning begärd')
          await expect(
            detailPane.getByRole('button', { name: '← Utkast' }),
          ).toHaveCount(1)
          await expect(
            detailPane.getByRole('button', { name: 'Registrera beslut' }),
          ).toHaveCount(0)

          const latest = (
            await listDeviations(coauthorRequest, fixture.itemRef)
          ).at(-1)
          if (!latest) {
            throw new Error(
              'Expected a latest deviation after requesting review',
            )
          }
          latestDeviationId = latest.id
        })

        await test.step('verify coauthor and no-role users cannot decide', async () => {
          if (latestDeviationId == null) {
            throw new Error('Expected latest deviation id before 403 checks')
          }

          const coauthorDecision = await coauthorRequest.post(
            `/api/deviations/${latestDeviationId}/decision`,
            {
              data: {
                decision: 1,
                decisionMotivation: 'Coauthor must not decide.',
              },
            },
          )
          await expectApiResponseStatus(
            coauthorDecision,
            403,
            'coauthor deviation decision',
          )

          const noRolesDecision = await noRolesRequest.post(
            `/api/deviations/${latestDeviationId}/decision`,
            {
              data: {
                decision: 1,
                decisionMotivation: 'No-role user must not decide.',
              },
            },
          )
          await expectApiResponseStatus(
            noRolesDecision,
            403,
            'no-role deviation decision',
          )
        })

        await test.step('record a reviewer decision', async () => {
          if (latestDeviationId == null) {
            throw new Error('Expected latest deviation id before decision')
          }

          await expectApiResponseOkWithRetry(
            `reviewer decision for deviation ${latestDeviationId}`,
            () =>
              reviewerRequest.post(
                `/api/deviations/${latestDeviationId}/decision`,
                {
                  data: {
                    decision: 1,
                    decisionMotivation,
                  },
                  timeout: 30_000,
                },
              ),
          )
          await expectLatestDeviationState(reviewerRequest, fixture.itemRef, {
            decision: 1,
            decisionMotivation,
            isReviewRequested: 1,
            motivation,
          })
        })
      } finally {
        await coauthor.context.close()
        await coauthorRequest.dispose()
        await reviewerRequest.dispose()
        await noRolesRequest.dispose()
      }
    })
  })
}
