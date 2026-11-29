import { expect, type Page } from '@playwright/test'
import { deferRoute } from '@/tests/support/deferred-route'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

const COLUMN_VISIBILITY_STORAGE_KEY = 'requirements.visibleColumns.v5'
const COLUMN_WIDTHS_STORAGE_KEY = 'requirements.columnWidths.v5.sv'
const VISIBLE_HEADER_CELL_SELECTOR =
  '[data-sticky-table-header-table="true"] thead th'
const BODY_COLUMN_SELECTOR =
  '[data-requirements-data-table="true"] colgroup col'

async function expectInitialLoadingState(page: Page) {
  await expect(page.getByText(/Hämtar krav/)).toBeVisible()
  await expect(page.getByText('Inga resultat hittades')).toHaveCount(0)
  await expect(page.locator(VISIBLE_HEADER_CELL_SELECTOR)).toHaveCount(0)
}

async function expectHydratedTable(page: Page) {
  // 5 columns: checkbox + uniqueId + description + area + requirement version status
  await expect(page.locator(VISIBLE_HEADER_CELL_SELECTOR)).toHaveCount(5)

  await expect
    .poll(async () =>
      page
        .locator(VISIBLE_HEADER_CELL_SELECTOR)
        .evaluateAll(nodes =>
          nodes.map(
            node =>
              (
                node.querySelector('[data-requirement-header-label]') ?? node
              ).textContent
                ?.replace(/\s+/g, ' ')
                .replace(/\d.*$/, '')
                .trim() ?? '',
          ),
        ),
    )
    .toEqual(['', 'Krav-ID', 'Kravtext', 'Kravområde', 'Status'])

  // col index 4 = requirement version status (0=checkbox, 1=uniqueId, 2=description, 3=area, 4=status)
  await expect
    .poll(async () =>
      page
        .locator(BODY_COLUMN_SELECTOR)
        .nth(4)
        .evaluate(node => (node as HTMLTableColElement).style.width),
    )
    .toBe('220px')
}

test('REQ-06: saved table preferences appear at first render and can be reset', async ({
  browser,
}) => {
  for (const viewportConfig of [
    {
      name: 'desktop',
      viewport: DESKTOP_VIEWPORT,
    },
    {
      name: 'mobile',
      viewport: { height: 812, width: 375 },
    },
  ]) {
    await withVariantPage(
      browser,
      viewportConfig.name,
      { viewport: viewportConfig.viewport },
      async page => {
        await page.addInitScript(
          ({
            columnVisibilityStorageKey,
            columnWidthsStorageKey,
          }: {
            columnVisibilityStorageKey: string
            columnWidthsStorageKey: string
          }) => {
            globalThis.localStorage.clear()
            globalThis.localStorage.setItem(
              columnVisibilityStorageKey,
              '["area","status"]',
            )
            globalThis.localStorage.setItem(
              columnWidthsStorageKey,
              '{"status":220}',
            )
          },
          {
            columnVisibilityStorageKey: COLUMN_VISIBILITY_STORAGE_KEY,
            columnWidthsStorageKey: COLUMN_WIDTHS_STORAGE_KEY,
          },
        )

        for (const [name, load] of [
          ['initial load', () => page.goto('/sv/requirements')],
          ['reload', () => page.reload()],
        ] as const) {
          await test.step(`check table loading and saved columns on ${name}`, async () => {
            const requirements = await deferRoute(
              page,
              '**/api/requirements?*',
              route => route.continue(),
            )
            try {
              await load()
              await requirements.requestStarted
              await expectInitialLoadingState(page)
              requirements.fulfill()
              await expectHydratedTable(page)
            } finally {
              await requirements.cleanup()
            }
          })
        }

        await page.locator('[data-column-picker-trigger="true"]').click()
        await page.getByRole('button', { name: 'Återställ standardvy' }).click()

        await expect
          .poll(async () =>
            page
              .locator(VISIBLE_HEADER_CELL_SELECTOR)
              .evaluateAll(nodes =>
                nodes.map(
                  node =>
                    (
                      node.querySelector('[data-requirement-header-label]') ??
                      node
                    ).textContent
                      ?.replace(/\s+/g, ' ')
                      .replace(/\d.*$/, '')
                      .trim() ?? '',
                ),
              ),
          )
          .toEqual([
            '',
            'Krav-ID',
            'Kravtext',
            'Kravområde',
            'Kategori',
            'Typ',
            'Status',
          ])
      },
    )
  }
})
