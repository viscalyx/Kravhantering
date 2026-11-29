import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { expect, type Locator, type Page } from '@playwright/test'
import { build } from 'esbuild'
import { delay, escapeRegExp } from '@/tests/helpers/common'
import { referenceManualCases } from '@/tests/support/authorization-test-helpers'
import { deferRoute } from '@/tests/support/deferred-route'
import { countDetailRequests } from '@/tests/support/detail-request-counter'
import {
  expectVerticalScroll,
  recordVerticalScroll,
} from '@/tests/support/scroll-recording'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

// cSpell:ignore requestfailed

async function openRequirementDetail(
  page: Page,
  uniqueId = 'INT0001',
): Promise<Locator> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(
      `/sv/requirements?selected=${encodeURIComponent(uniqueId)}`,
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

async function filterRequirementId(
  page: Page,
  uniqueId: string,
  locale: 'en' | 'sv' = 'sv',
) {
  const filterButtonName =
    locale === 'en' ? 'Filter by Requirement ID' : 'Filtrera efter Krav-ID'
  const textboxName = locale === 'en' ? 'Requirement ID' : 'Krav-ID'

  await page.getByRole('button', { name: filterButtonName }).click()
  await page.getByRole('textbox', { name: textboxName }).fill(uniqueId)
  await page.keyboard.press('Enter')
  await expect(
    page.getByRole('button', {
      name: new RegExp(`^${escapeRegExp(uniqueId)}\\b`, 'u'),
    }),
  ).toHaveCount(1)
}

async function collapsePackageFilter(page: Page) {
  const packageFilter = page.getByRole('button', {
    name: 'Filtrera kravpaket',
  })
  await packageFilter.press('Escape')
  await expect(packageFilter).toHaveAttribute('aria-expanded', 'false')
}

async function visiblePointerPoint(target: Locator) {
  await expect(target).toBeVisible()
  return target.evaluate(element => {
    element.scrollIntoView({ block: 'center', inline: 'center' })

    const rect = element.getBoundingClientRect()
    const firstX = Math.max(1, Math.ceil(rect.left) + 1)
    const lastX = Math.min(window.innerWidth - 1, Math.floor(rect.right) - 1)
    const firstY = Math.max(1, Math.ceil(rect.top) + 1)
    const lastY = Math.min(window.innerHeight - 1, Math.floor(rect.bottom) - 1)

    for (let y = firstY; y <= lastY; y += 1) {
      for (let x = firstX; x <= lastX; x += 1) {
        const hit = document.elementFromPoint(x, y)
        if (hit === element || (hit && element.contains(hit))) return { x, y }
      }
    }

    throw new Error('Requirement row button has no hit-testable pointer point.')
  })
}

async function expectRequirementDetailRoute(
  page: Page,
  path: string,
  expectedUrl: RegExp,
  uniqueId = 'INT0001',
) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.goto(path, { timeout: 30_000, waitUntil: 'domcontentloaded' })
    await expect(page).toHaveURL(expectedUrl, { timeout: 30_000 })

    try {
      await expect(
        page.getByRole('heading', { name: new RegExp(escapeRegExp(uniqueId)) }),
      ).toBeVisible({ timeout: 30_000 })
      return
    } catch (error) {
      if (attempt === 2) throw error
      await delay(750 * (attempt + 1))
    }
  }

  throw new Error(`Requirement detail route ${path} did not load.`)
}

test.describe('Requirements library', () => {
  test.setTimeout(120_000)
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('REQ-01: requirements library loads seeded requirements and opens detail metadata', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')
    await test.step('filter the requirements library by ID', async () => {
      await filterRequirementId(page, 'INT0001')
    })

    await test.step('verify the pending-version indicator', async () => {
      const table = page.getByRole('table', { name: 'Lista över krav' })
      const requirementRow = table
        .getByRole('button', { name: /^INT0001\b/u })
        .locator('xpath=ancestor::tr[1]')
      const pendingVersionIndicator = requirementRow.getByRole('img', {
        name: 'Det arbetas på en ny version',
      })

      await expect(table).toBeVisible()
      await expect(pendingVersionIndicator).toBeVisible()
      await expect(pendingVersionIndicator).toHaveAttribute(
        'title',
        'Det arbetas på en ny version',
      )
      await expect(pendingVersionIndicator.locator('svg')).toBeVisible()
      await expect
        .poll(() => pendingVersionIndicator.evaluate(node => node.textContent))
        .toBe('')
      await expect(pendingVersionIndicator).toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      )
    })

    await test.step('open the requirement detail pane', async () => {
      const detailPane = await openRequirementDetail(page, 'INT0001')
      await expect(detailPane).toContainText('Kravtext')
      await expect(detailPane).toContainText('Kravområde')
    })
  })

  test('A11Y-06: linked requirements and return to top respect reduced motion', async ({
    page,
  }) => {
    await page.addInitScript(recordVerticalScroll)

    const navigate = (preference: 'no-preference' | 'reduce') =>
      test.step(preference, async () => {
        const behavior = preference === 'reduce' ? 'instant' : 'smooth'
        await page.emulateMedia({ reducedMotion: preference })
        const detail = await openRequirementDetail(page)
        await expect(page.locator('html')).toHaveCSS(
          'scroll-behavior',
          preference === 'reduce' ? 'auto' : 'smooth',
        )
        await expectVerticalScroll(page, behavior)
        await expect(detail).toBeInViewport()
        await expect(detail).toContainText('Kravtext')
        const detailTop = await detail.evaluate(
          element => element.getBoundingClientRect().top,
        )

        const documentTop = await page.evaluate(() => {
          const target = window.scrollY - 400
          window.scrollTo({ top: target })
          return target
        })
        await expectVerticalScroll(page, behavior)
        expect(await page.evaluate(() => window.scrollY)).toBe(documentTop)

        await page.getByRole('button', { name: 'Till toppen' }).click()
        await expectVerticalScroll(page, behavior)
        const tableTop = await page.evaluate(() => window.scrollY)
        expect(tableTop).toBeLessThan(500)
        return { detailTop, tableTop }
      })

    const smooth = await navigate('no-preference')
    const reduced = await navigate('reduce')
    expect(reduced.detailTop).toBeCloseTo(smooth.detailTop, 0)
    expect(reduced.tableTop).toBe(smooth.tableTop)
  })

  test('REQ-21: intent prefetch is cancelled, reused, and never duplicated', async ({
    page,
  }) => {
    await page.clock.install()
    const detailRequests = await countDetailRequests(
      page,
      /\/api\/requirements\/\d+$/u,
    )
    const rowButton = page.getByRole('button', { name: /^INT0001\b/u })

    await test.step('open and filter the requirement library', async () => {
      await page.goto('/sv/requirements')
      await filterRequirementId(page, 'INT0001')
      await collapsePackageFilter(page)
    })

    await test.step('cancel short hover and reuse the held pointer prefetch', async () => {
      const pointer = await visiblePointerPoint(rowButton)
      // Drive the 150 ms intent timer independently of mouse command latency.
      await page.clock.pauseAt(Date.now() + 1_000)
      await page.mouse.move(pointer.x, pointer.y)
      await page.clock.runFor(75)
      await page.mouse.move(0, 0)
      await page.clock.runFor(200)
      expect(detailRequests.count).toBe(0)

      const heldRequest = detailRequests.holdNext()
      await page.mouse.move(pointer.x, pointer.y)
      await page.clock.runFor(200)
      await heldRequest.started
      await page.mouse.click(pointer.x, pointer.y)
      expect(detailRequests.count).toBe(1)
      heldRequest.release()

      const detailPaneId = await rowButton.getAttribute('aria-controls')
      expect(detailPaneId).toBeTruthy()
      await expect(page.locator(`#${detailPaneId}`)).toContainText('Kravtext')
      expect(detailRequests.count).toBe(1)
    })
  })

  test('REQ-65: keyboard focus prefetches and reuses one detail request', async ({
    page,
  }) => {
    const detailRequests = await countDetailRequests(
      page,
      /\/api\/requirements\/\d+$/u,
    )
    const rowButton = page.getByRole('button', { name: /^INT0001\b/u })

    await test.step('open and filter the requirement library', async () => {
      await page.goto('/sv/requirements')
      await filterRequirementId(page, 'INT0001')
      await collapsePackageFilter(page)
    })

    await test.step('reuse the held keyboard-focus prefetch', async () => {
      const heldRequest = detailRequests.holdNext()
      await rowButton.focus()
      await heldRequest.started
      await rowButton.click()
      expect(detailRequests.count).toBe(1)
      heldRequest.release()

      const detailPaneId = await rowButton.getAttribute('aria-controls')
      expect(detailPaneId).toBeTruthy()
      await expect(page.locator(`#${detailPaneId}`)).toContainText('Kravtext')
      expect(detailRequests.count).toBe(1)
    })
  })

  test('REQ-66: immediate click opens detail without a delayed duplicate request', async ({
    page,
  }) => {
    const detailRequests = await countDetailRequests(
      page,
      /\/api\/requirements\/\d+$/u,
    )
    const rowButton = page.getByRole('button', { name: /^INT0001\b/u })

    await test.step('open and filter the requirement library', async () => {
      await page.goto('/sv/requirements')
      await filterRequirementId(page, 'INT0001')
      await collapsePackageFilter(page)
    })

    await test.step('open directly without scheduling a duplicate', async () => {
      const pointer = await visiblePointerPoint(rowButton)
      await page.mouse.click(pointer.x, pointer.y)
      const detailPaneId = await rowButton.getAttribute('aria-controls')
      expect(detailPaneId).toBeTruthy()
      await expect(page.locator(`#${detailPaneId}`)).toContainText('Kravtext')
      expect(detailRequests.count).toBe(1)
    })
  })

  test('REQ-67: an invalid continuation cursor refreshes and announces the list', async ({
    page,
  }) => {
    let firstPageRequests = 0
    await page.goto('/sv/requirements')
    await expect(
      page.getByRole('table', { name: 'Lista över krav' }),
    ).toBeVisible()
    const baseline = await page.evaluate(async () => {
      const response = await fetch(
        '/api/requirements?limit=200&locale=sv&sortBy=uniqueId&sortDirection=desc&statuses=3',
      )
      if (!response.ok) {
        throw new Error(
          `Failed to load cursor test baseline: ${response.status}`,
        )
      }
      return (await response.json()) as {
        pagination: Record<string, unknown>
        requirements: unknown[]
      }
    })

    await page.route('**/api/requirements?*', async route => {
      const requestUrl = new URL(route.request().url())
      if (requestUrl.searchParams.has('cursor')) {
        await route.fulfill({
          contentType: 'application/json',
          json: { code: 'invalid_cursor', error: 'Invalid cursor' },
          status: 400,
        })
        return
      }

      firstPageRequests += 1
      if (firstPageRequests === 1) {
        await route.fulfill({
          json: {
            ...baseline,
            pagination: {
              ...baseline.pagination,
              hasMore: true,
              nextCursor: 'stale-cursor',
            },
          },
        })
        return
      }

      await route.fulfill({ json: baseline })
    })

    await page.getByRole('button', { name: 'Sortera efter Krav-ID' }).click()
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))

    await expect(
      page.getByRole('status').filter({
        hasText: 'Kravlistan ändrades och lästes in på nytt från början.',
      }),
    ).toBeVisible({ timeout: 30_000 })
    expect(firstPageRequests).toBeGreaterThanOrEqual(2)
  })

  test('REQ-02: language switch keeps the requirements table usable', async ({
    page,
  }) => {
    const context = 'tag=one&tag=two&empty=&text=%C3%A5%26%2B%23%3D%25#notes'
    const row = page.getByRole('button', { name: /^INT0001\b/ })
    await test.step('open the deep link and wait for selection hydration', async () => {
      await page.goto(`/sv/requirements?selected=INT0001&${context}`)
      await expect(row).toHaveAttribute('aria-expanded', 'true')
      await expect(page).toHaveURL(`/sv/requirements?${context}`)
    })
    await test.step('switch to English with the same requirement open', async () => {
      await page.getByRole('button', { name: 'Byt språk' }).click()
      await expect(page).toHaveURL(`/en/requirements?${context}`)
      await expect(
        page.getByRole('table', { name: 'Requirements list' }),
      ).toHaveCount(1)
      await expect(row).toHaveAttribute('aria-expanded', 'true')
    })
    await test.step('switch back and use the localized table', async () => {
      await page.getByRole('button', { name: 'Switch language' }).click()
      await expect(page).toHaveURL(`/sv/requirements?${context}`)
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toHaveCount(1)
      await expect(row).toHaveAttribute('aria-expanded', 'true')
      await filterRequirementId(page, 'INT0001')
      await expect(
        page.getByRole('button', { name: 'Ta bort INT0001' }),
      ).toHaveCount(1)
    })
  })

  test('REQ-68: a pending deep link yields to the row selected before switching language', async ({
    page,
  }) => {
    const row = page.getByRole('button', { name: /^INT0001\b/ })
    await page.goto('/sv/requirements')
    await expect(row).toHaveAttribute('aria-expanded', 'false')
    const pending = await deferRoute(
      page,
      '**/api/requirements/INT0002',
      async route => {
        const response = await route.fetch()
        await expect(response).toBeOK()
        await route.fulfill({ response })
      },
    )
    try {
      await test.step('open a deep link while the current table is mounted', async () => {
        await page.evaluate(() =>
          window.history.pushState(
            null,
            '',
            '?selected=&selected=INT0002&tag=library#notes',
          ),
        )
        await pending.requestStarted
      })
      await test.step('select a different row and switch before the response arrives', async () => {
        await row.click()
        await expect(row).toHaveAttribute('aria-expanded', 'true')
        await page.getByRole('button', { name: 'Byt språk' }).click()
        await expect(
          page.getByRole('button', { name: 'Switch language' }),
        ).toBeVisible()
        pending.fulfill()
      })
    } finally {
      await pending.cleanup()
    }
    await test.step('keep the selected row and URL after the delayed response', async () => {
      await expect(row).toHaveAttribute('aria-expanded', 'true')
      await expect(page).toHaveURL(
        '/en/requirements?selected=&tag=library#notes',
      )
    })
  })

  test('REQ-03: requirement filters and the package chooser preserve keyboard focus and OR queries', async ({
    page,
  }, testInfo) => {
    const developerModeMarkersEnabled =
      testInfo.config.configFile?.endsWith('playwright.prodlike.config.ts') !==
      true
    const band = page.getByRole('group', { exact: true, name: 'Kravpaket' })
    const trigger = band.getByRole('button', {
      name: 'Filtrera kravpaket',
    })
    const packageFilterTitle = band.locator(
      '[data-requirement-package-filter-title="true"]',
    )
    const packageFilterDivider = band.locator(
      '[data-requirement-package-filter-divider="true"]',
    )
    const packageFilterSelections = band.locator(
      '[data-requirement-package-filter-selections="true"]',
    )
    let availableButtons: Locator
    let chooser: Locator

    await test.step('verify filter presentation and static package controls', async () => {
      await page.goto('/sv/requirements')

      await page.getByRole('button', { name: 'Filtrera efter Krav-ID' }).click()
      await page.getByRole('textbox', { name: 'Krav-ID' }).fill('INT0001')
      await page.keyboard.press('Enter')
      await page.mouse.move(0, 0)
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')

      await expect(
        page.getByRole('button', { name: /^INT0001\b/ }),
      ).toHaveCount(1)
      await expect(
        page.getByRole('button', { name: /^INT0002\b/ }),
      ).toHaveCount(0)

      await page.getByRole('button', { name: 'Ta bort INT0001' }).click()
      await expect(
        page.getByRole('button', { name: 'Ta bort INT0001' }),
      ).toHaveCount(0)
      // Clear hover from the filter interaction before checking the closed chooser.
      await page.mouse.move(0, 0)

      await expect(band).toContainText('Inget kravpaketsfilter aktivt')
      if (developerModeMarkersEnabled) {
        await expect(band).toHaveAttribute(
          'data-developer-mode-name',
          'requirements package filter',
        )
      }
      await expect(packageFilterTitle).toHaveText('Kravpaket')
      await expect(packageFilterDivider).toHaveAttribute(
        'data-requirement-package-filter-divider',
        'true',
      )
      await expect(packageFilterSelections).toContainText(
        'Inget kravpaketsfilter aktivt',
      )
      await expect
        .poll(() =>
          packageFilterTitle.evaluate(
            title =>
              title.nextElementSibling?.querySelector(
                'button[aria-controls]',
              ) !== null,
          ),
        )
        .toBe(true)
      const packageTitleFontSize = await packageFilterTitle.evaluate(
        title => getComputedStyle(title).fontSize,
      )
      const columnTitleFontSize = await page
        .locator('[data-requirement-header-label="uniqueId"]')
        .evaluate(title => getComputedStyle(title).fontSize)
      expect(packageTitleFontSize).toBe(columnTitleFontSize)
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await expect(trigger).toHaveAttribute('aria-controls')
      if (developerModeMarkersEnabled) {
        await expect(trigger).toHaveAttribute(
          'data-developer-mode-name',
          'filter button',
        )
        await expect(trigger).toHaveAttribute(
          'data-developer-mode-value',
          'requirement package',
        )
      }
    })

    await test.step('open and dismiss the chooser with pointer interactions', async () => {
      await band.hover()
      chooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })
      await expect(chooser).toBeVisible()
      if (developerModeMarkersEnabled) {
        await expect(chooser).toHaveAttribute(
          'data-developer-mode-name',
          'requirements package chooser',
        )
      }
      availableButtons = chooser.getByRole('button')
      const availableNames = (await availableButtons.allTextContents()).map(
        name => name.trim(),
      )
      expect(availableNames.length).toBeGreaterThan(3)
      expect(availableNames).toEqual(
        [...availableNames].sort((left, right) =>
          left.localeCompare(right, 'sv', { sensitivity: 'base' }),
        ),
      )
      await expect(availableButtons.first()).toHaveAttribute(
        'aria-pressed',
        'false',
      )
      const tooltipPackageName = availableNames[0] as string
      await availableButtons.first().hover()
      const packageTooltip = page.getByRole('tooltip')
      await expect(packageTooltip).toContainText(tooltipPackageName)
      await expect(packageTooltip).toHaveAttribute('popover', 'manual')
      await expect
        .poll(() =>
          packageTooltip.evaluate(element => element.matches(':popover-open')),
        )
        .toBe(true)

      await page.mouse.move(0, 0)
      await expect(chooser).toHaveCount(0)
    })

    await test.step('navigate the chooser with the keyboard', async () => {
      await trigger.focus()
      await page.keyboard.press('Enter')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      chooser = page.getByRole('group', { name: 'Tillgängliga kravpaket' })
      await expect(chooser).toBeVisible()
      await trigger.focus()
      await page.keyboard.press('Tab')
      await expect(chooser.locator('button:focus')).toHaveCount(1)
      await chooser.getByRole('button').first().focus()
      await page.keyboard.press('Shift+Tab')
      await expect(trigger).toBeFocused()
      await expect(
        page.getByRole('tooltip').filter({ hasText: /^Filtrera kravpaket$/u }),
      ).toHaveCount(0)
    })

    await test.step('mutate package selections and preserve focus', async () => {
      const selectedPackageIds: string[] = []
      const selectedPackageNames: string[] = []
      for (let selectionIndex = 0; selectionIndex < 3; selectionIndex += 1) {
        availableButtons = chooser.getByRole('button')
        const addButton = availableButtons.first()
        const packageId = await addButton.getAttribute(
          'data-requirement-package',
        )
        const packageName = (await addButton.textContent())?.trim()
        const nextButtonName = (
          await availableButtons.nth(1).textContent()
        )?.trim()
        expect(packageId).not.toBeNull()
        expect(packageName).toBeTruthy()
        expect(nextButtonName).toBeTruthy()

        const requestPromise = page.waitForRequest(request => {
          const url = new URL(request.url())
          return (
            url.pathname === '/api/requirements' &&
            url.searchParams
              .getAll('requirementPackageIds')
              .includes(packageId as string)
          )
        })
        await addButton.click()
        const filterRequest = await requestPromise
        selectedPackageIds.push(packageId as string)
        selectedPackageNames.push(packageName as string)
        expect(
          new URL(filterRequest.url()).searchParams.getAll(
            'requirementPackageIds',
          ),
        ).toEqual(selectedPackageIds)

        await expect(
          band.getByRole('button', {
            name: `Ta bort ${packageName} från kravpaketsfiltret`,
          }),
        ).toHaveAttribute('aria-pressed', 'true')
        await expect(
          chooser.getByRole('button', {
            name: `Lägg till ${nextButtonName} i kravpaketsfiltret`,
          }),
        ).toBeFocused()
        await expect(
          page
            .locator('p[aria-live="polite"]')
            .filter({ hasText: `${packageName} har lagts till` }),
        ).toHaveCount(1)
        await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      }

      const selectedButtons = band.getByRole('button', {
        name: /^Ta bort .+ från kravpaketsfiltret$/u,
      })
      await expect(selectedButtons).toHaveCount(3)
      expect(
        (await selectedButtons.allTextContents()).map(name => name.trim()),
      ).toEqual(
        [...selectedPackageNames].sort((left, right) =>
          left.localeCompare(right, 'sv', { sensitivity: 'base' }),
        ),
      )
      await expect(
        trigger.locator('[data-filter-count-badge="true"]'),
      ).toHaveText('3')
      const [titleBox, dividerBox, selectedPackageBox, compactBandBox] =
        await Promise.all([
          packageFilterTitle.boundingBox(),
          packageFilterDivider.boundingBox(),
          selectedButtons.first().boundingBox(),
          band.boundingBox(),
        ])
      expect(titleBox).not.toBeNull()
      expect(dividerBox).not.toBeNull()
      expect(selectedPackageBox).not.toBeNull()
      expect(compactBandBox).not.toBeNull()
      expect(selectedPackageBox?.x ?? 0).toBeGreaterThan(dividerBox?.x ?? 0)
      expect(
        Math.abs(
          (titleBox?.y ?? 0) +
            (titleBox?.height ?? 0) / 2 -
            ((selectedPackageBox?.y ?? 0) +
              (selectedPackageBox?.height ?? 0) / 2),
        ),
      ).toBeLessThanOrEqual(1)
      expect(
        compactBandBox?.height ?? Number.POSITIVE_INFINITY,
      ).toBeLessThanOrEqual(48)

      const nextSelectedName = (
        await selectedButtons.nth(2).textContent()
      )?.trim()
      await selectedButtons.nth(1).click()
      await expect(
        band.getByRole('button', {
          name: `Ta bort ${nextSelectedName} från kravpaketsfiltret`,
        }),
      ).toBeFocused()

      await band.getByRole('button', { name: 'Rensa alla kravpaket' }).click()
      await expect(trigger).toBeFocused()
      await expect(band).toContainText('Inget kravpaketsfilter aktivt')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    await test.step('close the chooser with keyboard and focus transitions', async () => {
      await page.keyboard.press('Enter')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await page.keyboard.press('Space')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
      await page.keyboard.press('Escape')
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await expect(trigger).toBeFocused()

      await trigger.click()
      const destination = page.getByRole('button', {
        name: 'Kolumner',
      })
      await destination.click()
      await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      await expect(destination).toBeFocused()
      await page.keyboard.press('Escape')
    })

    await test.step('combine archived status and historical package queries', async () => {
      await filterRequirementId(page, 'INT0002')
      await page.getByRole('button', { name: 'Ta bort INT0002' }).click()

      // Clearing the chip can leave the pointer over the package-filter band.
      await page.mouse.move(0, 0)
      await collapsePackageFilter(page)
      const statusTrigger = page.getByRole('button', {
        name: 'Filtrera efter Status',
      })
      await expect(statusTrigger).toHaveAttribute('aria-expanded', 'false')
      await statusTrigger.click()
      await expect(statusTrigger).toHaveAttribute('aria-expanded', 'true')
      await page.getByRole('button', { name: 'Rensa' }).press('Enter')
      const firstStatus = page
        .locator('label')
        .filter({ has: page.getByRole('checkbox', { name: 'Arkiverad' }) })
      const statusPanel = firstStatus.locator('..')
      await expect(statusPanel.getByRole('checkbox').first()).toBeFocused()
      const archivedStatusRequest = page.waitForRequest(request => {
        const url = new URL(request.url())
        return (
          url.pathname === '/api/requirements' &&
          url.searchParams.getAll('statuses').length === 1
        )
      })
      await page.getByRole('checkbox', { name: 'Arkiverad' }).check()
      const archivedRequest = await archivedStatusRequest
      expect(
        new URL(archivedRequest.url()).searchParams.getAll('statuses'),
      ).toHaveLength(1)

      await trigger.click()
      chooser = page.getByRole('group', { name: 'Tillgängliga kravpaket' })
      const historicalPackage = chooser.getByRole('button', {
        name: /PWT-MANUAL källpaket/u,
      })
      const historicalPackageId = await historicalPackage.getAttribute(
        'data-requirement-package',
      )
      expect(historicalPackageId).toBe('920001')

      const historicalPackageRequest = page.waitForRequest(request => {
        const url = new URL(request.url())
        return (
          url.pathname === '/api/requirements' &&
          url.searchParams
            .getAll('requirementPackageIds')
            .includes(historicalPackageId ?? '') &&
          url.searchParams.getAll('statuses').length === 1
        )
      })
      await historicalPackage.click()
      await historicalPackageRequest
      await expect(
        page.getByRole('button', { name: /^PWT-LIFE-RESTORE\b/u }),
      ).toHaveCount(1)
    })
  })

  test('REQ-69: keyboard opening focuses a filter option in the library', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')
    await expect(
      page.getByRole('button', { name: 'Filtrera kravpaket' }),
    ).toBeEnabled()
    await page.locator('[data-column-picker-trigger="true"]').click()
    await page
      .locator('[data-column-picker-option="qualityCharacteristic"] input')
      .check()
    await page.keyboard.press('Escape')

    for (const [label, variant, key] of [
      ['Kravområde', 'flat', 'Enter'],
      ['Kvalitetsegenskap', 'grouped', 'Space'],
    ] as const) {
      await test.step(`open and revisit the ${label} filter`, async () => {
        const trigger = page.getByRole('button', {
          name: `Filtrera efter ${label}`,
        })
        const panel = page.locator(`[data-filter-variant="${variant}"]`)
        const options = panel.getByRole('checkbox')
        await trigger.press(key)
        await expect(options.first()).toBeFocused()
        await page.keyboard.press('Tab')
        const second = options.nth(1)
        await expect(second).toBeFocused()
        await page.keyboard.press('Space')
        await expect(second).toBeChecked()
        await page.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
        await trigger.press(key)
        await expect(second).toBeFocused()
        await expect(
          panel.getByRole('checkbox', { checked: true }),
        ).toHaveCount(1)
        await page.keyboard.press('Shift+Tab')
        await expect(options.first()).toBeFocused()
        await page.keyboard.press('Space')
        await page.keyboard.press('Escape')
        await trigger.press(key)
        await expect(options.first()).toBeFocused()
        await expect(
          panel.getByRole('checkbox', { checked: true }),
        ).toHaveCount(2)
        await page.keyboard.press('Shift+Tab')
        await expect(panel.getByRole('button', { name: 'Rensa' })).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(panel.locator(':focus')).toHaveCount(0)
        await options.last().focus()
        await page.keyboard.press('Tab')
        await expect(panel.locator(':focus')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await expect(trigger).toHaveAttribute('aria-expanded', 'false')
        await expect(trigger).toBeFocused()
      })
    }
  })

  test('REQ-70: a selection filter keeps keyboard navigation inside its dialog', async ({
    page,
  }, testInfo) => {
    // Both application tables live on pages. Mount the same filter and FormModal
    // together here so this journey can also be repeated in a browser manually.
    const html = testInfo.outputPath('filter-dialog.html')
    await build({
      entryPoints: ['tests/support/selection-filter-dialog.tsx'],
      bundle: true,
      define: { 'process.env.NODE_ENV': '"production"' },
      minify: true,
      outfile: testInfo.outputPath('filter-dialog.js'),
    })
    await writeFile(
      html,
      '<!doctype html><html lang="sv"><meta charset="utf-8"><title>Kolumnfilter</title><body><script src="filter-dialog.js"></script></body></html>',
    )
    const open = page.getByRole('button', { name: 'Öppna dialog' })
    const dialog = page.getByRole('dialog', { name: 'Kolumnfilter' })
    const trigger = dialog.getByRole('button', {
      name: 'Filtrera efter Kvalitetsegenskap',
    })
    for (const grouped of [true, false]) {
      await page.goto(pathToFileURL(html).href)
      await page
        .getByRole('checkbox', { name: 'Gruppera alternativ' })
        .setChecked(grouped)
      await open.press('Enter')
      await trigger.press('Enter')
      const option = dialog.getByRole('checkbox', { name: 'Svarstid' })
      await expect(option).toBeFocused()
      await test.step('leave the panel in both directions and dismiss it before its dialog', async () => {
        await page.keyboard.press('Shift+Tab')
        await expect(trigger).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(option).toBeFocused()
        await page.keyboard.press('Tab')
        await expect(
          dialog.getByRole('button', { name: 'Stäng' }),
        ).toBeFocused()
        await page.keyboard.press('Shift+Tab')
        await expect(option).toBeFocused()
        await page.keyboard.press('Space')
        await page.keyboard.press('Escape')
        await expect(trigger).toBeFocused()
        await expect(trigger).toHaveAttribute('aria-expanded', 'false')
        await page.keyboard.press('Escape')
        await expect(open).toBeFocused()
        await expect(dialog).toHaveCount(0)
      })
      await test.step('open a panel without options before and after clearing a stale selection', async () => {
        await open.press('Enter')
        await dialog
          .getByRole('button', { name: 'Dölj alternativ' })
          .press('Enter')
        await trigger.press('Space')
        await expect(
          dialog.getByRole('button', { name: 'Rensa' }),
        ).toBeFocused()
        await page.keyboard.press('Enter')
        await expect(trigger).toBeFocused()
        await trigger.press('Enter')
        await expect(trigger).toHaveAttribute('aria-expanded', 'true')
        await expect(trigger).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(trigger).toHaveAttribute('aria-expanded', 'false')
      })
    }
  })

  test('REQ-03a: text filters keep focus while confirming composed text', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')

    for (const label of ['Krav-ID', 'Kravtext']) {
      await test.step(`confirm composed text in ${label}`, async () => {
        const trigger = page.getByRole('button', {
          name: `Filtrera efter ${label}`,
        })
        await trigger.click()
        await page.mouse.move(0, 0)
        const textbox = page.getByRole('textbox', { exact: true, name: label })
        await expect(textbox).toBeFocused()

        // Exercise both native event shapes in the browser. The manual case
        // checks candidate conversion with an operating-system input method.
        for (const { value, ...composition } of [
          { isComposing: true, keyCode: 13, value: 'にほん' },
          { isComposing: false, keyCode: 229, value: '日本' },
        ]) {
          await textbox.fill(value)
          const wasNotCanceled = await textbox.evaluate(
            (input, init) =>
              input.dispatchEvent(
                new KeyboardEvent('keydown', {
                  ...init,
                  bubbles: true,
                  cancelable: true,
                  key: 'Enter',
                }),
              ),
            composition,
          )
          expect(wasNotCanceled).toBe(true)
          await expect(textbox).toBeFocused()
          await expect(textbox).toHaveValue(value)
        }

        await page.keyboard.press('Enter')
        await expect(textbox).toHaveCount(0)
        await expect(trigger).toBeFocused()
        const removeFilter = page.getByRole('button', { name: 'Ta bort 日本' })
        await expect(removeFilter).toHaveCount(1)
        await removeFilter.press('Enter')
      })
    }
  })

  test('REQ-71: column-search clear control keeps a 24 CSS-pixel target at responsive widths', async ({
    page,
  }) => {
    for (const viewport of [
      DESKTOP_VIEWPORT,
      { height: 720, width: 375 },
      { height: 320, width: 375 },
    ]) {
      await test.step(`configure the ${viewport.width} by ${viewport.height} viewport`, async () => {
        await page.setViewportSize(viewport)
        await page.goto('/sv/requirements')
        await page.mouse.move(0, 0)
        await page.keyboard.press('Escape')

        await page
          .getByRole('button', { name: 'Filtrera efter Krav-ID' })
          .click()
        const textbox = page.getByRole('textbox', { name: 'Krav-ID' })
        await textbox.fill('INT0001')
      })

      await test.step('verify and activate the column-filter target size', async () => {
        const textbox = page.getByRole('textbox', { name: 'Krav-ID' })
        const clearButton = page.getByRole('button', { name: 'Rensa' })
        await page.mouse.move(0, 0)
        await expect(
          page.getByRole('group', { name: 'Tillgängliga kravpaket' }),
        ).toBeHidden()
        await expect(clearButton).toBeVisible()

        const clearButtonBox = await clearButton.boundingBox()
        expect(clearButtonBox).not.toBeNull()
        expect(clearButtonBox?.height ?? 0).toBeGreaterThanOrEqual(24)
        expect(clearButtonBox?.width ?? 0).toBeGreaterThanOrEqual(24)

        await clearButton.press('Enter')
        await expect(textbox).toHaveValue('')
        await expect(textbox).toBeFocused()
      })

      const band = page.getByRole('group', {
        exact: true,
        name: 'Kravpaket',
      })
      const trigger = band.getByRole('button', {
        name: 'Filtrera kravpaket',
      })
      const chooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })

      await test.step('position the package chooser within the viewport', async () => {
        await trigger.click()
        const bandBox = await band.boundingBox()
        const chooserBox = await chooser.boundingBox()
        expect(bandBox).not.toBeNull()
        expect(chooserBox).not.toBeNull()
        expect((bandBox?.x ?? -1) >= 0).toBe(true)
        expect((bandBox?.x ?? 0) + (bandBox?.width ?? 0)).toBeLessThanOrEqual(
          viewport.width,
        )
        expect((chooserBox?.x ?? -1) >= 0).toBe(true)
        expect(
          (chooserBox?.x ?? 0) + (chooserBox?.width ?? 0),
        ).toBeLessThanOrEqual(viewport.width)
        expect(Math.abs((chooserBox?.width ?? 0) - (bandBox?.width ?? 0))).toBe(
          0,
        )
      })

      await test.step('verify package-filter target sizes', async () => {
        const packageButton = chooser.getByRole('button').first()
        const packageButtonBox = await packageButton.boundingBox()
        const triggerBox = await trigger.boundingBox()
        expect(
          Math.round(packageButtonBox?.height ?? 0),
        ).toBeGreaterThanOrEqual(24)
        expect(Math.round(packageButtonBox?.width ?? 0)).toBeGreaterThanOrEqual(
          24,
        )
        expect(Math.round(triggerBox?.height ?? 0)).toBeGreaterThanOrEqual(24)
        expect(Math.round(triggerBox?.width ?? 0)).toBeGreaterThanOrEqual(24)
      })

      if (viewport.height === 320) {
        let selectedButtons: Locator

        await test.step('wrap available and selected packages across rows', async () => {
          const chooserMetrics = await chooser.evaluate(element => ({
            clientHeight: element.clientHeight,
            scrollHeight: element.scrollHeight,
          }))
          expect(chooserMetrics.scrollHeight).toBeGreaterThan(
            chooserMetrics.clientHeight,
          )
          const chooserRows = await chooser
            .getByRole('button')
            .evaluateAll(
              buttons =>
                new Set(
                  buttons.map(button =>
                    Math.round(button.getBoundingClientRect().top),
                  ),
                ).size,
            )
          expect(chooserRows).toBeGreaterThan(1)

          for (
            let selectionIndex = 0;
            selectionIndex < 7;
            selectionIndex += 1
          ) {
            await chooser.getByRole('button').first().click()
          }
          selectedButtons = band.getByRole('button', {
            name: /^Ta bort .+ från kravpaketsfiltret$/u,
          })
          await expect(selectedButtons).toHaveCount(7)
          const selectedRows = await selectedButtons.evaluateAll(
            buttons =>
              new Set(
                buttons.map(button =>
                  Math.round(button.getBoundingClientRect().top),
                ),
              ).size,
          )
          expect(selectedRows).toBeGreaterThan(1)
        })

        await test.step('reposition the chooser below the grown package band', async () => {
          await expect
            .poll(async () => {
              const [currentBandBox, currentChooserBox] = await Promise.all([
                band.boundingBox(),
                chooser.boundingBox(),
              ])
              return Math.abs(
                (currentChooserBox?.y ?? 0) -
                  ((currentBandBox?.y ?? 0) + (currentBandBox?.height ?? 0)),
              )
            })
            .toBeLessThanOrEqual(1)
          await expect
            .poll(async () => {
              const [currentBandBox, currentTableHeaderBox] = await Promise.all(
                [
                  band.boundingBox(),
                  page
                    .locator('[data-sticky-table-header="true"]')
                    .boundingBox(),
                ],
              )
              return (
                (currentTableHeaderBox?.y ?? 0) -
                ((currentBandBox?.y ?? 0) + (currentBandBox?.height ?? 0))
              )
            })
            .toBeGreaterThanOrEqual(0)
        })

        await test.step('dismiss the tooltip after removing its package', async () => {
          const previousSelectedButton = selectedButtons.nth(5)
          const lastSelectedButton = selectedButtons.nth(6)
          await lastSelectedButton.hover()
          await expect(page.getByRole('tooltip')).toBeVisible()
          await lastSelectedButton.click()
          await expect(previousSelectedButton).toBeFocused()
          await expect(page.getByRole('tooltip')).toHaveCount(0)
        })
      }

      await test.step('close the chooser before the next viewport', async () => {
        await page.keyboard.press('Escape')
        await expect(chooser).toHaveCount(0)
      })
    }
  })

  test('REQ-72: empty, all-selected, localized, and focus-exit package states remain understandable', async ({
    page,
  }) => {
    let band: Locator
    let chooser: Locator
    let releaseCatalog: (() => void) | undefined
    let trigger: Locator
    const catalogGate = new Promise<void>(resolve => {
      releaseCatalog = resolve
    })

    await test.step('show the package catalog loading state while loading', async () => {
      await page.route('**/api/requirement-packages', async route => {
        await catalogGate
        await route.fulfill({ json: { requirementPackages: [] } })
      })
      await page.goto('/sv/requirements')

      await expect(
        page.getByRole('button', { name: 'Filtrera efter Krav-ID' }),
      ).toHaveCount(1)
      band = page.getByRole('group', { exact: true, name: 'Kravpaket' })
      await expect(band).toHaveAttribute('aria-busy', 'true')
      await expect(band.getByRole('status')).toHaveText('Läser in kravpaket…')
      await expect(
        band.getByRole('button', { name: 'Filtrera kravpaket' }),
      ).toHaveCount(0)
    })

    await test.step('show a disabled package filter for an empty catalog', async () => {
      releaseCatalog?.()

      band = page.getByRole('group', {
        exact: true,
        name: 'Kravpaket',
      })
      await expect(band).toContainText(
        'Det finns inga kravpaket att filtrera på',
      )
      await expect(
        band.getByRole('button', { name: 'Filtrera kravpaket' }),
      ).toBeDisabled()
    })

    await test.step('show the package catalog failure state when loading fails', async () => {
      await page.unroute('**/api/requirement-packages')
      await page.route('**/api/requirement-packages', async route => {
        await route.fulfill({
          json: { error: 'Package catalog unavailable' },
          status: 500,
        })
      })
      await page.reload()
      band = page.getByRole('group', { exact: true, name: 'Kravpaket' })
      await expect(band.getByRole('status')).toHaveText(
        'Kravpaketen kunde inte läsas in.',
      )
      await expect(
        band.getByRole('button', { name: 'Filtrera kravpaket' }),
      ).toHaveCount(0)
    })

    await test.step('select every package in stable localized order', async () => {
      await page.unroute('**/api/requirement-packages')
      await page.route('**/api/requirement-packages', async route => {
        await route.fulfill({
          json: {
            requirementPackages: [
              {
                id: 2,
                name: 'Alfa',
                purposeAndScope: 'Det andra likvärdiga namnet.',
              },
              {
                id: 1,
                name: 'alfa',
                purposeAndScope: null,
              },
            ],
          },
        })
      })
      await page.reload()

      band = page.getByRole('group', { exact: true, name: 'Kravpaket' })
      trigger = band.getByRole('button', { name: 'Filtrera kravpaket' })
      await trigger.click()
      chooser = page.getByRole('group', {
        name: 'Tillgängliga kravpaket',
      })
      await expect(chooser.getByRole('button')).toHaveCount(2)
      const stableOrder = await chooser
        .getByRole('button')
        .evaluateAll(buttons =>
          buttons.map(button =>
            button.getAttribute('data-requirement-package'),
          ),
        )
      expect(stableOrder).toEqual(['1', '2'])

      await chooser.getByRole('button').first().click()
      await chooser.getByRole('button').first().click()
      await expect(chooser).toContainText('Alla kravpaket är valda.')
      await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    await test.step('close the chooser when focus exits the package controls', async () => {
      await band.getByRole('button', { name: 'Rensa alla kravpaket' }).click()
      await trigger.click()
      await trigger.click()
      chooser = page.getByRole('group', { name: 'Tillgängliga kravpaket' })
      await chooser.getByRole('button').first().focus()
      await page.getByRole('button', { name: 'Filtrera efter Krav-ID' }).focus()
      await expect(chooser).toHaveCount(0)
    })

    await test.step('localize package controls after switching to English', async () => {
      await page.getByRole('button', { name: 'Byt språk' }).click()
      await expect(page).toHaveURL(/\/en\/requirements$/)
      band = page.getByRole('group', {
        exact: true,
        name: 'Requirements packages',
      })
      await expect(band).toContainText('No requirements package filter active')
      trigger = band.getByRole('button', {
        name: 'Filter requirements packages',
      })
      await trigger.click()
      await expect(
        page.getByRole('group', { name: 'Available requirements packages' }),
      ).toHaveCount(1)
    })
  })

  test('REQ-04: sortable requirement columns update the sort direction', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')

    const descriptionHeader = page.locator(
      '[data-requirement-semantic-header-label="description"]',
    )
    const descriptionSortButton = page.getByRole('button', {
      name: 'Sortera efter Kravtext',
    })
    const getVisibleRows = () =>
      page
        .getByRole('table', { name: 'Lista över krav' })
        .getByRole('row')
        .evaluateAll(rows =>
          rows
            .slice(1)
            .map(row => row.textContent?.replace(/\s+/g, ' ').trim() ?? '')
            .filter(Boolean),
        )

    await descriptionSortButton.hover()
    await descriptionSortButton.click()
    await expect(descriptionHeader).toHaveAttribute('aria-sort', 'ascending')
    const ascendingRows = await getVisibleRows()
    await collapsePackageFilter(page)
    await descriptionSortButton.hover()
    await expect(
      page.getByRole('group', { name: 'Tillgängliga kravpaket' }),
    ).toHaveCount(0)
    await descriptionSortButton.click()
    await expect(descriptionHeader).toHaveAttribute('aria-sort', 'descending')
    await expect.poll(getVisibleRows).not.toEqual(ascendingRows)
  })

  test('REQ-73: cursor boundaries match an equivalent larger page for every sort', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')
    const result = await page.evaluate(async () => {
      const sorts = [
        'uniqueId',
        'description',
        'area',
        'category',
        'type',
        'qualityCharacteristic',
        'priorityLevel',
        'status',
        'version',
      ]
      const failures: string[] = []

      async function loadPage(
        sortBy: string,
        sortDirection: 'asc' | 'desc',
        limit: number,
        cursor?: string,
      ) {
        const params = new URLSearchParams({
          limit: String(limit),
          locale: 'sv',
          sortBy,
          sortDirection,
        })
        if (cursor) params.set('cursor', cursor)
        const response = await fetch(`/api/requirements?${params}`)
        if (!response.ok) {
          throw new Error(
            `${sortBy}/${sortDirection}: ${response.status} ${await response.text()}`,
          )
        }
        return (await response.json()) as {
          pagination: { nextCursor: string | null }
          requirements: Array<{ id: number }>
        }
      }

      for (const sortBy of sorts) {
        for (const sortDirection of ['asc', 'desc'] as const) {
          const reference = await loadPage(sortBy, sortDirection, 4)
          const first = await loadPage(sortBy, sortDirection, 1)
          const second = first.pagination.nextCursor
            ? await loadPage(
                sortBy,
                sortDirection,
                3,
                first.pagination.nextCursor,
              )
            : { pagination: { nextCursor: null }, requirements: [] }
          const expected = reference.requirements.map(row => row.id)
          const actual = [...first.requirements, ...second.requirements].map(
            row => row.id,
          )
          if (JSON.stringify(actual) !== JSON.stringify(expected)) {
            failures.push(`${sortBy}/${sortDirection}`)
          }
        }
      }

      return failures
    })

    expect(result).toEqual([])
  })

  test('ADMIN-56: report download SQL failures retain safe references without automatic retry', async ({
    page,
  }) => {
    let attempts = 0
    await page.route('**/sv/requirements/reports/pdf/list?*', route => {
      attempts++
      return route.fulfill({
        status: 500,
        json: {
          code: 'sql_failure',
          correlationId: 'pdf-browser-reference',
          timestamp: '2026-11-17T12:00:00.000Z',
          error: 'Internal SQL detail',
        },
      })
    })
    await page.goto('/sv/requirements')
    await page.getByRole('button', { name: 'Rapporter' }).click()
    await page.getByRole('menuitem', { name: 'Kravlista', exact: true }).click()
    const dialog = page.getByRole('alertdialog', {
      name: 'Nedladdningen misslyckades',
    })
    await expect(dialog).toContainText('pdf-browser-reference')
    await expect(dialog).toContainText('sql_failure')
    await expect(dialog).toContainText('2026-11-17T12:00:00.000Z')
    await expect(dialog).not.toContainText('Internal SQL detail')
    expect(attempts).toBe(1)
    await dialog.getByRole('button', { name: 'Stäng', exact: true }).click()
  })

  test('REQ-10: complete list PDF download uses the server filename and restores report focus', async ({
    page,
  }, testInfo) => {
    referenceManualCases(testInfo, 'REQ-10')
    const pdfBody = '%PDF-1.4\n%%EOF'
    const pdfRoute = await deferRoute(
      page,
      '**/sv/requirements/reports/pdf/list?*',
      async route => {
        await route.fulfill({
          body: pdfBody,
          headers: {
            'Cache-Control': 'private, no-store',
            'Content-Disposition':
              'attachment; filename="server-generated-list.pdf"',
            'Content-Length': String(Buffer.byteLength(pdfBody)),
            'Content-Type': 'application/pdf',
          },
          status: 200,
        })
      },
    )

    try {
      await page.goto('/sv/requirements')
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toBeVisible()
      const reportsButton = page.getByRole('button', { name: 'Rapporter' })
      await reportsButton.click()
      const listPdfMenuItem = page.getByRole('menuitem', {
        name: 'Kravlista',
      })
      await expect(listPdfMenuItem).toBeVisible()

      const downloadPromise = page.waitForEvent('download')
      await listPdfMenuItem.click()
      await pdfRoute.requestStarted
      const progressDialog = page.getByRole('dialog', {
        name: 'Genererar PDF …',
      })
      await expect(progressDialog).toBeVisible()
      await expect(
        progressDialog.getByRole('button', { name: 'Avbryt' }),
      ).toBeFocused()

      pdfRoute.fulfill()
      const download = await downloadPromise
      expect(download.suggestedFilename()).toBe('server-generated-list.pdf')
      const stream = await download.createReadStream()
      expect(stream).not.toBeNull()
      let downloadedPdf = ''
      if (stream) {
        for await (const chunk of stream) {
          downloadedPdf += chunk.toString()
        }
      }
      expect(downloadedPdf).toBe(pdfBody)
      await expect(progressDialog).toHaveCount(0)
      await expect(reportsButton).toBeFocused()
    } finally {
      await pdfRoute.cleanup()
    }
  })

  test('REQ-10a: cancelling list PDF generation aborts the request without a download', async ({
    page,
  }, testInfo) => {
    referenceManualCases(testInfo, 'REQ-10a')
    let cancellationError: string | undefined
    let downloadCount = 0
    page.on('download', () => {
      downloadCount += 1
    })
    page.on('requestfailed', request => {
      if (
        new URL(request.url()).pathname === '/sv/requirements/reports/pdf/list'
      ) {
        cancellationError = request.failure()?.errorText
      }
    })
    const pdfRoute = await deferRoute(
      page,
      '**/sv/requirements/reports/pdf/list?*',
      async route => {
        await route.fulfill({
          body: '%PDF-1.4\n%%EOF',
          headers: {
            'Content-Disposition': 'attachment; filename="cancelled-list.pdf"',
            'Content-Type': 'application/pdf',
          },
          status: 200,
        })
      },
    )

    try {
      await page.goto('/sv/requirements')
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toBeVisible()
      const reportsButton = page.getByRole('button', { name: 'Rapporter' })
      await reportsButton.click()
      await page.getByRole('menuitem', { name: 'Kravlista' }).click()
      await pdfRoute.requestStarted

      const progressDialog = page.getByRole('dialog', {
        name: 'Genererar PDF …',
      })
      const cancelButton = progressDialog.getByRole('button', {
        name: 'Avbryt',
      })
      await expect(cancelButton).toBeFocused()
      await cancelButton.click()

      await expect(progressDialog).toHaveCount(0)
      await expect
        .poll(() => cancellationError)
        .toMatch(/ERR_ABORTED|NS_BINDING_ABORTED/u)
      expect(downloadCount).toBe(0)
      await expect(reportsButton).toBeFocused()
    } finally {
      await pdfRoute.cleanup()
    }
    expect(downloadCount).toBe(0)
  })

  test('REQ-18: complete CSV export uses the dedicated unpaged endpoint', async ({
    page,
  }, testInfo) => {
    referenceManualCases(testInfo, 'REQ-18')
    const exportedIds = Array.from(
      { length: 205 },
      (_, index) => `EXP${String(index + 1).padStart(4, '0')}`,
    )
    let exportUrl: URL | undefined
    const body = [
      '\uFEFF"Krav-ID","Kravtext"',
      ...exportedIds.map(id => `"${id}","Requirement ${id}"`),
    ].join('\r\n')
    const csvRoute = await deferRoute(
      page,
      '**/api/requirements/export?*',
      async route => {
        exportUrl = new URL(route.request().url())
        await route.fulfill({
          body,
          headers: {
            'Cache-Control': 'private, no-store',
            'Content-Disposition': 'attachment; filename="kravbibliotek.csv"',
            'Content-Length': String(Buffer.byteLength(body)),
            'Content-Type': 'text/csv; charset=utf-8',
            'X-Accel-Buffering': 'no',
          },
          status: 200,
        })
      },
    )

    try {
      await page.goto('/sv/requirements')
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toBeVisible()

      const downloadPromise = page.waitForEvent('download')
      await page.getByRole('button', { name: 'Exportera' }).click()
      await csvRoute.requestStarted
      const progressDialog = page.getByRole('dialog', {
        name: 'Förbereder CSV-export …',
      })
      await expect(progressDialog).toBeVisible()
      await expect(
        progressDialog.getByRole('button', { name: 'Avbryt' }),
      ).toBeFocused()
      csvRoute.fulfill()
      const download = await downloadPromise
      const stream = await download.createReadStream()
      let csv = ''
      for await (const chunk of stream) {
        csv += chunk.toString()
      }

      expect(exportUrl).toBeDefined()
      expect(exportUrl?.searchParams.has('cursor')).toBe(false)
      expect(exportUrl?.searchParams.has('limit')).toBe(false)
      expect(download.suggestedFilename()).toBe('kravbibliotek.csv')
      await expect(progressDialog).toHaveCount(0)
      await expect(
        page.getByRole('button', { name: 'Exportera' }),
      ).toBeFocused()
      const fileReadyStatus = page.getByRole('status').filter({
        hasText: 'Filen är klar',
      })
      await expect(fileReadyStatus).toBeVisible()
      await expect(fileReadyStatus).toHaveCount(0, { timeout: 5000 })
      expect(
        csv
          .split(/\r?\n/u)
          .slice(1)
          .map(line => line.match(/^"(EXP\d{4})"/u)?.[1]),
      ).toEqual(exportedIds)
    } finally {
      await csvRoute.cleanup()
    }
  })

  test('REQ-18a: cancelling CSV preparation aborts the request without a download', async ({
    page,
  }, testInfo) => {
    referenceManualCases(testInfo, 'REQ-18a')
    let cancellationError: string | undefined
    let downloadCount = 0
    page.on('download', () => {
      downloadCount += 1
    })
    page.on('requestfailed', request => {
      if (new URL(request.url()).pathname === '/api/requirements/export') {
        cancellationError = request.failure()?.errorText
      }
    })
    const csvRoute = await deferRoute(
      page,
      '**/api/requirements/export?*',
      async route => {
        await route.fulfill({
          body: '\uFEFF"Krav-ID"\r\n"INT0001"',
          headers: {
            'Content-Disposition': 'attachment; filename="cancelled.csv"',
            'Content-Type': 'text/csv; charset=utf-8',
          },
          status: 200,
        })
      },
    )

    try {
      await page.goto('/sv/requirements')
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toBeVisible()
      const exportButton = page.getByRole('button', { name: 'Exportera' })
      await exportButton.click()
      await csvRoute.requestStarted

      const progressDialog = page.getByRole('dialog', {
        name: 'Förbereder CSV-export …',
      })
      const cancelButton = progressDialog.getByRole('button', {
        name: 'Avbryt',
      })
      await expect(cancelButton).toBeFocused()
      await cancelButton.click()

      await expect(progressDialog).toHaveCount(0)
      await expect(exportButton).toBeFocused()
      await expect
        .poll(() => cancellationError)
        .toMatch(/ERR_ABORTED|NS_BINDING_ABORTED/u)
    } finally {
      await csvRoute.cleanup()
    }
    expect(downloadCount).toBe(0)
  })

  test('EXPORT-03: CSV export busy response shows a stable countdown and retries only on request', async ({
    page,
  }) => {
    let attempts = 0
    await page.route('**/api/requirements/export?*', async route => {
      attempts += 1
      if (attempts === 1) {
        await route.fulfill({
          body: JSON.stringify({
            code: 'capacity_busy',
            details: {
              output: 'csv',
              retryAfterSeconds: 1,
            },
            error: 'internal queue saturation detail must stay hidden',
          }),
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': '1',
          },
          status: 429,
        })
        return
      }

      await route.fulfill({
        body: '\uFEFF"Krav-ID"\r\n"INT0001"',
        headers: {
          'Content-Disposition': 'attachment; filename="retry.csv"',
          'Content-Type': 'text/csv; charset=utf-8',
        },
        status: 200,
      })
    })

    await page.goto('/sv/requirements')
    const exportButton = page.getByRole('button', { name: 'Exportera' })
    await exportButton.click()

    const errorDialog = page.getByRole('alertdialog', {
      name: 'Nedladdningen misslyckades',
    })
    await expect(errorDialog).toContainText(
      'Tjänstens kapacitet för exporter och rapporter är upptagen just nu. Försök igen om en stund.',
    )
    await expect(errorDialog).not.toContainText('internal queue saturation')
    await expect(
      errorDialog.getByRole('button', { name: 'Försök igen om 1 s' }),
    ).toBeDisabled()
    await expect(
      errorDialog.getByRole('button', { name: 'Försök igen' }),
    ).toBeEnabled()
    expect(attempts).toBe(1)

    const downloadPromise = page.waitForEvent('download')
    await errorDialog.getByRole('button', { name: 'Försök igen' }).click()
    const download = await downloadPromise
    expect(download.suggestedFilename()).toBe('retry.csv')
    expect(attempts).toBe(2)
    await expect(errorDialog).toHaveCount(0)
    await expect(exportButton).toBeFocused()
  })

  test('REQ-09: inline detail orders text, criteria, metadata, references, and packages', async ({
    page,
  }) => {
    const detailPane = await openRequirementDetail(page, 'INT0001')

    const sectionOrder = await detailPane.evaluate(root => {
      const wantedLabels = new Set([
        'Kravtext',
        'Acceptanskriterier',
        'Kravområde',
        'Normreferenser',
        'Kravpaket',
      ])

      return Array.from(root.querySelectorAll('h3, dt'))
        .map(element => {
          const text = element.textContent?.replace(/\s+/g, ' ').trim() ?? ''
          return text === 'Acceptanskriterium' || text === 'Acceptanskriterier'
            ? 'Acceptanskriterier'
            : text
        })
        .filter(text => wantedLabels.has(text))
    })

    expect(sectionOrder.indexOf('Kravtext')).toBeGreaterThanOrEqual(0)
    expect(sectionOrder.indexOf('Acceptanskriterier')).toBeGreaterThan(
      sectionOrder.indexOf('Kravtext'),
    )
    expect(sectionOrder.indexOf('Kravområde')).toBeGreaterThan(
      sectionOrder.indexOf('Acceptanskriterier'),
    )
    expect(sectionOrder.indexOf('Normreferenser')).toBeGreaterThan(
      sectionOrder.indexOf('Kravområde'),
    )
    expect(sectionOrder.indexOf('Kravpaket')).toBeGreaterThan(
      sectionOrder.indexOf('Normreferenser'),
    )
  })

  test('REQ-11: Swedish krav aliases redirect to canonical requirement detail routes', async ({
    page,
  }) => {
    await expectRequirementDetailRoute(
      page,
      '/krav/INT0001',
      /\/sv\/requirements\/INT0001$/,
    )

    await expectRequirementDetailRoute(
      page,
      '/sv/krav/INT0001',
      /\/sv\/requirements\/INT0001$/,
    )

    await expectRequirementDetailRoute(
      page,
      '/en/krav/INT0001',
      /\/en\/requirements\/INT0001$/,
    )
  })

  test('REQ-13: requirement detail share and report menus support keyboard use', async ({
    page,
  }) => {
    const detailPane = await openRequirementDetail(page, 'INT0001')

    const shareButton = detailPane.getByRole('button', { name: 'Dela' })
    await shareButton.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(page.locator(':focus')).toHaveText(/länk/i)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(shareButton).toBeFocused()

    const reportsButton = detailPane.getByRole('button', { name: 'Rapporter' })
    await reportsButton.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu')).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await expect(page.locator(':focus')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('menu')).toBeHidden()
    await expect(reportsButton).toBeFocused()
  })

  test('REQ-74: denied clipboard access allows manual copy and retry', async ({
    browser,
  }) => {
    for (const { view, theme, pagePath, sharePath, optionName } of [
      {
        view: 'list view',
        theme: 'light',
        pagePath: null,
        sharePath: '/sv/requirements?selected=INT0001',
        optionName: 'Kopiera länk (listvy)',
      },
      {
        view: 'detail page',
        theme: 'dark',
        pagePath: '/sv/requirements/INT0001/1',
        sharePath: '/sv/requirements/INT0001/1',
        optionName: 'Kopiera länk (detaljsida)',
      },
    ]) {
      await withVariantPage(browser, view, {}, async page => {
        const context = page.context()
        await page.addInitScript(
          theme => localStorage.setItem('theme', theme),
          theme,
        )
        if (pagePath) {
          await page.setViewportSize({ width: 320, height: 900 })
          await expectRequirementDetailRoute(page, pagePath, /\/INT0001\/1$/)
        }
        const detail = pagePath ? page : await openRequirementDetail(page)

        const origin = new URL(page.url()).origin
        const url = `${origin}${sharePath}`
        await context.grantPermissions(['clipboard-write'], { origin })
        await page.evaluate(() =>
          navigator.clipboard.writeText('Previous clipboard text'),
        )
        await context.clearPermissions()
        await context.grantPermissions([], { origin })
        const writePermission = await page.evaluate(async () => {
          const permission = await navigator.permissions.query({
            name: 'clipboard-write' as PermissionName,
          })
          return permission.state
        })
        expect(writePermission).toBe('denied')

        const share = detail.getByRole('button', { name: 'Dela', exact: true })
        const failure = detail.getByRole('status').filter({
          hasText: 'Det gick inte att kopiera länken.',
        })
        const link = detail.getByRole('textbox', { name: 'Delningslänk' })
        const retry = detail.getByRole('button', {
          name: 'Försök igen',
          exact: true,
        })

        await test.step('show the attempted link when the write is denied', async () => {
          await expect(share).toBeEnabled()
          await share.press('Enter')
          await detail
            .getByRole('menuitem', { name: optionName })
            .press('Enter')

          await expect(failure).toBeVisible()
          await expect(failure).toHaveAttribute('aria-live', 'polite')
          await expect(failure).toHaveAttribute('aria-atomic', 'true')
          await expect(share).toBeFocused()
          await page.keyboard.press('Tab')
          await expect(link).toBeFocused()
          await expect(link).toHaveValue(url)
          await expect(link).toHaveAttribute('readonly', '')
          await expect(link).toBeInViewport({ ratio: 1 })
          await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
          for (const [element, marker] of [
            [failure, 'copy failed'],
            [link, 'share URL'],
            [retry, 'retry copy'],
          ] as const) {
            await expect(element).toHaveAttribute(
              'data-developer-mode-name',
              'share recovery',
            )
            await expect(element).toHaveAttribute(
              'data-developer-mode-value',
              marker,
            )
          }
        })

        await test.step('copy manually and retry while access is denied', async () => {
          await page.keyboard.press('ControlOrMeta+a')
          await page.keyboard.press('ControlOrMeta+c')
          await page.keyboard.press('Tab')
          await expect(retry).toBeFocused()
          const firstAnnouncement = await failure.textContent()
          await page.keyboard.press('Enter')
          await expect
            .poll(() => failure.textContent())
            .not.toBe(firstAnnouncement)
          await expect(link).toHaveValue(url)
          await expect(retry).toBeEnabled()
          await expect(retry).toBeFocused()

          await context.grantPermissions(
            ['clipboard-read', 'clipboard-write'],
            {
              origin,
            },
          )
          expect(
            await page.evaluate(() => navigator.clipboard.readText()),
          ).toBe(url)
        })

        await test.step('retry with access and verify the copied link', async () => {
          await page.evaluate(() =>
            navigator.clipboard.writeText('Previous clipboard text'),
          )
          await page.keyboard.press('Enter')
          await expect(failure).toBeHidden()
          await expect(link).toBeHidden()
          await expect(retry).toBeHidden()
          const copied = detail.getByRole('button', {
            name: 'Kopierad',
            exact: true,
          })
          await expect(copied).toBeFocused()
          await expect(
            detail.getByRole('status').filter({ hasText: /^Kopierad$/ }),
          ).toHaveCount(1)
          expect(
            await page.evaluate(() => navigator.clipboard.readText()),
          ).toBe(url)
        })

        if (pagePath) {
          await test.step('show recovery for the newly selected requirement version', async () => {
            await context.clearPermissions()
            await context.grantPermissions([], { origin })
            await expect(share).toBeEnabled()
            await share.press('Enter')
            await detail
              .getByRole('menuitem', { name: optionName })
              .press('Enter')
            await expect(link).toHaveValue(url)

            await detail.getByRole('button', { name: /^v2 / }).click()
            await expect(page).toHaveURL(/\/sv\/requirements\/INT0001\/2$/)
            await expect(link).toBeHidden()
            await expect(share).toBeEnabled()
            await share.press('Enter')
            await detail
              .getByRole('menuitem', { name: optionName })
              .press('Enter')
            await expect(link).toHaveValue(
              `${origin}/sv/requirements/INT0001/2`,
            )
          })
        }
      })
    }
  })

  test('ADMIN-11: status and priority badges show localized labels', async ({
    page,
  }) => {
    const requirementId = 'ANV0003'
    const detailPane = await openRequirementDetail(page, requirementId)

    await page.locator('[data-column-picker-trigger="true"]').click()
    const popover = page.locator('[data-column-picker-popover="true"]')
    for (const columnId of ['status', 'priorityLevel'] as const) {
      const checkbox = popover.locator(
        `[data-column-picker-option="${columnId}"] input[type="checkbox"]`,
      )
      if (!(await checkbox.isChecked())) {
        await checkbox.check()
      }
    }
    await page.keyboard.press('Escape')

    const row = page
      .getByRole('button', { name: new RegExp(`^${requirementId}\\b`) })
      .locator('xpath=ancestor::tr[1]')
    const publishedBadge = row.locator('.status-badge').filter({
      hasText: 'Publicerad',
    })
    const priorityBadge = row.locator('.status-badge').filter({
      hasText: /P[1-4]/,
    })

    await expect(publishedBadge).toHaveCount(1)
    await expect(priorityBadge).toHaveCount(1)
    await expect(priorityBadge).toContainText(/P[1-5] – /u)

    const workflow = detailPane.getByRole('group', {
      name: 'Arbetsflöde för kravversionsstatus',
    })
    await expect(workflow).toContainText('Publicerad')
  })
})
