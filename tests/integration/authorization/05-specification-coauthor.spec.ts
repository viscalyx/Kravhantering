import { expect, type Page } from '@playwright/test'
import { stockholmDate } from '@/lib/specifications/agreement-dates'
import { escapeRegExp } from '@/tests/helpers/common'
import { expectApiResponseOk } from '@/tests/support/api-response-assertions'
import {
  type AuthorizationFixture,
  createAuthorizationFixture,
  expectOk,
  expectStatusCode,
  HSA,
  newRoleContext,
  ROLE_STORAGE_STATE,
  referenceManualCase,
  type SpecificationResponse,
} from '@/tests/support/authorization-test-helpers'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

let fixture: AuthorizationFixture

test.describe.configure({ mode: 'serial' })
test.use({
  storageState: ROLE_STORAGE_STATE.specificationCoauthor,
  viewport: DESKTOP_VIEWPORT,
})

test.beforeAll(async ({ browserName: _browserName }, testInfo) => {
  fixture = await createAuthorizationFixture(testInfo)
})

test('AUTHZ-05: specification co-authors can edit content but not delegate access', async ({
  page,
}, testInfo) => {
  referenceManualCase(testInfo)
  const specificationCoauthor = await newRoleContext(
    testInfo,
    'specificationCoauthor',
  )
  const updatedPurpose = `Updated by co-author ${Date.now()}`

  try {
    await page.goto(`/sv/specifications/${fixture.specificationId}`)
    await expect(
      page.getByRole('heading', { level: 1, name: fixture.specificationName }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Redigera kravunderlag' }).click()
    const dialog = page.getByRole('dialog', {
      name: 'Redigera kravunderlag',
    })
    await expect(dialog).toBeVisible()
    await expect(
      dialog.getByRole('button', { name: 'Byt kravunderlagsansvarig' }),
    ).toBeDisabled()
    await expect(
      dialog.getByRole('heading', { name: 'Kravunderlagsmedförfattare' }),
    ).toHaveCount(0)
    await dialog
      .getByRole('textbox', { name: 'Underlagssyfte' })
      .fill(updatedPurpose)
    await dialog.getByRole('button', { name: 'Spara' }).click()
    await expect(dialog).toBeHidden()
    const headerDescription = page.locator('#specification-header-description')
    await page
      .getByRole('button', { name: 'Fäll ut sidhuvud', exact: true })
      .click()
    await expect(headerDescription).toHaveText(updatedPurpose)

    await page.reload()
    await page
      .getByRole('button', { name: 'Fäll ut sidhuvud', exact: true })
      .click()
    await expect(headerDescription).toHaveText(updatedPurpose)

    const readResponse = await specificationCoauthor.get(
      `/api/requirements-specifications/${fixture.specificationId}`,
    )
    await expectOk(readResponse, 'specification co-author read')
    const specification = (await readResponse.json()) as SpecificationResponse

    expect(specification.permissions).toMatchObject({
      canEditContent: true,
      canManageAssignments: false,
      canUseAi: true,
    })

    await expectOk(
      await specificationCoauthor.put(
        `/api/requirements-specifications/${fixture.specificationId}`,
        {
          data: {
            businessNeedsReference: updatedPurpose,
          },
        },
      ),
      'specification co-author content update',
    )
    await expectStatusCode(
      await specificationCoauthor.put(
        `/api/requirements-specifications/${fixture.specificationId}/co-authors`,
        {
          data: {
            coAuthorHsaIds: [HSA.areaCoauthor],
            verificationEvidence: [],
          },
        },
      ),
      403,
      'forbidden',
      'specification co-author co-author update',
    )
    await expectStatusCode(
      await specificationCoauthor.put(
        `/api/requirements-specifications/${fixture.specificationId}/responsible`,
        {
          data: {
            responsibleHsaId: HSA.specificationResponsible,
            verificationEvidence: 'permission-check-evidence',
          },
        },
      ),
      403,
      'forbidden',
      'specification co-author responsible update',
    )
  } finally {
    await specificationCoauthor.dispose()
  }
})

test('AUTHZ-11: a specification assignment governs editing notes and saving selection answers', async ({
  browser,
}, testInfo) => {
  referenceManualCase(testInfo)
  const owner = await newRoleContext(testInfo, 'specificationResponsible')
  const targetIds = [fixture.specificationId, fixture.foreignSpecificationId]
  const [primary, foreign] = targetIds.map(id => `/sv/specifications/${id}`)
  const agreementEndpoint = (id: number) =>
    `/api/requirements-specifications/${id}/agreement`
  const agreementRef = (id: number) => `Rollprov ${id}`
  const draftReference = 'Rollprov arbetskopia'
  const cleanupErrors: unknown[] = []

  try {
    const requirement = await owner.get(
      `/api/requirements/${fixture.publishedRequirementId}`,
    )
    await expectOk(requirement, 'load the published library requirement')
    const { uniqueId: libraryId } = (await requirement.json()) as {
      uniqueId: string
    }
    for (const id of targetIds) {
      await expectOk(
        await owner.post(`/api/requirements-specifications/${id}/items`, {
          data: { requirementIds: [fixture.publishedRequirementId] },
        }),
        'link the library requirement',
      )
      await expectOk(
        await owner.post(agreementEndpoint(id), {
          data: {
            operation: 'establish',
            agreementReference: agreementRef(id),
            effectiveDate: '2020-01-01',
          },
        }),
        'establish the agreement for follow-up',
      )
    }

    const row = (page: Page) =>
      page
        .locator('[data-specification-detail-list-panel="items"]')
        .getByRole('button', {
          name: new RegExp(`^${escapeRegExp(libraryId)}\\b`),
        })
    async function openLibraryRow(page: Page) {
      const button = row(page)
      await expect(async () => {
        if ((await button.getAttribute('aria-expanded')) !== 'true')
          await button.click()
        await expect(button).toHaveAttribute('aria-expanded', 'true', {
          timeout: 1_500,
        })
      }).toPass({ timeout: 15_000 })
    }
    async function chooseAgreement(page: Page, reference: string) {
      await page
        .getByRole('button', { name: 'Fäll ut sidhuvud', exact: true })
        .click()
      await page
        .getByRole('button', { name: 'Välj avtal', exact: true })
        .click()
      const selector = page.getByRole('dialog', {
        name: 'Välj avtal',
        exact: true,
      })
      await selector
        .getByRole('button', {
          name: new RegExp(`^${escapeRegExp(reference)} ·`),
        })
        .click()
      await expect(selector).toHaveCount(0)
      await expect(
        page
          .getByText(/^Avtal:?$/, { exact: true })
          .and(page.getByRole('term'))
          .locator('..'),
      ).toContainText(reference)
    }
    async function openQuestions(page: Page) {
      const tab = page.getByRole('tab', {
        name: 'Kravurvalsfrågor',
        exact: true,
      })
      const expand = page.getByRole('button', {
        name: 'Öppna Kravbibliotek',
        exact: true,
      })
      await expect(tab.or(expand).first()).toBeVisible()
      if (await expand.isVisible()) await expand.click()
      await tab.click()
    }
    const editNote = (page: Page) =>
      page.getByRole('button', { name: 'Redigera anteckning', exact: true })
    const answer = (page: Page, label: RegExp) =>
      page
        .locator('[id^="selection-question-"]')
        .filter({ hasText: 'DRF-KUF001' })
        .getByRole('radio', { name: label })
    const firstOption = /^Egen drift\/on-premises/u
    const secondOption = /^Molndrift/u
    const adaNote = 'Adas testanteckning'
    const foreignNote = 'Testanteckning i det andra underlaget'
    const changes = [
      [
        'specificationResponsible',
        fixture.foreignSpecificationId,
        foreignNote,
        secondOption,
      ],
      [
        'specificationResponsible',
        fixture.specificationId,
        'Petras testanteckning',
        firstOption,
      ],
      [
        'specificationCoauthor',
        fixture.specificationId,
        'Signes testanteckning',
        secondOption,
      ],
      ['admin', fixture.specificationId, adaNote, firstOption],
    ] as const
    async function expectSavedContent(
      page: Page,
      note: string,
      option: RegExp,
    ) {
      await openLibraryRow(page)
      await expect(page.getByText(note, { exact: true })).toHaveCount(1)
      await openQuestions(page)
      await expect(answer(page, option)).toBeChecked()
    }

    for (const [role, specificationId, note, option] of changes) {
      await withVariantPage(
        browser,
        `save ${note}`,
        { storageState: ROLE_STORAGE_STATE[role] },
        async page => {
          await page.goto(`/sv/specifications/${specificationId}`)
          await openLibraryRow(page)
          await editNote(page).click()
          const dialog = page.getByRole('dialog', {
            name: 'Redigera anteckning',
          })
          await dialog.getByRole('textbox', { name: 'Anteckning' }).fill(note)
          await dialog
            .getByRole('button', { name: 'Spara', exact: true })
            .click()
          await expect(dialog).toHaveCount(0)
          await openQuestions(page)
          const choice = answer(page, option)
          const [saved] = await Promise.all([
            page.waitForResponse(
              response =>
                response.request().method() === 'PUT' &&
                new URL(response.url()).pathname.startsWith(
                  `/api/requirements-specifications/${specificationId}/requirement-selection-answers/`,
                ),
            ),
            choice.check(),
          ])
          await expectApiResponseOk(saved, 'save the selection answer')

          await page.reload()
          await expectSavedContent(page, note, option)
        },
      )
    }

    const futureDate = new Date()
    futureDate.setUTCDate(futureDate.getUTCDate() + 2)
    await expectOk(
      await owner.post(agreementEndpoint(fixture.specificationId), {
        data: {
          operation: 'create_draft',
          agreementReference: draftReference,
          effectiveDate: stockholmDate(futureDate),
        },
      }),
      'create a removable working copy of the first agreement',
    )

    for (const [role, path] of [
      ['noRoles', primary],
      ['areaOwner', primary],
      ['specificationCoauthor', foreign],
    ] as const) {
      await withVariantPage(
        browser,
        `${role} cannot open the specification`,
        {
          storageState: ROLE_STORAGE_STATE[role],
        },
        async page => {
          await page.goto(path)
          await expect(
            page.getByText('Du har inte åtkomst till detta kravunderlag'),
          ).toHaveCount(1)
          await expect(editNote(page)).toHaveCount(0)
        },
      )
    }

    const markLibraryRow = (page: Page) =>
      page.getByRole('checkbox', { name: `Markera ${libraryId}`, exact: true })
    const removeSelection = (page: Page) =>
      page.getByRole('button', { name: 'Ta bort valda (1)', exact: true })
    await withVariantPage(
      browser,
      'reviewer cannot change or remove content',
      {
        storageState: ROLE_STORAGE_STATE.reviewer,
      },
      async page => {
        await page.goto(primary)
        await chooseAgreement(page, agreementRef(fixture.specificationId))
        await expectSavedContent(page, adaNote, firstOption)
        await expect(editNote(page)).toHaveCount(0)
        await answer(page, secondOption).click()
        await expect(
          page
            .getByRole('tabpanel', { name: 'Kravurvalsfrågor' })
            .getByRole('alert'),
        ).toHaveCount(1)
        await page.reload()
        await chooseAgreement(page, draftReference)
        await expect(row(page)).toHaveCount(1)
        await expect(markLibraryRow(page)).toHaveCount(0)
        await expect(removeSelection(page)).toHaveCount(0)
      },
    )

    await withVariantPage(
      browser,
      'administrator verifies the saved content of both specifications',
      {
        storageState: ROLE_STORAGE_STATE.admin,
      },
      async page => {
        await page.goto(primary)
        await chooseAgreement(page, draftReference)
        await markLibraryRow(page).check()
        await expect(removeSelection(page)).toBeEnabled()
        await markLibraryRow(page).uncheck()
        await page.goto(primary)
        await chooseAgreement(page, agreementRef(fixture.specificationId))
        await expectSavedContent(page, adaNote, firstOption)
        await page.goto(foreign)
        await expectSavedContent(page, foreignNote, secondOption)
      },
    )
  } finally {
    try {
      // The serial suite owns these generated specifications and has completed its other case.
      // Agreement updates and specification deletion touch shared SQL tables.
      // Clean up serially so the two fixture transactions do not deadlock.
      for (const id of targetIds) {
        try {
          const endpoint = agreementEndpoint(id)
          const response = await expectOk(
            await owner.get(endpoint),
            'read the temporary agreements before cleanup',
          )
          const { agreements } = (await response.json()) as {
            agreements: Array<{
              agreementReference: string
              id: number
              state: string
            }>
          }
          const draft = agreements.find(
            agreement =>
              agreement.agreementReference === draftReference &&
              agreement.state === 'draft',
          )
          if (draft) {
            await expectOk(
              await owner.post(endpoint, {
                data: { operation: 'discard', agreementId: draft.id },
              }),
              'discard the temporary agreement draft',
            )
          }
          const current = agreements.find(
            agreement =>
              agreement.agreementReference === agreementRef(id) &&
              agreement.state === 'current',
          )
          if (current) {
            await expectOk(
              await owner.post(endpoint, {
                data: {
                  operation: 'end',
                  agreementId: current.id,
                  endDate: stockholmDate(new Date()),
                  reason: 'Städning efter Playwright',
                },
              }),
              'end the temporary agreement',
            )
          }
          await expectOk(
            await owner.delete(`/api/requirements-specifications/${id}`),
            'delete the temporary specification',
          )
        } catch (error) {
          cleanupErrors.push(error)
        }
      }
      if (cleanupErrors.length) {
        await testInfo.attach('Fixture cleanup errors', {
          body: cleanupErrors.map(String).join('\n'),
        })
      }
    } finally {
      await owner.dispose()
    }
  }
  if (cleanupErrors.length)
    throw new AggregateError(
      cleanupErrors,
      'Could not clean up the authorization fixtures',
    )
})
