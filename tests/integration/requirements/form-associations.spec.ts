import { expect } from '@playwright/test'
import { expectApiResponseOk } from '@/tests/support/api-response-assertions'
import { tabTo } from '@/tests/support/keyboard-focus'
import { expectModalKeyboardIsolation } from '@/tests/support/modal-keyboard'
import { expectNormReferenceIdentifierHints } from '@/tests/support/norm-reference-form'
import { test, withVariantPage } from '@/tests/support/variant-page'

test('A11Y-02: keeps keyboard focus in the top dialog and restores it when closing', async ({
  page,
}) => {
  await page.goto('/sv/requirements/new')
  const trigger = page.getByRole('button', { name: 'Välj kravpaket' })
  await tabTo(page, trigger)
  await page.keyboard.press('Enter')
  const create = page.getByRole('dialog').getByRole('button', {
    name: 'Nytt kravpaket',
  })
  await tabTo(page, create)
  await page.keyboard.press('Enter')

  const form = page.getByRole('dialog', { name: 'Nytt kravpaket' })
  const name = form.getByRole('textbox', { name: /^Namn/ })
  const cancel = form.getByRole('button', { name: 'Avbryt', exact: true })
  await expectModalKeyboardIsolation(page, form)
  await name.fill('Osparat kravpaket')
  await tabTo(page, cancel)
  await page.keyboard.press('Enter')

  const confirmation = page.getByRole('alertdialog')
  const cancelDiscard = confirmation.getByRole('button', {
    name: 'Avbryt',
    exact: true,
  })
  await expect(cancelDiscard).toBeFocused()
  await expect(form).toHaveCount(0)
  await expectModalKeyboardIsolation(page, confirmation)
  await page.keyboard.press('Escape')
  await expect(cancel).toBeFocused()
  await expect(name).toHaveValue('Osparat kravpaket')

  await test.step('reopen the confirmation during its exit animation', async () => {
    await page.keyboard.press('Enter')
    await expect(cancelDiscard).toBeFocused()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Enter')
    await expect(cancelDiscard).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(
      confirmation.getByRole('button', { name: 'Bekräfta', exact: true }),
    ).toBeFocused()
    await page.keyboard.press('Enter')
  })
  await expect(create).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(trigger).toBeFocused()
  await expect(page.getByRole('main')).toHaveCount(1)
})

test('LIFE-22: removes archived associations without allowing them to be added again', async ({
  page,
  request,
}) => {
  const stamp = Date.now().toString()
  const packageName = `Arkiverat testpaket ${stamp}`
  const normReferenceId = `PWT-${stamp}`
  let packageId: number | undefined
  let normId: number | undefined
  let draftId: string | undefined
  const errors: unknown[] = []
  try {
    const area = await request.get('/api/requirement-areas')
    await expectApiResponseOk(area, 'load requirement areas')
    const { areas } = (await area.json()) as { areas: Array<{ id: number }> }
    const pack = await request.post('/api/requirement-packages', {
      data: {
        name: packageName,
        purposeAndScope: 'Tillfälligt arkiveringsprov',
      },
    })
    await expectApiResponseOk(pack, 'create an active package')
    packageId = ((await pack.json()) as { id: number }).id
    const norm = await request.post('/api/norm-references', {
      data: {
        name: `Arkiverad testnorm ${stamp}`,
        normReferenceId,
        reference: `PWT ${stamp}`,
        type: 'Standard',
        issuer: 'PWT',
      },
    })
    await expectApiResponseOk(norm, 'create an active norm reference')
    normId = ((await norm.json()) as { id: number }).id
    const draft = await request.post('/api/requirements', {
      data: {
        areaId: areas[0].id,
        description: `Arkiverade kopplingar ${stamp}`,
        requirementPackageIds: [packageId],
        normReferenceIds: [normId],
        verifiable: false,
      },
    })
    await expectApiResponseOk(
      draft,
      'save a draft with both active associations',
    )
    draftId = ((await draft.json()) as { requirement: { uniqueId: string } })
      .requirement.uniqueId
    await expectApiResponseOk(
      await request.post(`/api/requirement-packages/${packageId}/archive`),
      'archive the selected package',
    )
    await expectApiResponseOk(
      await request.post(`/api/norm-reference-actions/${normId}/archive`),
      'archive the selected norm reference',
    )

    const edit = `/sv/requirements/${draftId}/edit`
    await page.goto(edit)
    for (const [pickerName, selectedName] of [
      ['Välj kravpaket', packageName],
      ['Välj normreferenser', normReferenceId],
    ]) {
      await test.step(pickerName, async () => {
        const trigger = page.getByRole('button', {
          name: pickerName,
          exact: true,
        })
        const dialog = page.getByRole('dialog', { name: pickerName })
        await trigger.click()
        const selected = dialog.getByRole('rowgroup', { name: 'Redan valda' })
        const archived = selected
          .getByRole('row')
          .filter({ hasText: selectedName })
        await expect(archived).toContainText('Arkiverad')
        await expect(archived.getByRole('checkbox')).toBeChecked()
        await archived.getByRole('checkbox').uncheck()
        await dialog.getByRole('button', { name: 'Välj', exact: true }).click()
        await trigger.click()
        await expect(
          dialog.getByRole('row').filter({ hasText: selectedName }),
        ).toHaveCount(0)
        await expect(
          dialog
            .getByRole('rowgroup', { name: 'Ej valda' })
            .getByRole('checkbox')
            .first(),
        ).toBeEnabled()
        await dialog
          .getByRole('button', { name: 'Avbryt', exact: true })
          .click()
      })
    }
    await page.getByRole('button', { name: 'Spara', exact: true }).click()
    await expect(page).not.toHaveURL(edit)
    await page.goto(edit)
    await expect(page.getByText('Inga val ännu.', { exact: true })).toHaveCount(
      2,
    )
  } catch (error) {
    errors.push(error)
  } finally {
    if (draftId) {
      try {
        await expectApiResponseOk(
          await request.post(`/api/requirements/${draftId}/delete-draft`),
          'delete the test draft',
        )
      } catch (error) {
        errors.push(error)
      }
    }
    if (normId) {
      try {
        await expectApiResponseOk(
          await request.delete(`/api/norm-references/${normId}`),
          'delete the test norm reference',
        )
      } catch (error) {
        errors.push(error)
      }
    }
    if (packageId) {
      try {
        await expectApiResponseOk(
          await request.delete(`/api/requirement-packages/${packageId}`),
          'delete the test package',
        )
      } catch (error) {
        errors.push(error)
      }
    }
  }
  if (errors.length === 1) throw errors[0]
  if (errors.length > 1) {
    throw new AggregateError(
      errors,
      `Archived association test or cleanup failed\n${errors.join('\n')}`,
    )
  }
})

test('LIFE-23: allows at most 200 selections in either association picker', async ({
  browser,
}) => {
  const options = Array.from({ length: 201 }, (_, index) => ({
    id: index + 1,
    name: `Gränsprov ${String(index + 1).padStart(3, '0')}`,
  }))
  for (const [name, endpoint, property] of [
    ['Välj kravpaket', 'requirement-packages', 'requirementPackages'],
    ['Välj normreferenser', 'norm-references', 'normReferences'],
  ] as const) {
    await withVariantPage(browser, name, {}, async page => {
      const rows =
        endpoint === 'norm-references'
          ? options.map(row => ({ ...row, normReferenceId: `PWT-${row.id}` }))
          : options
      await page.route(`**/api/${endpoint}`, route =>
        route.fulfill({ json: { [property]: rows } }),
      )
      await page.goto('/sv/requirements/new')
      await page.getByRole('button', { name, exact: true }).click()
      const dialog = page.getByRole('dialog', { name })
      const choices = dialog.getByRole('checkbox', { name: /Gränsprov/u })
      await expect(choices).toHaveCount(201)
      for (const choice of (await choices.all()).slice(0, 200)) {
        await choice.check()
      }
      const selected = choices.first()
      const extra = choices.last()
      await expect(dialog.getByRole('status')).toContainText(
        '200 markerade i dialogen',
      )
      await expect(extra).toBeDisabled()
      await expect(extra).toHaveAccessibleDescription(/högst 200 värden/u)
      await expect(selected).toBeEnabled()
      await selected.uncheck()
      await expect(extra).toBeEnabled()
      await extra.check()
      await expect(dialog.getByRole('status')).toContainText(
        '200 markerade i dialogen',
      )
      await dialog.getByRole('button', { name: 'Välj', exact: true }).click()
      await expect(dialog).toHaveCount(0)
      await expect(
        page.getByText(/Du kan välja högst 200 värden/u),
      ).toHaveCount(1)
    })
  }
})

test('LIFE-01B: association drafts, fixed groups and nested creation persist through requirement save', async ({
  page,
  request,
}) => {
  const suffix = Date.now().toString()
  const packageName = `PWT-1349 package ${suffix}`
  const normName = `PWT-1349 norm ${suffix}`
  const reference = `PWT 2026:${suffix}`
  const normId = `PWT-2026-${suffix}`
  await page.goto('/sv/requirements/new')
  await test.step('cancel a draft and restore focus', async () => {
    const trigger = page.getByRole('button', { name: 'Välj kravpaket' })
    await expect(trigger).toBeEnabled()
    await trigger.focus()
    await trigger.press('Enter')
    const picker = page.getByRole('dialog')
    await expectModalKeyboardIsolation(page, picker)
    const first = picker.getByRole('checkbox').first()
    await expect(
      picker.getByText('0 markerade i dialogen', { exact: true }),
    ).toHaveCount(1)
    await first.check()
    await expect(
      picker.getByText('1 markerat i dialogen', { exact: true }),
    ).toHaveCount(1)
    await picker.getByRole('checkbox').nth(1).check()
    await expect(
      picker.getByText('2 markerade i dialogen', { exact: true }),
    ).toHaveCount(1)
    await picker.getByRole('searchbox').fill('no matching purpose')
    await picker.press('Escape')
    await expect(trigger).toBeFocused()
    await trigger.click()
    await expect(
      page.getByRole('dialog').getByRole('checkbox').first(),
    ).not.toBeChecked()
  })
  let createdRequirementId: string | undefined
  const createdIds: { kind: string; id: number }[] = []
  try {
    for (const kind of ['packages', 'norms'] as const) {
      await test.step(`create ${kind} above the picker and retain it after cancelling the draft`, async () => {
        const picker = page.getByRole('dialog')
        if (kind === 'norms') {
          await page
            .getByRole('button', { name: 'Välj normreferenser' })
            .press('Enter')
          await expectModalKeyboardIsolation(page, picker)
        }
        const search = picker.getByRole('searchbox')
        await search.fill('unmatched search')
        const createLabel =
          kind === 'packages' ? 'Nytt kravpaket' : 'Ny normreferens'
        const create = picker.getByRole('button', { name: createLabel })
        await create.click()
        await expect(page.getByRole('dialog')).toHaveAccessibleName(createLabel)
        await page
          .getByRole('dialog', { name: createLabel, exact: true })
          .getByRole('textbox')
          .first()
          .press('Escape')
        await expect(create).toBeFocused()
        await expect(search).toHaveValue('unmatched search')
        await create.click()
        const child = page.getByRole('dialog')
        await expect(child).toHaveAccessibleName(createLabel)
        await child
          .locator(`[id="association-create-${kind}-name"]`)
          .fill(kind === 'packages' ? packageName : normName)
        const cancel = child.getByRole('button', {
          name: 'Avbryt',
          exact: true,
        })
        const anchorElement = await cancel.elementHandle()
        if (!anchorElement) throw new Error('Expected cancel anchor')
        await cancel.click()
        const confirmation = page.getByRole('alertdialog')
        await expect(confirmation).toBeVisible()
        await expect(page.getByRole('dialog')).toHaveCount(0)
        await expect(confirmation).toHaveCSS('opacity', '1')
        await expect(
          confirmation.getByRole('button', { name: 'Avbryt', exact: true }),
        ).toBeFocused()
        await expect(child).toBeHidden()
        await expectModalKeyboardIsolation(page, confirmation)
        const anchorBox = await anchorElement.boundingBox()
        const confirmationBox = await confirmation.boundingBox()
        expect(anchorBox).not.toBeNull()
        expect(confirmationBox).not.toBeNull()
        if (anchorBox && confirmationBox) {
          expect(
            Math.min(
              Math.abs(confirmationBox.y - anchorBox.y - anchorBox.height),
              Math.abs(
                anchorBox.y - confirmationBox.y - confirmationBox.height,
              ),
            ),
          ).toBeLessThanOrEqual(9)
        }
        await page.keyboard.press('Escape')
        await expect(cancel).toBeFocused()
        await expect(
          child.locator(`[id="association-create-${kind}-name"]`),
        ).toHaveValue(kind === 'packages' ? packageName : normName)
        if (kind === 'packages') {
          await child
            .locator('#association-create-packages-purpose')
            .fill('Requirement form association persistence test')
          await expect(child).toContainText('Kravpaketsansvarig')
        } else {
          await expectNormReferenceIdentifierHints(
            child,
            'association-create-norms',
          )
          await child.locator('#association-create-norms-type').fill('Standard')
          await child
            .locator('#association-create-norms-reference')
            .fill(reference)
          await child.locator('#association-create-norms-issuer').fill('PWT')
        }
        const endpoint =
          kind === 'packages' ? 'requirement-packages' : 'norm-references'
        const responsePromise = page.waitForResponse(
          r =>
            r.url().endsWith(`/api/${endpoint}`) &&
            r.request().method() === 'POST',
        )
        let releaseSave: () => void = () => {}
        const saveGate = new Promise<void>(resolve => {
          releaseSave = resolve
        })
        const saveRoute = `**/api/${endpoint}`
        await page.route(saveRoute, async route => {
          if (route.request().method() === 'POST') await saveGate
          await route.continue()
        })
        try {
          const save = child.getByRole('button', { name: 'Spara', exact: true })
          await save.click()
          await expect(
            child.getByRole('button', { name: /^Sparar/ }),
          ).toBeDisabled()
          await page.keyboard.press('Escape')
          await expect(child).toHaveAccessibleName(createLabel)
          await expectModalKeyboardIsolation(page, child)
        } finally {
          releaseSave()
        }
        const response = await responsePromise
        await page.unroute(saveRoute)
        await expectApiResponseOk(response, `create ${kind}`)
        const created = await response.json()
        createdIds.push({ kind: endpoint, id: created.id })
        if (kind === 'norms') {
          expect(created).toMatchObject({
            normReferenceId: normId,
            reference,
            version: null,
          })
        }
        await expect(
          page
            .getByRole('dialog')
            .getByRole('status')
            .filter({ hasText: kind === 'packages' ? packageName : normName }),
        ).toHaveCount(1)
        await expect(search).toHaveValue('unmatched search')
        await search.fill('')
        const rowName =
          kind === 'packages' ? packageName : `${normId} ${normName}`
        const checkbox = page.getByRole('checkbox', {
          name: rowName,
          exact: true,
        })
        await expect(checkbox).toBeChecked()
        const selectedGroup = page.getByRole('rowgroup', {
          name: 'Redan valda',
        })
        await expect(
          selectedGroup.getByRole('checkbox', { name: rowName, exact: true }),
        ).toBeChecked()
        await checkbox.uncheck()
        await expect(
          selectedGroup.getByRole('checkbox', { name: rowName, exact: true }),
        ).not.toBeChecked()
        await checkbox.check()
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Avbryt', exact: true })
          .click()
        await page
          .getByRole('button', {
            name:
              kind === 'packages' ? 'Välj kravpaket' : 'Välj normreferenser',
          })
          .click()
        await expect(
          page.getByRole('checkbox', { name: rowName, exact: true }),
        ).not.toBeChecked()
        await page.getByRole('checkbox', { name: rowName, exact: true }).check()
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Välj', exact: true })
          .click()
      })
    }
    await test.step('save associations and edit with both destinations', async () => {
      const area = await request.get('/api/requirement-areas')
      await expectApiResponseOk(area, 'load requirement areas for the test')
      const areas = await area.json()
      await page.locator('#areaId').selectOption(String(areas.areas[0].id))
      await page.locator('#description').fill(`PWT-1349 requirement ${suffix}`)
      await page
        .getByRole('button', { name: 'Detaljsida', exact: true })
        .click()
      const savedPromise = page.waitForResponse(
        r =>
          r.url().endsWith('/api/requirements') &&
          r.request().method() === 'POST',
      )
      await page.getByRole('button', { name: 'Spara', exact: true }).click()
      const response = await savedPromise
      await expectApiResponseOk(response, 'save requirement with associations')
      const saved = await response.json()
      createdRequirementId = saved.requirement.uniqueId
      await expect(page).toHaveURL(
        new RegExp(`/requirements/${saved.requirement.uniqueId}`),
      )
      await page.goto(`/sv/requirements/${saved.requirement.uniqueId}/edit`)
      await expect(
        page.getByRole('group', { name: 'Kravpaket', exact: true }),
      ).toContainText(packageName)
      await expect(
        page.getByRole('group', { name: 'Normreferenser', exact: true }),
      ).toContainText(normId)
      await expect(
        page.getByRole('button', { name: 'Detaljsida', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true')
      await page.locator('#description').fill(`PWT-1349 edited ${suffix}`)
      await page.getByRole('button', { name: 'Listvy', exact: true }).click()
      await page.getByRole('button', { name: 'Spara', exact: true }).click()
      await expect(page).toHaveURL(/\/sv\/requirements(?:\?|$)/)
    })
  } finally {
    if (createdRequirementId) {
      const deleted = await request.post(
        `/api/requirements/${createdRequirementId}/delete-draft`,
      )
      await expectApiResponseOk(deleted, 'delete isolated test draft')
    }
    for (const item of createdIds.reverse()) {
      const response = await request.delete(`/api/${item.kind}/${item.id}`)
      await expectApiResponseOk(response, 'delete isolated association')
    }
  }
})

test('LIFE-01C: form selectors remain usable across widths, themes and navigation states', async ({
  browser,
}) => {
  for (const width of [320, 1440, 1920]) {
    await withVariantPage(browser, `${width}px`, {}, async page => {
      await page.setViewportSize({ width, height: width === 1920 ? 1080 : 900 })
      await page.goto('/sv/requirements/new')
      for (const dark of [false, true]) {
        for (const expanded of width === 320 ? [false] : [false, true]) {
          await test.step(`${dark ? 'dark' : 'light'}, ${expanded ? 'expanded' : 'collapsed'}`, async () => {
            await page.evaluate(
              ({ dark, expanded }) => {
                localStorage.setItem('theme', dark ? 'dark' : 'light')
                localStorage.setItem(
                  'requirements.navigationRail.expanded.v1',
                  expanded ? 'expanded' : 'collapsed',
                )
              },
              { dark, expanded },
            )
            await page.reload()
            const choose = page.getByRole('button', {
              name: 'Välj normreferenser',
            })
            await expect(choose).toBeEnabled()
            await expect(page.locator('form')).toHaveCSS('opacity', '1')
            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true)
            const text = await page.locator('#description').boundingBox()
            expect(text?.height).toBeGreaterThanOrEqual(100)
            if (width >= 1440) {
              const category = await page.locator('#categoryId').boundingBox()
              expect(category?.x).toBeGreaterThan(
                (text?.x ?? 0) + (text?.width ?? 0),
              )
              const save = await page
                .getByRole('button', { name: 'Spara', exact: true })
                .boundingBox()
              const destination = await page
                .getByRole('button', { name: 'Listvy', exact: true })
                .boundingBox()
              expect(
                Math.abs((save?.y ?? 0) - (destination?.y ?? 0)),
              ).toBeLessThan(5)
            }
            await page.screenshot({
              path: `test-results/1349-${width}-${dark}-${expanded}.png`,
              fullPage: true,
            })
            await choose.click()
            const dialog = page.getByRole('dialog')

            expect(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            ).toBe(true)
            const search = dialog.getByRole('searchbox')
            await expect(search).toBeFocused()
            const last = dialog.getByRole('button', {
              name: 'Välj',
              exact: true,
            })
            await last.focus()
            await page.keyboard.press('Tab')
            await expect(
              dialog.getByRole('button', { name: 'Stäng', exact: true }),
            ).toBeFocused()
            await dialog.press('Escape')
            await expect(choose).toBeFocused()
            await choose.click()
            const row = page
              .getByRole('dialog')
              .getByRole('row')
              .filter({ has: page.getByRole('checkbox') })
              .first()
            const normName = (
              await row.getByRole('cell').nth(2).innerText()
            ).trim()
            const checkbox = row.getByRole('checkbox')
            const label = await checkbox.getAttribute('aria-label')
            expect(label).toBeTruthy()
            await checkbox.check()
            await page
              .getByRole('dialog')
              .getByRole('button', { name: 'Välj', exact: true })
              .click()
            const badge = page.getByRole('button', {
              name: label ?? '',
              exact: true,
            })
            await expect(choose).toBeFocused()
            await page.keyboard.press('Tab')
            await expect(badge).toBeFocused()
            await expect(page.getByRole('tooltip')).toContainText(normName)
          })
        }
      }
    })
  }
})
