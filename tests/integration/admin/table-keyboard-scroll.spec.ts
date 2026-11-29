import { expect } from '@playwright/test'
import { DESKTOP_VIEWPORT } from '@/tests/helpers/desktop-viewport'
import { expectKeyboardTableScroll } from '@/tests/support/table-scroll-assertions'
import { test, withVariantPage } from '@/tests/support/variant-page'

const narrowViewport = { width: 320, height: 900 }

for (const [caseId, path] of [
  ['A11Y-03', 'requirement-statuses'],
  ['A11Y-07', 'requirement-areas'],
] as const) {
  test(`${caseId}: scrolls ${path} with the keyboard in both languages`, async ({
    browser,
  }) => {
    for (const locale of ['en', 'sv'] as const) {
      await withVariantPage(
        browser,
        locale,
        { viewport: narrowViewport },
        async page => {
          await page.addInitScript(dark => {
            localStorage.setItem('theme', dark ? 'dark' : 'light')
          }, locale === 'sv')
          await page.goto(`/${locale}/${path}`)
          const title = await page
            .getByRole('heading', { level: 1 })
            .innerText()
          const region = page.getByRole('region', { name: title, exact: true })
          await expect(region).toHaveAttribute(
            'data-developer-mode-name',
            'table scroll region',
          )
          await test.step('Read every column and leave the region using the keyboard', async () => {
            await expectKeyboardTableScroll(page, region)
          })

          await test.step('Skip fitting content and restore access after narrowing the viewport', async () => {
            await page.setViewportSize(DESKTOP_VIEWPORT)
            await expect(region).toHaveAttribute('tabindex', '-1')
            const firstAction = region.getByRole('button').first()
            await firstAction.focus()
            await page.keyboard.press('Shift+Tab')
            await expect(region).not.toBeFocused()
            await expect(firstAction).not.toBeFocused()
            // Focus may open navigation popovers before the table.
            for (let step = 0; step < 20; step++) {
              await page.keyboard.press('Tab')
              await expect(region).not.toBeFocused()
              if (
                await firstAction.evaluate(
                  node => node === document.activeElement,
                )
              )
                break
            }
            await expect(firstAction).toBeFocused()
            await page.setViewportSize(narrowViewport)
            await expect(region).toHaveAttribute('tabindex', '0')
          })
        },
      )
    }
  })
}
