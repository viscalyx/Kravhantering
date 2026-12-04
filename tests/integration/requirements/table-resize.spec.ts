import { expect, type Page } from '@playwright/test'
import { test, withVariantPage } from '@/tests/support/variant-page'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

// Keep this in sync with getRequirementColumnWidthsStorageKey('sv')
// in lib/requirements/list-view.ts.
const DESCRIPTION_COLUMN_WIDTHS_STORAGE_KEY = 'requirements.columnWidths.v5.sv'

const viewportVariants = [
  {
    name: 'mobile',
    viewport: { height: 667, width: 375 },
  },
  {
    name: 'desktop',
    viewport: DESKTOP_VIEWPORT,
  },
] as const

async function openFirstRequirementDetail(page: Page) {
  const firstRow = page.locator('tbody > tr').first()
  // Skip the checkbox td (index 0) — uniqueId is at index 1
  const firstRowUniqueIdCell = firstRow.locator('td').nth(1)
  const secondRow = page.locator('tbody > tr').nth(1)
  const detailCell = page.locator('[data-expanded-detail-cell="true"]').first()

  await expect(firstRow).toBeVisible()
  await expect(secondRow).toBeVisible()
  await expect(firstRowUniqueIdCell).toBeVisible()

  await firstRowUniqueIdCell.click({ position: { x: 24, y: 20 } })
  await expect(detailCell).toBeVisible()

  return { detailCell }
}

async function getScrollY(page: Page) {
  return page.evaluate(() => window.scrollY)
}

test('REQ-102: resize handles leave an expanded requirement usable', async ({
  browser,
}) => {
  for (const { name, viewport } of viewportVariants) {
    await withVariantPage(browser, name, { viewport }, async page => {
      await page.addInitScript(() => {
        globalThis.localStorage.clear()
      })
      await page.goto('/sv/requirements')
      const { detailCell } = await openFirstRequirementDetail(page)
      const handle = page
        .locator('[data-column-resize-handle="description"]')
        .first()
      const bottomSegment = page
        .locator(
          '[data-column-resize-column="description"][data-column-resize-segment="bottom"]',
        )
        .first()
      const descriptionColumn = page.locator('colgroup col').nth(2)

      await expect(detailCell).toBeVisible()
      await expect(handle).toBeVisible()
      await expect(bottomSegment).toBeVisible()

      const getResizeBoxes = async () => {
        const detailBox = await detailCell.boundingBox()
        const topHandleBox = await handle.boundingBox()
        const bottomSegmentBox = await bottomSegment.boundingBox()

        expect(detailBox).not.toBeNull()
        if (!detailBox) {
          throw new Error('Expanded detail pane did not expose a bounding box.')
        }
        expect(topHandleBox).not.toBeNull()
        if (!topHandleBox) {
          throw new Error('Top resize handle did not expose a bounding box.')
        }
        expect(bottomSegmentBox).not.toBeNull()
        if (!bottomSegmentBox) {
          throw new Error(
            'Bottom resize segment did not expose a bounding box.',
          )
        }

        return { bottomSegmentBox, detailBox, topHandleBox }
      }

      await expect
        .poll(async () => {
          const { bottomSegmentBox, detailBox, topHandleBox } =
            await getResizeBoxes()
          return (
            Math.round(topHandleBox.y + topHandleBox.height) <=
              Math.round(detailBox.y) &&
            Math.round(bottomSegmentBox.y) >=
              Math.round(detailBox.y + detailBox.height) &&
            Math.round(bottomSegmentBox.height) <= 48
          )
        })
        .toBe(true)

      const { bottomSegmentBox, detailBox, topHandleBox } =
        await getResizeBoxes()

      expect(
        Math.round(topHandleBox.y + topHandleBox.height),
      ).toBeLessThanOrEqual(Math.round(detailBox.y))
      expect(Math.round(bottomSegmentBox.y)).toBeGreaterThanOrEqual(
        Math.round(detailBox.y + detailBox.height),
      )
      expect(Math.round(bottomSegmentBox.height)).toBeLessThanOrEqual(48)

      const beforeWidth = await descriptionColumn.evaluate(
        node => (node as HTMLTableColElement).style.width,
      )
      const pointerId = 1
      const startX = bottomSegmentBox.x + bottomSegmentBox.width / 2
      const pointerY =
        bottomSegmentBox.y + Math.min(bottomSegmentBox.height / 2, 24)

      await bottomSegment.dispatchEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: startX,
        clientY: pointerY,
        isPrimary: true,
        pointerId,
        pointerType: 'mouse',
      })
      await page.evaluate(
        ({ endX, pointerId, pointerY }) => {
          window.dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              button: 0,
              clientX: endX,
              clientY: pointerY,
              isPrimary: true,
              pointerId,
              pointerType: 'mouse',
            }),
          )
          window.dispatchEvent(
            new PointerEvent('pointerup', {
              bubbles: true,
              button: 0,
              clientX: endX,
              clientY: pointerY,
              isPrimary: true,
              pointerId,
              pointerType: 'mouse',
            }),
          )
        },
        {
          endX: startX + 64,
          pointerId,
          pointerY,
        },
      )

      await expect
        .poll(async () =>
          descriptionColumn.evaluate(
            node => (node as HTMLTableColElement).style.width,
          ),
        )
        .not.toBe(beforeWidth)

      await expect
        .poll(async () =>
          page.evaluate(
            storageKey => globalThis.localStorage.getItem(storageKey) ?? '',
            DESCRIPTION_COLUMN_WIDTHS_STORAGE_KEY,
          ),
        )
        .toContain('"description"')
    })
  }
})

test('REQ-08: the library scrolls after opening an inline detail pane', async ({
  browser,
}) => {
  for (const { name, viewport } of viewportVariants) {
    await withVariantPage(browser, name, { viewport }, async page => {
      await page.addInitScript(() => {
        globalThis.localStorage.clear()
      })
      await page.goto('/sv/requirements')

      const { detailCell } = await openFirstRequirementDetail(page)

      await expect(detailCell).toBeVisible()

      const detailBox = await detailCell.boundingBox()

      expect(detailBox).not.toBeNull()
      if (!detailBox) {
        throw new Error('Expanded detail pane did not expose a bounding box.')
      }

      const viewportSize = page.viewportSize()
      const viewportHeight = viewportSize?.height ?? viewport.height
      const viewportWidth = viewportSize?.width ?? viewport.width

      // Find a probe point below the detail pane that does not overlap
      // any bottom resize-segment strip.  Segments are narrow vertical
      // strips at column borders; we query their actual positions so the
      // probe is placed in a clear gap between them.
      const probePoint = await page.evaluate(
        ({ detailBottom, vpHeight, vpWidth }) => {
          const bottomSegments = Array.from(
            document.querySelectorAll('[data-column-resize-segment="bottom"]'),
          )
          const rects = bottomSegments.map(s => {
            const r = s.getBoundingClientRect()
            return {
              bottom: r.bottom,
              left: r.left,
              right: r.right,
              top: r.top,
            }
          })
          const maxSegBottom = rects.reduce((m, r) => Math.max(m, r.bottom), 0)

          // Pick y below the tallest bottom segment, clamped to viewport.
          const candidateY =
            maxSegBottom > 0
              ? Math.round(maxSegBottom + 16)
              : Math.round(detailBottom + 128)
          const y = Math.min(vpHeight - 32, candidateY)

          // Pick x in the horizontal centre; if that overlaps a segment
          // at the chosen y, nudge right past its right edge.
          let x = Math.round(vpWidth / 2)
          for (const r of rects) {
            if (y >= r.top && y <= r.bottom && x >= r.left && x <= r.right) {
              x = Math.round(r.right + 8)
              break
            }
          }

          return { x: Math.min(x, vpWidth - 32), y }
        },
        {
          detailBottom: detailBox.y + detailBox.height,
          vpHeight: viewportHeight,
          vpWidth: viewportWidth,
        },
      )

      const targetAtProbe = await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x, y)

        return {
          resizeSegment: el?.getAttribute('data-column-resize-segment') ?? null,
          tagName: el?.tagName ?? null,
        }
      }, probePoint)

      expect(targetAtProbe.resizeSegment).toBeNull()

      await page.mouse.move(probePoint.x, probePoint.y)

      const beforeDown = await getScrollY(page)
      await page.mouse.wheel(0, 180)
      await expect.poll(() => getScrollY(page)).toBeGreaterThan(beforeDown)

      const afterDown = await getScrollY(page)
      await page.mouse.move(probePoint.x, probePoint.y)
      await page.mouse.wheel(0, -180)
      await expect.poll(() => getScrollY(page)).toBeLessThan(afterDown)

      const afterUp = await getScrollY(page)
      await page.mouse.move(probePoint.x, probePoint.y)
      await page.mouse.wheel(0, 180)
      await expect.poll(() => getScrollY(page)).toBeGreaterThan(afterUp)
    })
  }
})

test('REQ-91: reads full-width primary texts and area information in inline and full-page detail', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  const longText = `${'Systemet ska stödja ett säkert och spårbart utbyte av information. '.repeat(12)}\n${'referens'.repeat(120)}`
  await page.route(/\/api\/requirements\/(INT0001|1)$/, async route => {
    const response = await route.fetch()
    const body = await response.json()
    for (const version of body.versions) {
      version.description = longText
      version.acceptanceCriteria = longText
      version.verificationMethod = longText
    }
    await route.fulfill({ response, json: body })
  })
  await page.goto('/sv/requirements?selected=INT0001')
  const section = page
    .locator(
      '[data-developer-mode-name="detail section"][data-developer-mode-value="requirement text"]',
    )
    .first()
  const assertPrimaryTexts = async () => {
    await expect(section).toContainText(longText)
    for (const label of ['Acceptanskriterium', 'Verifieringsmetod']) {
      await expect(
        page.getByRole('heading', { name: label, exact: true }),
      ).toHaveCount(1)
      await expect(
        page
          .getByRole('heading', { name: label, exact: true })
          .locator('../..'),
      ).toContainText(longText)
    }
    await expect
      .poll(() =>
        section
          .locator(':scope > div')
          .last()
          .evaluate(el => {
            const style = getComputedStyle(el)
            return (
              Math.abs(
                el.getBoundingClientRect().width -
                  (el.parentElement?.getBoundingClientRect().width ?? 0),
              ) < 1 &&
              el.scrollWidth <= el.clientWidth &&
              el.clientHeight > 100 &&
              style.whiteSpace === 'pre-wrap' &&
              style.overflowWrap === 'anywhere'
            )
          }),
      )
      .toBe(true)
  }
  await test.step('read expanded requirement text', assertPrimaryTexts)
  await test.step('open area information with keyboard and dismiss with Escape', async () => {
    const button = page
      .getByRole('button', { name: /^Information om /u })
      .first()
    await button.focus()
    await page.keyboard.press('Enter')
    const panel = page.getByRole('region', { name: /^Information om /u })
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(panel).toContainText('Kravområdesansvarig')
    await page.keyboard.press('Escape')
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await expect(button).toBeFocused()
    await button.click()
    await expect(panel).toContainText('Kravområdesansvarig')
    await page.getByRole('heading', { name: 'Kravtext', exact: true }).click()
    await expect(button).toHaveAttribute('aria-expanded', 'false')
    await page.route(/\/api\/requirement-areas\/\d+$/, route =>
      route.fulfill({ status: 503, json: { error: 'Unavailable' } }),
    )
    await button.click()
    await expect(panel.getByRole('alert')).toHaveText('Unavailable')
    await page.keyboard.press('Escape')
    await page.unroute(/\/api\/requirement-areas\/\d+$/)
    await page.route(/\/api\/requirement-areas\/\d+$/, route =>
      route.fulfill({ json: { area: { description: null } } }),
    )
    await button.click()
    await expect(panel.getByRole('status')).toHaveText('Beskrivning saknas.')
    await page.keyboard.press('Escape')
  })
  await test.step('read the full-page requirement text', async () => {
    await page.goto('/sv/requirements/INT0001')
    await assertPrimaryTexts()
  })
})

test('REQ-92: manual column widths and selection survive reload, navigation and viewport changes', async ({
  page,
}) => {
  const picker = page.locator('[data-column-picker-trigger="true"]')
  const versionOption = page.locator(
    '[data-column-picker-option="version"] input',
  )
  const versionHeader = page
    .locator('[data-requirement-header-label="version"]')
    .first()
  await test.step('show the version column using the column picker', async () => {
    await page.goto('/sv/requirements')
    await picker.click()
    await versionOption.check()
    await picker.click()
    await expect(versionHeader).toHaveText(/\S/)
  })
  const handle = page
    .locator('[data-column-resize-handle="description"]')
    .first()
  const description = page
    .locator('thead th[data-developer-mode-value="requirement text"]')
    .first()
  const getWidth = () =>
    description.evaluate(el => el.getBoundingClientRect().width)
  await test.step('resize the text column with keyboard and mouse', async () => {
    const initialWidth = await getWidth()
    await handle.focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(getWidth).toBeGreaterThan(initialWidth)
    const keyboardWidth = await getWidth()
    const box = await handle.boundingBox()
    if (!box) throw new Error('Description resize handle is unavailable')
    await page.mouse.move(box.x + box.width / 2, box.y + 12)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + 80, box.y + 12)
    await expect.poll(getWidth).toBeGreaterThan(keyboardWidth + 60)
    await page.mouse.up()
  })
  const savedWidth = await getWidth()
  const saved = await page.evaluate(() => ({
    columns: localStorage.getItem('requirements.visibleColumns.v5'),
    widths: localStorage.getItem('requirements.columnWidths.v5.sv'),
  }))
  await test.step('retain a hidden column after reload and show it again', async () => {
    await picker.click()
    await versionOption.uncheck()
    await picker.click()
    await expect(versionHeader).toHaveCount(0)
    await page.reload()
    await expect(versionHeader).toHaveCount(0)
    await picker.click()
    await expect(versionOption).not.toBeChecked()
    await versionOption.check()
    await picker.click()
    await expect(versionHeader).toHaveText(/\S/)
  })
  await test.step('retain column settings across navigation and viewport changes', async () => {
    await page
      .getByRole('button', { name: 'Expandera navigation', exact: true })
      .click()
    for (const width of [1920, 1440, 375]) {
      await page.setViewportSize({ width, height: 900 })
      await expect.poll(getWidth).toBe(savedWidth)
      await expect(versionHeader).toHaveText(/\S/)
      expect(
        await page.evaluate(() => ({
          columns: localStorage.getItem('requirements.visibleColumns.v5'),
          widths: localStorage.getItem('requirements.columnWidths.v5.sv'),
        })),
      ).toEqual(saved)
    }
    const scroll = page.locator('[data-requirements-scroll-container]')
    await expect
      .poll(() => scroll.evaluate(el => el.scrollWidth > el.clientWidth))
      .toBe(true)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(375)
  })
})

test('REQ-93: resizing a metadata column preserves grown text and persisted widths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 })
  await page.addInitScript(() => {
    localStorage.setItem('requirements.navigationRail.expanded.v1', 'collapsed')
  })
  await page.goto('/sv/requirements')
  const labels = page.locator('[data-requirement-header-label]')
  const widths = () =>
    labels.evaluateAll(nodes =>
      nodes.map(node => node.closest('th')?.getBoundingClientRect().width ?? 0),
    )
  await expect(labels).toHaveCount(6)
  await expect.poll(async () => (await widths())[1]).toBeGreaterThan(960)
  const before = await widths()
  const expected = [...before]
  expected[2] += 8
  await test.step('resize only the requirement-area column with the keyboard', async () => {
    await page.locator('[data-column-resize-handle="area"]').first().focus()
    await page.keyboard.press('ArrowRight')
    await expect.poll(widths).toEqual(expected)
  })
  await test.step('retain manual widths after reload and a narrower viewport', async () => {
    await page.reload()
    await expect.poll(widths).toEqual(expected)
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect.poll(widths).toEqual(expected)
    const navigation = page.getByRole('button', {
      name: 'Expandera navigation',
      exact: true,
    })
    await navigation.click()
    await expect.poll(widths).toEqual(expected)
  })
})

test('REQ-94: expanded requirement detail remains readable across widths and themes', async ({
  browser,
}, testInfo) => {
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 375, height: 812 },
    { width: 320, height: 740 },
  ]) {
    for (const dark of [false, true]) {
      await withVariantPage(
        browser,
        `${viewport.width}px, ${dark ? 'dark' : 'light'}`,
        {},
        async page => {
          await page.setViewportSize(viewport)
          await page.addInitScript(
            ({ dark }) => {
              localStorage.setItem('theme', dark ? 'dark' : 'light')
            },
            { dark },
          )
          for (const expanded of [false, true]) {
            await test.step(`${expanded ? 'expanded' : 'collapsed'} navigation`, async () => {
              await page.goto('/sv/requirements/ANV0002/1')
              await page.evaluate(
                expanded =>
                  localStorage.setItem(
                    'requirements.navigationRail.expanded.v1',
                    expanded ? 'expanded' : 'collapsed',
                  ),
                expanded,
              )
              for (const uniqueId of ['ANV0002', 'SÄK0010']) {
                await page.goto(
                  viewport.width < 600
                    ? `/sv/requirements/${encodeURIComponent(uniqueId)}/1`
                    : `/sv/requirements?selected=${encodeURIComponent(uniqueId)}`,
                )
                const heading = page.getByRole('heading', {
                  name: 'Kravtext',
                  exact: true,
                })
                await expect(heading).toHaveCount(1)
                const card = heading.locator('../../..')
                expect(
                  (await card.getByRole('heading').allTextContents()).slice(
                    0,
                    3,
                  ),
                ).toEqual([
                  'Kravtext',
                  'Acceptanskriterium',
                  'Verifieringsmetod',
                ])
                await expect
                  .poll(() =>
                    card.evaluate(el => {
                      const sections = Array.from(
                        el.querySelectorAll(
                          ':scope > [data-developer-mode-name="detail section"]',
                        ),
                      ).slice(0, 3)
                      return (
                        sections.every(section => {
                          const text = section.lastElementChild as HTMLElement
                          const label = section.querySelector('h3')
                          if (!label) return false
                          return (
                            getComputedStyle(label).fontSize === '12px' &&
                            getComputedStyle(text).fontSize === '16px' &&
                            text.scrollWidth <= text.clientWidth &&
                            Math.abs(
                              text.getBoundingClientRect().width -
                                section.getBoundingClientRect().width,
                            ) < 1
                          )
                        }) && sections.length === 3
                      )
                    }),
                  )
                  .toBe(true)
                for (const label of await card.getByRole('heading').all())
                  await expect(label).toHaveCSS('font-size', '12px')
                const cardBounds = await card.boundingBox()
                if (!cardBounds) throw new Error('Detail card has no bounds')
                expect(cardBounds.x + cardBounds.width).toBeLessThanOrEqual(
                  viewport.width,
                )
                for (const chip of await card
                  .locator(
                    '[data-developer-mode-name="requirement package chip"] > span > span',
                  )
                  .all()) {
                  await expect(chip).toHaveCSS('font-size', '10px')
                  await expect(chip).toHaveCSS('border-top-width', '2px')
                  await expect(chip).toHaveCSS('min-height', '24px')
                }
                const stepper = card.getByRole('group')
                await expect(
                  stepper.locator('[aria-current="step"]'),
                ).toHaveCount(1)
                // Keep both scroll endpoints clear of the first edge and final tip.
                await expect
                  .poll(() =>
                    stepper.evaluate(el => {
                      const viewport = el.closest<HTMLElement>(
                        '[data-requirement-detail-stepper-anchor="true"]',
                      )
                      const steps = el.querySelectorAll<HTMLElement>(
                        ':scope > [data-developer-mode-name="status step"]',
                      )
                      if (!viewport || steps.length === 0) return false
                      const bounds = viewport.getBoundingClientRect()
                      const first = steps[0].getBoundingClientRect()
                      const last =
                        steps[steps.length - 1].getBoundingClientRect()
                      const contentLeft = bounds.left - viewport.scrollLeft
                      const contentRight = contentLeft + viewport.scrollWidth
                      return (
                        first.left - contentLeft >= 2 &&
                        contentRight - last.right >= 2 &&
                        first.top - bounds.top >= 2 &&
                        bounds.bottom - first.bottom >= 2
                      )
                    }),
                  )
                  .toBe(true)
                for (const step of await stepper
                  .locator(':scope > [data-developer-mode-name="status step"]')
                  .all()) {
                  await expect(step).toHaveCSS('height', '24px')
                  expect(
                    await step.evaluate(el => getComputedStyle(el).clipPath),
                  ).toContain('6px')
                }
                const info = card.getByRole('button', {
                  name: /^Information om /u,
                })
                await info.click()
                const panel = page.getByRole('region', {
                  name: /^Information om /u,
                })
                await expect(panel).toContainText('Kravområdesansvarig')
                const bounds = await panel.boundingBox()
                if (!bounds)
                  throw new Error('Area information panel has no bounds')
                expect(bounds.x).toBeGreaterThanOrEqual(0)
                expect(bounds.x + bounds.width).toBeLessThanOrEqual(
                  viewport.width,
                )
                expect(bounds.y).toBeGreaterThanOrEqual(0)
                expect(bounds.y + bounds.height).toBeLessThanOrEqual(
                  viewport.height,
                )
                await page.keyboard.press('Escape')
                await expect(info).toBeFocused()
                if (viewport.width >= 1440 && uniqueId === 'ANV0002') {
                  const detail = page.locator(
                    '[data-expanded-detail-cell="true"]',
                  )
                  const detailBounds = await detail.boundingBox()
                  if (!detailBounds)
                    throw new Error('Expanded detail has no bounds')
                  expect(detailBounds.height).toBeLessThan(825)
                }
                await heading.scrollIntoViewIfNeeded()
                await testInfo.attach(
                  `${uniqueId}-${viewport.width}-${dark ? 'dark' : 'light'}-${expanded ? 'expanded' : 'collapsed'}`,
                  { body: await page.screenshot(), contentType: 'image/png' },
                )
              }
            })
          }
        },
      )
    }
  }
})
