import { expect, test } from '@playwright/test'
import { DESKTOP_VIEWPORT } from '../../helpers/desktop-viewport'

test.describe('Requirements Library list recovery', () => {
  test.use({ viewport: DESKTOP_VIEWPORT })

  test('REQ-19: initial failure suppresses the empty state and Retry confirms an empty result', async ({
    page,
  }) => {
    let listRequests = 0
    await page.route('**/api/requirements?*', async route => {
      listRequests += 1
      if (listRequests <= 2) {
        await route.fulfill({
          contentType: 'application/json',
          json: {
            code: 'sql_failure',
            correlationId: `list-test-${listRequests}`,
            timestamp: '2026-12-10T12:00:00.000Z',
            error: 'Private database fixture detail',
          },
          status: 500,
        })
        return
      }

      await route.fulfill({
        contentType: 'application/json',
        json: {
          pagination: { hasMore: false, nextCursor: null },
          requirements: [],
        },
        status: 200,
      })
    })

    const alert = page.getByRole('alert').filter({
      hasText: 'Informationen i kravbiblioteket är inte tillgänglig.',
    })
    const retryButton = alert.getByRole('button', { name: 'Försök igen' })

    await test.step('verify the initial list failure', async () => {
      await page.goto('/sv/requirements')

      await expect(alert).toContainText('list-test-1')
      await expect(alert).toContainText('2026-12-10T12:00:00.000Z')
      await expect(alert).not.toContainText('Private database fixture detail')
      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toHaveCount(0)
      await expect(page.getByText('Inga resultat hittades')).toHaveCount(0)
    })

    await test.step('retry the failed list request', async () => {
      await retryButton.click()

      await expect(retryButton).toBeFocused()
      await expect(alert).toContainText('list-test-2')
      expect(listRequests).toBe(2)
    })

    await test.step('verify the successful retry', async () => {
      await retryButton.click()

      await expect(
        page.getByRole('table', { name: 'Lista över krav' }),
      ).toHaveCount(1)
      await expect(page.getByText('Inga resultat hittades')).toHaveCount(1)
      await expect(alert).toHaveCount(0)
      expect(listRequests).toBe(3)
    })
  })

  test('REQ-111: a failed deep-link read keeps its SQL reference and can be retried', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(globalThis, 'fetchLater', {
        configurable: true,
        value: undefined,
      })
    })
    const detailObservation = (outcome: 'read_error' | 'success') =>
      page.waitForResponse(response => {
        if (new URL(response.url()).pathname !== '/api/telemetry/library') {
          return false
        }
        const observation = response.request().postDataJSON()
        return (
          observation.view === 'requirement_detail' &&
          observation.outcome === outcome
        )
      })
    await page.route('**/api/requirements?*', route =>
      route.fulfill({
        json: {
          pagination: { hasMore: false, nextCursor: null },
          requirements: [],
        },
      }),
    )
    let fail = true
    await page.route('**/api/requirements/INT0001', route =>
      fail
        ? route.fulfill({
            status: 500,
            json: {
              code: 'sql_failure',
              correlationId: 'pinned-detail-reference',
              timestamp: '2026-12-10T12:00:00.000Z',
            },
          })
        : route.continue(),
    )
    const alert = page.getByRole('alert').filter({
      hasText: 'pinned-detail-reference',
    })

    await test.step('open the link and read the SQL error reference', async () => {
      const failed = detailObservation('read_error')
      await page.goto('/sv/requirements?selected=INT0001')
      await expect(alert.locator('svg')).toHaveAttribute('aria-hidden', 'true')
      await expect(alert).toContainText('2026-12-10T12:00:00.000Z')
      await expect(page).toHaveURL('/sv/requirements')
      expect((await failed).status()).toBe(204)
    })

    await test.step('read the linked requirement recovery instructions in Help', async () => {
      await page.getByRole('button', { name: 'Hjälp', exact: true }).click()
      const help = page.getByRole('dialog', { name: 'Kravbibliotek' })
      await expect(
        help.getByRole('heading', { name: 'Öppna ett länkat krav igen' }),
      ).toHaveCount(1)
      await expect(help).toContainText('spara felreferensen och UTC-tiden')
      await expect(help).toContainText('Välj Försök igen i felrutan')
      await help.getByRole('button', { name: 'Stäng' }).click()
    })

    await test.step('retry the linked requirement and clear the error', async () => {
      fail = false
      const opened = detailObservation('success')
      await alert.getByRole('button', { name: 'Försök igen' }).click()
      await expect(
        page.getByRole('button', { name: 'Dela', exact: true }),
      ).toBeEnabled()
      await expect(alert).toHaveCount(0)
      expect((await opened).status()).toBe(204)
    })
  })

  test('REQ-20: populated rows survive a stale refresh warning and recover', async ({
    page,
  }) => {
    await page.goto('/sv/requirements')
    const seededRow = page.getByRole('button', { name: /^INT0001\b/u })
    await expect(seededRow).toHaveCount(1)

    const baseline = await page.evaluate(async () => {
      const response = await fetch(
        '/api/requirements?limit=200&locale=sv&sortBy=uniqueId&sortDirection=asc&statuses=3',
      )
      if (!response.ok) {
        throw new Error(`Could not load recovery baseline: ${response.status}`)
      }
      return response.json() as Promise<unknown>
    })

    let refreshRequests = 0
    await page.route('**/api/requirements?*', async route => {
      refreshRequests += 1
      if (refreshRequests === 1) {
        await route.fulfill({
          contentType: 'application/json',
          json: { error: 'Temporary refresh failure' },
          status: 503,
        })
        return
      }

      await route.fulfill({
        contentType: 'application/json',
        json: baseline,
        status: 200,
      })
    })

    const alert = page.getByRole('alert').filter({
      hasText:
        'Kraven som visas kan vara inaktuella eller inte stämma med aktiva filter',
    })

    await test.step('verify the refresh failure', async () => {
      await page.getByRole('button', { name: 'Sortera efter Krav-ID' }).click()

      await expect(alert).toHaveCount(1)
      await expect(seededRow).toHaveCount(1)
    })

    await test.step('retry and recover the stale list', async () => {
      await alert.getByRole('button', { name: 'Försök igen' }).click()

      await expect(alert).toHaveCount(0)
      await expect(seededRow).toHaveCount(1)
      expect(refreshRequests).toBe(2)
    })
  })
})
