import { expect, test } from '@playwright/test'
import { escapeRegExp } from '@/tests/helpers/common'
import {
  type AuthorizationFixture,
  createAuthorizationFixture,
  expectOk,
  expectStatus,
  HSA,
  newRoleContext,
  type RequirementAreaResponse,
  ROLE_STORAGE_STATE,
  referenceManualCase,
  seedAuthorizationResponsibilityPeople,
  verifyResponsibilityPerson,
} from '@/tests/support/authorization-test-helpers'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

let fixture: AuthorizationFixture

test.describe.configure({ mode: 'serial' })
test.use({
  storageState: ROLE_STORAGE_STATE.areaOwner,
  viewport: DESKTOP_VIEWPORT,
})

test.beforeAll(async ({ browserName: _browserName }, testInfo) => {
  fixture = await createAuthorizationFixture(testInfo)
})

test('AUTHZ-02: requirement area leads can manage their area and co-authors', async ({
  page,
}, testInfo) => {
  referenceManualCase(testInfo)
  const areaOwner = await newRoleContext(testInfo, 'areaOwner')
  const updatedDescription = `Updated by area lead ${Date.now()}`
  const originalCoAuthors = [HSA.areaCoauthor]
  const temporaryCoAuthor = HSA.admin

  try {
    await seedAuthorizationResponsibilityPeople()
    await page.route('**/api/hsa-person-lookup-capability', route =>
      route.fulfill({ body: '{"available":true}', status: 200 }),
    )
    await page.route(
      '**/api/requirement-responsibility-people/verify',
      async route => {
        const payload = route.request().postDataJSON() as Record<
          string,
          unknown
        >
        await route.continue({
          postData: JSON.stringify({ ...payload, mode: 'reuse_local' }),
        })
      },
    )
    const coAuthorLoadGate: { release?: () => void } = {}
    const coAuthorLoadStarted = new Promise<void>(resolve => {
      void page.route(
        `**/api/requirement-areas/${fixture.areaId}/co-authors`,
        async route => {
          if (
            route.request().method() === 'GET' &&
            coAuthorLoadGate.release === undefined
          ) {
            await new Promise<void>(loadResolve => {
              coAuthorLoadGate.release = loadResolve
              resolve()
            })
          }
          await route.continue()
        },
      )
    })
    const areaPrefixPattern = escapeRegExp(fixture.areaPrefix)

    await page.goto('/sv/requirement-areas')
    await expect(
      page.getByRole('heading', { level: 1, name: 'Kravområden' }),
    ).toBeVisible()

    const row = page.getByRole('row', { name: new RegExp(areaPrefixPattern) })
    await expect(row).toBeVisible()
    await expect(
      page.getByRole('columnheader', { name: 'Kravområdesmedförfattare' }),
    ).toHaveCount(1)
    await expect(row).toContainText('Olle AreaOwner')
    await expect(row).toContainText(HSA.areaOwner)
    const coAuthorCell = row.getByRole('cell').filter({
      hasText: 'Cora CoAuthor',
    })
    await expect(coAuthorCell).toHaveText('Cora CoAuthor')
    await expect(coAuthorCell).not.toContainText(HSA.areaCoauthor)
    const areaNameCell = row.getByRole('cell').filter({
      hasText: 'Behörighetsyta',
    })
    await expect(areaNameCell.getByRole('link')).toHaveCount(0)
    await expect(areaNameCell.getByRole('button')).toHaveCount(0)

    await test.step('keep every identity reachable on a narrow screen', async () => {
      await page.setViewportSize({ height: 812, width: 375 })
      const tableScroller = page.getByRole('table').locator('..')
      await expect
        .poll(() =>
          tableScroller.evaluate(
            element => element.scrollWidth > element.clientWidth,
          ),
        )
        .toBe(true)
      await coAuthorCell.scrollIntoViewIfNeeded()
      await expect(coAuthorCell).toHaveText('Cora CoAuthor')
      await expect(row).toContainText('Olle AreaOwner')
      await expect(row).toContainText(HSA.areaOwner)
      await page.setViewportSize(DESKTOP_VIEWPORT)
    })

    await row
      .getByRole('button', {
        name: `Redigera ${await areaNameCell.innerText()}`,
        exact: true,
      })
      .click()

    const form = page.locator('form').filter({ hasText: 'Kravområdesansvarig' })
    await expect(form).toBeVisible()
    await expect(
      form.getByRole('textbox', { name: 'Kravområdesansvarig' }),
    ).toHaveValue(HSA.areaOwner)
    await form.getByRole('button', { name: 'Byt kravområdesansvarig' }).click()
    const handover = page.getByRole('dialog', {
      name: 'Byt kravområdesansvarig',
    })
    await expect(
      handover.getByRole('textbox', {
        name: 'HSA-id för tidigare kravområdesansvarig',
      }),
    ).toHaveValue(HSA.areaOwner)
    await expect(
      handover.getByRole('textbox', {
        name: 'HSA-id för ny kravområdesansvarig',
      }),
    ).toHaveValue('')
    await handover.getByRole('button', { name: 'Avbryt' }).click()
    await form
      .getByRole('textbox', { name: 'Beskrivning' })
      .fill(updatedDescription)
    await form.getByRole('button', { name: 'Spara' }).click()
    await expect(form).toBeHidden()
    await expect(page.getByText(updatedDescription)).toBeVisible()

    await page.reload()
    await expect(page.getByText(updatedDescription)).toBeVisible()

    const updatedRow = page.getByRole('row', {
      // The modal isolates this visible row while co-author changes settle.
      includeHidden: true,
      name: new RegExp(areaPrefixPattern),
    })
    await updatedRow
      .getByRole('button', { name: 'Hantera medförfattare' })
      .click()
    const coAuthorsDialog = page.getByRole('dialog', {
      name: 'Kravområdesmedförfattare',
    })
    await expect(coAuthorsDialog).toBeVisible()
    await coAuthorLoadStarted
    await expect(coAuthorsDialog.getByRole('status')).toContainText(
      /Hämtar .*medförfattare/u,
    )
    coAuthorLoadGate.release?.()
    await expect(coAuthorsDialog.getByText(HSA.areaCoauthor)).toBeVisible()
    await expect(
      coAuthorsDialog.getByRole('textbox', { name: 'Medförfattares HSA-id' }),
    ).toBeVisible()
    await coAuthorsDialog
      .getByRole('textbox', { name: 'Medförfattares HSA-id' })
      .fill('admin1')
    await coAuthorsDialog.getByRole('button', { name: 'Hämta' }).click()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toBeVisible()
    await expect(updatedRow).toContainText('Ada Admin')
    await coAuthorsDialog
      .getByRole('row', { name: new RegExp(escapeRegExp(temporaryCoAuthor)) })
      .getByRole('button', { name: 'Ta bort' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Ta bort' })
      .getByRole('button', { name: 'Ta bort' })
      .click()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toHaveCount(0)
    await expect(updatedRow).not.toContainText('Ada Admin')
    await coAuthorsDialog.getByRole('button', { name: 'Stäng' }).last().click()
    await expect(coAuthorsDialog).toBeHidden()

    await updatedRow
      .getByRole('button', { name: 'Hantera medförfattare' })
      .click()
    await expect(coAuthorsDialog).toBeVisible()
    await expect(coAuthorsDialog.getByText(HSA.areaCoauthor)).toBeVisible()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toHaveCount(0)
    await coAuthorsDialog.getByRole('button', { name: 'Stäng' }).last().click()
    await expect(coAuthorsDialog).toBeHidden()

    const updateResponse = await areaOwner.put(
      `/api/requirement-areas/${fixture.areaId}`,
      {
        data: {
          description: updatedDescription,
        },
      },
    )
    await expectOk(updateResponse, 'area-owner requirement area update')
    const updatedArea = (await updateResponse.json()) as RequirementAreaResponse

    expect(updatedArea).toMatchObject({
      id: fixture.areaId,
      ownerHsaId: HSA.areaOwner,
    })

    const coAuthorsResponse = await areaOwner.get(
      `/api/requirement-areas/${fixture.areaId}/co-authors`,
    )
    await expectOk(coAuthorsResponse, 'area-owner co-author list')
    await expectStatus(
      await areaOwner.get('/api/admin/audit-events'),
      403,
      'area-owner action log read',
    )
  } finally {
    try {
      const verificationEvidence = await Promise.all(
        originalCoAuthors.map(hsaId =>
          verifyResponsibilityPerson(areaOwner, {
            hsaId,
            purpose: 'requirement_area_co_author',
            scopeId: fixture.areaId,
          }),
        ),
      )
      await areaOwner
        .put(`/api/requirement-areas/${fixture.areaId}/co-authors`, {
          data: {
            coAuthorHsaIds: originalCoAuthors,
            verificationEvidence,
          },
        })
        .catch(() => undefined)
    } finally {
      await areaOwner.dispose()
    }
  }
})
