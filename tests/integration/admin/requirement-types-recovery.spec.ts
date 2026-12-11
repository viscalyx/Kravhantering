import { expect, test } from '@playwright/test'

test.describe('Requirement types catalog recovery', () => {
  test('ADMIN-16: retains types and retries unavailable quality characteristics', async ({
    page,
  }) => {
    let qualityCharacteristicsRequests = 0
    let recoveryRequests = 0
    let recoveryRequested = false
    let releaseRecoveryRequest = () => {}
    let markRecoveryRequestStarted = () => {}
    const recoveryRequestStarted = new Promise<void>(resolve => {
      markRecoveryRequestStarted = resolve
    })
    await page.route('**/api/quality-characteristics', async route => {
      qualityCharacteristicsRequests += 1
      if (!recoveryRequested) {
        await route.fulfill({
          json: {
            code: 'sql_failure',
            correlationId: 'quality-catalog-reference',
            timestamp: '2026-12-10T12:00:00.000Z',
            error: 'simulated upstream detail',
          },
          status: 500,
        })
        return
      }
      recoveryRequests += 1
      markRecoveryRequestStarted()
      await new Promise<void>(resolve => {
        releaseRecoveryRequest = resolve
      })
      await route.continue()
    })

    const alert = page.getByRole('alert').filter({
      hasText: 'Vissa katalogdata kunde inte läsas in',
    })
    const retry = alert.getByRole('button')

    await test.step('Open the types and read the quality catalog failure reference', async () => {
      await page.goto('/sv/requirement-types')
      await expect(
        page.getByRole('heading', { level: 1, name: 'Typer' }),
      ).toHaveCount(1)
      await expect(
        page.getByRole('heading', { level: 2, name: 'Funktionellt' }).first(),
      ).toHaveText('Funktionellt')
      await expect(alert).toContainText('Kvalitetsegenskaper')
      await expect(alert).toContainText('Databasåtgärden kunde inte bekräftas.')
      await expect(alert).toContainText('quality-catalog-reference')
      await expect(alert).toContainText('2026-12-10T12:00:00.000Z')
      await expect(alert).not.toContainText('simulated upstream detail')
      await expect(page.getByText('Inga resultat hittades')).toHaveCount(0)
      await expect(
        page.getByText('Kvalitetsegenskaper är inte tillgängliga.'),
      ).toHaveCount(2)
    })

    await test.step('Retry and inspect the pending state', async () => {
      await expect(retry).toHaveText('Försök igen')
      recoveryRequested = true
      await retry.click()
      await recoveryRequestStarted
      await expect(retry).toBeDisabled()
      await expect(retry).toHaveText('Försöker igen…')
      releaseRecoveryRequest()
    })

    await test.step('Verify the quality characteristics are available again', async () => {
      await expect(page.getByText('Funktionell lämplighet')).toHaveCount(1)
      await expect(
        page.getByRole('status').filter({
          hasText: 'Katalogdata är tillgängliga igen.',
        }),
      ).toHaveCount(1)
      await expect(alert).toHaveCount(0)
      expect(recoveryRequests).toBe(1)
      expect(qualityCharacteristicsRequests).toBeGreaterThanOrEqual(2)
    })
  })
})
