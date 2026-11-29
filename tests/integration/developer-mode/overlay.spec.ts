import { type Browser, expect, type Page } from '@playwright/test'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

const viewports = [
  { name: 'mobile', width: 375, height: 812 },
  { ...DESKTOP_VIEWPORT, name: 'desktop' },
]

test('DEVTOOLS-01: copies the area prefix from a co-author action', async ({
  page,
}) => {
  await page.goto('/sv/requirement-areas')
  const button = page.getByRole('button', {
    name: 'Hantera medförfattare för Drift',
    exact: true,
  })
  await button.focus()
  await page.keyboard.press('Control+Alt+Shift+H')
  await expect(page.getByTestId('developer-mode-badge')).toBeVisible()
  await button.hover()
  const chip = page.locator('[data-developer-mode-overlay-chip="true"]')
  await expect(chip).toContainText('table action: manage co-authors for DRF')
  await chip.click()
  await expect(
    page.locator('[data-developer-mode-toast="true"]'),
  ).toContainText('areas > table action: manage co-authors for DRF')
})

async function gotoRequirementsWhenReady(page: Page) {
  await page.goto('/sv/requirements')
  await expect(
    page.getByRole('button', { name: 'Filtrera efter Krav-ID' }),
  ).toBeVisible({
    timeout: 30_000,
  })
}

async function gotoRequirementInlineDetail(page: Page, requirementId: string) {
  await page.goto(
    `/sv/requirements?selected=${encodeURIComponent(requirementId)}`,
  )
  const rowButton = page.getByRole('button', {
    exact: true,
    name: requirementId,
  })
  await expect(rowButton).toBeVisible({ timeout: 30_000 })

  const expandedDetail = page.locator('[data-expanded-detail-cell]').first()
  await expect(expandedDetail).toBeVisible({ timeout: 30_000 })

  const requirementTextSection = page
    .locator(
      '[data-developer-mode-name="detail section"][data-developer-mode-value="requirement text"]',
    )
    .first()
  await expect(requirementTextSection).toBeVisible({ timeout: 30_000 })

  return { requirementTextSection, rowButton }
}

async function withOverlayViewports(
  browser: Browser,
  run: (page: Page) => Promise<void>,
) {
  for (const { name, ...viewport } of viewports) {
    await withVariantPage(
      browser,
      `overlay at ${viewport.width} × ${viewport.height} (${name})`,
      { viewport },
      async page => {
        await page.addInitScript(() => {
          globalThis.localStorage.clear()
          globalThis.sessionStorage.clear()
        })
        await run(page)
      },
    )
  }
}

test('DEVTOOLS-04: shows a context chip on hover and copies the requirement reference', async ({
  browser,
}) => {
  await withOverlayViewports(browser, async page => {
    const { requirementTextSection, rowButton } =
      await gotoRequirementInlineDetail(page, 'INT0001')

    await rowButton.focus()
    await page.keyboard.press('Control+Alt+Shift+H')

    await expect(page.getByTestId('developer-mode-badge')).toBeVisible()

    // Hover over the detail section and verify chip appears.
    await requirementTextSection.hover()
    const chip = page.locator('[data-developer-mode-overlay-chip="true"]')
    await expect(chip).toBeVisible()
    await expect(chip).toContainText('detail section: requirement text')

    await chip.click()

    await expect(
      page.locator('[data-developer-mode-toast="true"]'),
    ).toContainText(
      'requirements table > inline detail pane: INT0001 > detail section: requirement text',
    )
  })
})

test('DEVTOOLS-02: keeps developer mode active when navigating to admin', async ({
  browser,
}) => {
  for (const viewport of viewports) {
    await withVariantPage(
      browser,
      `navigation on ${viewport.name}`,
      { viewport: { width: viewport.width, height: viewport.height } },
      async page => {
        await page.addInitScript(() => {
          globalThis.localStorage.clear()
          globalThis.sessionStorage.clear()
        })

        await gotoRequirementsWhenReady(page)
        await page
          .getByRole('button', { name: 'Filtrera efter Krav-ID' })
          .focus()
        await page.keyboard.press('Control+Alt+Shift+H')

        await expect(page.getByTestId('developer-mode-badge')).toBeVisible()

        if (viewport.name === 'mobile') {
          await page.getByRole('button', { name: 'Öppna meny' }).click()
        }

        const settingsLink = page.getByRole('link', { name: 'Inställningar' })
        await expect(settingsLink).toBeVisible()
        await settingsLink.click()
        await expect(page).toHaveURL('/sv/admin')

        // Badge survives navigation.
        await expect(page.getByTestId('developer-mode-badge')).toBeVisible()

        // Hover over an admin tab to verify chip appears on the new page.
        const tab = page
          .locator('[data-developer-mode-name="edge tab"]')
          .first()
        await tab.hover()
        await expect(
          page.locator('[data-developer-mode-overlay-chip="true"]'),
        ).toBeVisible()
      },
    )
  }
})

test('DEVTOOLS-03: exposes specification report controls in developer mode', async ({
  browser,
}) => {
  await withOverlayViewports(browser, async page => {
    await page.goto('/sv/specifications/8')

    const itemPanel = page.locator(
      '[data-specification-detail-list-panel="items"]',
    )
    await expect(itemPanel).toBeVisible()
    // The controls render on the server before their handlers hydrate.
    // This action appears once the client has loaded the agreement context.
    await expect(
      itemPanel.getByRole('button', { name: 'Nytt unikt krav' }),
    ).toBeEnabled()
    await itemPanel.getByRole('button', { name: 'Fler åtgärder' }).click()
    const specificationReport = page.getByRole('menuitem', {
      name: 'Kravbilaga för upphandling',
    })
    await expect(specificationReport).toBeEnabled()
    await specificationReport.focus()
    await page.keyboard.press('Control+Alt+Shift+H')
    await expect(page.getByTestId('developer-mode-badge')).toBeVisible()

    await specificationReport.hover()
    const chip = page.locator('[data-developer-mode-overlay-chip="true"]')
    await expect(chip).toBeVisible()
    await expect(chip).toContainText('table action: report')
  })
})

test('DEVTOOLS-05: copies a reference from an annotated table header', async ({
  browser,
}) => {
  await withOverlayViewports(browser, async page => {
    await gotoRequirementInlineDetail(page, 'INT0001')

    const stickyHeader = page.locator(
      'thead th[data-developer-mode-name="column header"][data-developer-mode-value="requirement id"]',
    )
    await expect(stickyHeader).toBeVisible()
    await page.keyboard.press('Control+Alt+Shift+H')

    await expect(page.getByTestId('developer-mode-badge')).toBeVisible()
    // Hover the header padding, outside the nested sort/filter controls.
    await stickyHeader.hover({ position: { x: 8, y: 4 } })
    const chip = page.locator('[data-developer-mode-overlay-chip="true"]')
    await expect(chip).toContainText('column header: requirement id')

    await chip.click()

    await expect(
      page.locator('[data-developer-mode-toast="true"]'),
    ).toContainText('requirements table > column header: requirement id')
  })
})
