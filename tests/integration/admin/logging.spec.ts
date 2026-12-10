import { expect, test } from '@playwright/test'
import { DESKTOP_VIEWPORT } from '@/tests/helpers/desktop-viewport'

test.use({ viewport: DESKTOP_VIEWPORT })

test('ADMIN-57: previews a shorter log retention and opens a protected source record', async ({
  page,
}) => {
  const rule = {
    id: 'app-probe~security-audit',
    source: 'app-probe',
    channel: 'security-audit',
    destinations: ['protected-journal', 'security-log'],
    allowedFields: ['time', 'event', 'outcome'],
    readerRoles: ['Platform log operator', 'Security log reader'],
    retentionDays: 30,
  }
  const row = {
    id: 'a'.repeat(64),
    source: 'app-probe',
    channel: null,
    time: '2026-12-10T18:00:00.000Z',
    timeSource: 'received',
  }
  const cutoff = '2026-12-05T18:00:00.000Z'
  const confirmation = '5825add1-7ff8-4cea-b197-5b226bc91dfb'
  const changes: unknown[] = []

  await page.route('**/api/admin/logging**', async route => {
    const request = route.request()
    const query = new URL(request.url()).searchParams
    if (request.method() === 'POST') {
      await route.fulfill({ json: { cutoff, confirmation } })
      return
    }
    if (request.method() === 'PATCH') {
      changes.push(request.postDataJSON())
      rule.retentionDays = 5
    }
    if (query.get('record') === row.id) {
      await route.fulfill({ json: { ...row, payload: 'Oläsbar testpost' } })
      return
    }
    if (query.get('view') === 'journal') {
      await route.fulfill({ json: { rows: [row], next: null } })
      return
    }
    await route.fulfill({ json: { environment: 'development', rules: [rule] } })
  })

  await test.step('inspect the approved log stream', async () => {
    await page.goto('/sv/admin')
    await page.getByRole('tab', { name: 'Loggning' }).click()
    const panel = page.getByRole('tabpanel', { name: 'Loggning' })
    await expect(
      panel.getByRole('heading', { name: 'Inställningar' }),
    ).toHaveCount(1)
    await expect(
      panel.getByText('protected-journal, security-log'),
    ).toHaveCount(1)
    await expect(
      panel.getByRole('spinbutton', { name: 'Lagringstid i dagar' }),
    ).toHaveValue('30')
  })

  await test.step('cancel the first preview and confirm the next one', async () => {
    const days = page.getByRole('spinbutton', { name: 'Lagringstid i dagar' })
    await days.fill('5')
    await page.getByRole('button', { name: 'Spara lagringstid' }).click()
    const dialog = page.getByRole('alertdialog')
    await expect(dialog).toContainText('5 dec. 2026 18:00:00 UTC')
    await dialog.getByRole('button', { name: 'Avbryt' }).click()
    expect(changes).toHaveLength(0)
    await page.getByRole('button', { name: 'Spara lagringstid' }).click()
    await dialog.getByRole('button', { name: 'Spara lagringstid' }).click()
    await expect(
      page.getByRole('tabpanel').getByText('Lagringstiden har sparats.'),
    ).toHaveCount(1)
    expect(changes).toEqual([{ id: rule.id, days: 5, confirmation }])
  })

  await test.step('read the reception time and open the protected record', async () => {
    const journal = page.getByRole('region', {
      name: 'Skyddad plattformsjournal',
    })
    await expect(journal).toContainText('mottagningstid')
    await expect(journal).toContainText('Kanal saknas')
    await journal.getByRole('button', { name: 'Öppna post' }).click()
    await expect(page.getByRole('region', { name: 'Loggpost' })).toContainText(
      'Oläsbar testpost',
    )
  })
})

test('ADMIN-58: checks a test reference and separates export acknowledgement from reception', async ({
  page,
}) => {
  const reference = '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb'
  const sentAt = '2026-12-10T18:00:00.000Z'
  const receivedAt = '2026-12-10T18:01:00.000Z'
  const probe = {
    reference,
    environment: 'development',
    service: 'test-application',
    sentAt,
  }
  let posted = false
  let checks = 0
  await page.route('**/api/admin/logging/tests**', async route => {
    if (route.request().method() === 'POST') {
      posted = true
      await route.fulfill({ status: 202, json: probe })
      return
    }
    const view = new URL(route.request().url())
    const selected = view.searchParams.get('reference') === reference
    if (selected) checks++
    const receipt = checks > 1 ? receivedAt : undefined
    await route.fulfill({
      json: {
        environment: 'development',
        probe: selected ? probe : undefined,
        rows: [
          {
            signal: 'metrics',
            receiver: 'Prometheus',
            handoff: {
              outcome: 'acknowledged',
              at: sentAt,
              receiver: 'otlp-collector',
            },
            current: receipt ? 'confirmed' : 'unknown',
            probeReceipt: receipt,
            lastReceipt: receipt
              ? { reference, sentAt, receivedAt }
              : undefined,
          },
        ],
      },
    })
  })
  await page.goto('/sv/admin')
  await page.getByRole('tab', { name: 'Loggning' }).click()
  await page.getByRole('button', { name: 'Test', exact: true }).click()
  await page.getByRole('button', { name: 'Skicka testobservationer' }).click()
  await expect(page.getByRole('textbox', { name: 'Testreferens' })).toHaveValue(
    reference,
  )
  const metric = page.getByRole('row').filter({ hasText: 'Prometheus' })
  await expect(metric.getByText(/Kvitterad/)).toHaveCount(1)
  await expect(metric.getByRole('cell', { name: 'Okänd' })).toHaveCount(3)
  await page.getByRole('button', { name: 'Kontrollera mottagning' }).click()
  await expect(metric.getByText('Bekräftad')).toHaveCount(1)
  await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)
  expect(posted).toBe(true)
  expect(checks).toBe(2)
})
