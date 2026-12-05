import { expect, test } from '@playwright/test'
import { escapeRegExp } from '@/tests/helpers/common'
import {
  type AuthorizationFixture,
  createAuthorizationFixture,
  expectOk,
  expectStatus,
  HSA,
  newRoleContext,
  ROLE_STORAGE_STATE,
  referenceManualCase,
  type SpecificationResponse,
  seedAuthorizationResponsibilityPeople,
  verifyResponsibilityPerson,
} from '@/tests/support/authorization-test-helpers'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

let fixture: AuthorizationFixture

test.describe.configure({ mode: 'serial' })
test.use({
  storageState: ROLE_STORAGE_STATE.specificationResponsible,
  viewport: DESKTOP_VIEWPORT,
})

test.beforeAll(async ({ browserName: _browserName }, testInfo) => {
  fixture = await createAuthorizationFixture(testInfo)
})

test('AUTHZ-04: specification responsible users can manage assignments', async ({
  page,
}, testInfo) => {
  referenceManualCase(testInfo)
  const specificationResponsible = await newRoleContext(
    testInfo,
    'specificationResponsible',
  )
  const updatedPurpose = `Updated by responsible ${Date.now()}`
  const originalCoAuthors = [HSA.specificationCoauthor]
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
        `**/api/requirements-specifications/${fixture.specificationId}/co-authors`,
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

    await page.goto(`/sv/specifications/${fixture.specificationId}`)
    await expect(
      page.getByRole('heading', { level: 1, name: fixture.specificationName }),
    ).toBeVisible()
    await page.getByRole('button', { name: 'Redigera kravunderlag' }).click()
    const dialog = page.getByRole('dialog', {
      name: 'Redigera kravunderlag',
    })
    await expect(dialog).toBeVisible()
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

    await page.goto('/sv/specifications')
    const specificationNamePattern = escapeRegExp(fixture.specificationName)
    const row = page.getByRole('row', {
      name: new RegExp(specificationNamePattern),
    })
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: 'Hantera medförfattare' }).click()
    const coAuthorsDialog = page.getByRole('dialog', {
      name: 'Kravunderlagsmedförfattare',
    })
    await expect(coAuthorsDialog).toBeVisible()
    await coAuthorLoadStarted
    await expect(coAuthorsDialog.getByRole('status')).toContainText(
      /Hämtar .*medförfattare/u,
    )
    coAuthorLoadGate.release?.()
    await expect(
      coAuthorsDialog.getByText(HSA.specificationCoauthor),
    ).toBeVisible()
    await expect(
      coAuthorsDialog.getByRole('textbox', {
        name: 'Medförfattares HSA-id',
      }),
    ).toBeVisible()
    await coAuthorsDialog
      .getByRole('textbox', { name: 'Medförfattares HSA-id' })
      .fill('admin1')
    await coAuthorsDialog.getByRole('button', { name: 'Hämta' }).click()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toBeVisible()
    await coAuthorsDialog
      .getByRole('row', { name: new RegExp(escapeRegExp(temporaryCoAuthor)) })
      .getByRole('button', { name: 'Ta bort' })
      .click()
    await page
      .getByRole('alertdialog', { name: 'Ta bort' })
      .getByRole('button', { name: 'Ta bort' })
      .click()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toHaveCount(0)
    await coAuthorsDialog.getByRole('button', { name: 'Stäng' }).last().click()
    await expect(coAuthorsDialog).toBeHidden()

    await row.getByRole('button', { name: 'Hantera medförfattare' }).click()
    await expect(coAuthorsDialog).toBeVisible()
    await expect(
      coAuthorsDialog.getByText(HSA.specificationCoauthor),
    ).toBeVisible()
    await expect(coAuthorsDialog.getByText(temporaryCoAuthor)).toHaveCount(0)
    await coAuthorsDialog.getByRole('button', { name: 'Stäng' }).last().click()
    await expect(coAuthorsDialog).toBeHidden()

    const readResponse = await specificationResponsible.get(
      `/api/requirements-specifications/${fixture.specificationId}`,
      { timeout: 30_000 },
    )
    await expectOk(readResponse, 'specification responsible read')
    const specification = (await readResponse.json()) as SpecificationResponse

    expect(specification.permissions).toMatchObject({
      canEditContent: true,
      canManageAssignments: true,
      canUseAi: true,
    })

    await expectOk(
      await specificationResponsible.put(
        `/api/requirements-specifications/${fixture.specificationId}`,
        {
          data: {
            businessNeedsReference: updatedPurpose,
          },
        },
      ),
      'specification responsible metadata update',
    )

    const coAuthorsResponse = await specificationResponsible.get(
      `/api/requirements-specifications/${fixture.specificationId}/co-authors`,
      { timeout: 30_000 },
    )
    await expectOk(
      coAuthorsResponse,
      'specification responsible co-author read',
    )
    for (const [path, label] of [
      [
        `/api/requirements-specifications/${fixture.specificationId}/local-requirements/${fixture.localRequirementId}`,
        'specification responsible local requirement read',
      ],
      [
        `/api/specification-item-deviations/${encodeURIComponent(`local:${fixture.localRequirementId}`)}`,
        'specification responsible child deviation list',
      ],
      [
        `/api/specification-local-deviations/${fixture.localDeviationId}`,
        'specification responsible direct local deviation read',
      ],
    ] as const) {
      const childResponse = await specificationResponsible.get(path)
      await expectOk(childResponse, label)
      expect(childResponse.headers()['cache-control']).toBe('no-store')
    }
    await expectStatus(
      await specificationResponsible.get(
        `/api/requirements-specifications/${fixture.foreignSpecificationId}/local-requirements/${fixture.localRequirementId}`,
      ),
      403,
      'specification responsible foreign-parent child read',
    )
    await expectStatus(
      await specificationResponsible.get('/api/admin/audit-events'),
      403,
      'specification responsible action log read',
    )
    await expectStatus(
      await specificationResponsible.post('/api/privacy/erasure-preview', {
        data: { target: { hsaId: HSA.areaOwner } },
      }),
      403,
      'specification responsible privacy preview',
    )
    await test.step('transferring the only assignment removes the specification code from the title', async () => {
      // Use a disposable specification so the role-matrix fixture keeps its assignments.
      const created = await specificationResponsible.post(
        '/api/requirements-specifications',
        {
          data: {
            name: 'Title after responsibility transfer',
            specificationCode: `TRANSFER-${Date.now()}`,
            specificationLifecycleStatusId: 1,
          },
        },
      )
      await expectOk(
        created,
        'create specification for responsibility transfer',
      )
      const record = (await created.json()) as {
        id: number
        specificationCode: string
      }
      const admin = await newRoleContext(testInfo, 'admin')
      try {
        await page.goto(`/sv/specifications/${record.id}`)
        await expect(page).toHaveTitle(
          `${record.specificationCode} – Kravunderlag | Kravhantering`,
        )
        await page
          .getByRole('button', { name: 'Redigera kravunderlag', exact: true })
          .click()
        await page
          .getByRole('button', {
            name: 'Byt kravunderlagsansvarig',
            exact: true,
          })
          .click()
        const change = page.getByRole('dialog', {
          name: 'Byt kravunderlagsansvarig',
        })
        await change
          .getByRole('textbox', { name: 'Nya kravunderlagsansvarigs HSA-id' })
          .fill('admin1')
        await change.getByRole('button', { name: 'Hämta', exact: true }).click()
        await change
          .getByRole('button', {
            name: 'Byt kravunderlagsansvarig',
            exact: true,
          })
          .click()
        await expect(page).toHaveTitle('Kravunderlag | Kravhantering')
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          'Du har inte åtkomst till detta kravunderlag',
        )
      } finally {
        try {
          await expectOk(
            await admin.delete(`/api/requirements-specifications/${record.id}`),
            'delete transfer fixture',
          )
        } finally {
          await admin.dispose()
        }
      }
    })
  } finally {
    try {
      const verificationEvidence = await Promise.all(
        originalCoAuthors.map(hsaId =>
          verifyResponsibilityPerson(specificationResponsible, {
            hsaId,
            purpose: 'requirements_specification_co_author',
            scopeId: fixture.specificationId,
          }),
        ),
      )
      await specificationResponsible
        .put(
          `/api/requirements-specifications/${fixture.specificationId}/co-authors`,
          {
            data: {
              coAuthorHsaIds: originalCoAuthors,
              verificationEvidence,
            },
          },
        )
        .catch(() => undefined)
    } finally {
      await specificationResponsible.dispose()
    }
  }
})
