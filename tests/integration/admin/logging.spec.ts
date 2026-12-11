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
  const olderRow = {
    ...row,
    id: 'b'.repeat(64),
    time: '2026-12-09T18:00:00.000Z',
    channel: 'security-audit',
  }
  const next = `${row.time}~${row.id}`
  const cutoff = '2026-12-05T18:00:00.000Z'
  const confirmation = '5825add1-7ff8-4cea-b197-5b226bc91dfb'
  const changes: unknown[] = []
  const saveResponse = Promise.withResolvers<void>()
  const recordResponse = Promise.withResolvers<void>()
  const olderResponse = Promise.withResolvers<void>()

  await page.route('**/api/admin/logging**', async route => {
    const request = route.request()
    const query = new URL(request.url()).searchParams
    if (request.method() === 'POST') {
      await route.fulfill({ json: { cutoff, confirmation } })
      return
    }
    if (request.method() === 'PATCH') {
      changes.push(request.postDataJSON())
      await saveResponse.promise
      rule.retentionDays = 5
    }
    if (query.get('record') === row.id) {
      await recordResponse.promise
      await route.fulfill({ json: { ...row, payload: 'Oläsbar testpost' } })
      return
    }
    if (query.get('view') === 'journal') {
      if (query.get('before') === next) {
        await olderResponse.promise
        await route.fulfill({ json: { rows: [olderRow], next: null } })
      } else {
        await route.fulfill({ json: { rows: [row], next } })
      }
      return
    }
    await route.fulfill({ json: { environment: 'development', rules: [rule] } })
  })

  const panel = page.getByRole('tabpanel', { name: 'Loggning' })
  const save = panel.getByRole('button', {
    name: 'Spara lagringstid',
    exact: true,
  })

  await test.step('inspect the approved log stream and field help', async () => {
    await page.goto('/sv/admin')
    await page.getByRole('tab', { name: 'Loggning' }).click()
    await expect(
      panel.getByRole('heading', { name: 'Inställningar' }),
    ).toHaveCount(1)
    await panel.getByRole('button', { name: 'Hjälp: Loggström' }).click()
    await expect(
      panel.getByText('Välj en loggström för att se', { exact: false }),
    ).toBeVisible()
    await panel
      .getByRole('button', { name: 'Hjälp: Lagringstid i dagar' })
      .click()
    await expect(
      panel.getByText('Ange ett heltal', { exact: false }),
    ).toBeVisible()
    await expect(
      panel.getByText('protected-journal, security-log'),
    ).toHaveCount(1)
    await expect(
      panel.getByRole('spinbutton', { name: 'Lagringstid i dagar' }),
    ).toHaveValue('30')
  })

  const dialog = page.getByRole('alertdialog')
  await test.step('cancel the first retention preview without saving', async () => {
    const days = panel.getByRole('spinbutton', { name: 'Lagringstid i dagar' })
    await days.fill('5')
    await save.click()
    await expect(dialog).toContainText('5 dec. 2026 18:00:00 UTC')
    await dialog.getByRole('button', { name: 'Avbryt' }).click()
    expect(changes).toHaveLength(0)
  })

  await test.step('confirm the shorter retention and wait for saving', async () => {
    await save.click()
    await expect(dialog).toContainText('5 dec. 2026 18:00:00 UTC')
    try {
      await dialog.getByRole('button', { name: 'Spara lagringstid' }).click()
      await expect(
        panel.getByRole('button', { name: 'Sparar lagringstid…' }),
      ).toBeDisabled()
    } finally {
      saveResponse.resolve()
    }
    await expect(panel.getByText('Lagringstiden har sparats.')).toHaveCount(1)
    expect(changes).toEqual([{ id: rule.id, days: 5, confirmation }])
  })

  const journal = page.getByRole('region', {
    name: 'Skyddad plattformsjournal',
  })
  const details = journal.getByRole('region', { name: 'Loggpost' })
  const open = journal.getByRole('button', { name: 'Öppna post', exact: true })
  const older = journal.getByRole('button', {
    name: 'Äldre poster',
    exact: true,
  })
  await test.step('read the reception time and open the protected record from the keyboard', async () => {
    await expect(journal).toContainText('mottagningstid')
    await expect(journal).toContainText('Kanal saknas')
    try {
      await open.press('Enter')
      const opening = journal.getByRole('button', { name: 'Öppnar post…' })
      await expect(opening).toBeDisabled()
      await expect(opening).toBeFocused()
      await expect(older).toBeDisabled()
      await expect(journal.getByRole('status')).toHaveText('Öppnar post…')
    } finally {
      recordResponse.resolve()
    }
    await expect(details).toContainText('Oläsbar testpost')
    await expect(
      details.getByRole('heading', { name: 'Loggpost' }),
    ).toBeFocused()
  })

  await test.step('keep journal actions disabled until the older page arrives', async () => {
    try {
      await older.press('Enter')
      await expect(
        journal.getByRole('button', { name: 'Läser in äldre poster…' }),
      ).toBeDisabled()
      await expect(open).toBeDisabled()
      await expect(journal.getByRole('status')).toHaveText(
        'Läser in äldre poster…',
      )
    } finally {
      olderResponse.resolve()
    }
    await expect(
      journal.getByRole('cell', { name: 'security-audit' }),
    ).toHaveCount(1)
    await expect(details).toHaveCount(0)
    await expect(
      journal.getByRole('heading', { name: 'Skyddad plattformsjournal' }),
    ).toBeFocused()
    await expect(
      journal.getByRole('button', { name: 'Nyaste posterna' }),
    ).toBeEnabled()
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
  const sendResponse = Promise.withResolvers<void>()
  const checkResponse = Promise.withResolvers<void>()
  await page.route('**/api/admin/logging/tests**', async route => {
    if (route.request().method() === 'POST') {
      posted = true
      await sendResponse.promise
      await route.fulfill({ status: 202, json: probe })
      return
    }
    const view = new URL(route.request().url())
    const selected = view.searchParams.get('reference') === reference
    if (selected) checks++
    const receipt = selected && checks > 1 ? receivedAt : undefined
    if (receipt) await checkResponse.promise
    await route.fulfill({
      json: {
        environment: 'development',
        probe: selected ? probe : undefined,
        rows: [
          {
            signal: 'metrics',
            route: 'shared',
            receiver: 'Prometheus',
            handoff: {
              outcome: 'acknowledged',
              at: sentAt,
              receiver: 'otlp-collector',
            },
            current: receipt && checks === 2 ? 'confirmed' : 'unknown',
            probeReceipt: receipt,
            lastReceipt: receipt
              ? { reference, sentAt, receivedAt }
              : undefined,
          },
          {
            signal: 'metrics',
            route: 'private',
            receiver: 'Prometheus',
            handoff: {
              outcome: receipt ? 'acknowledged' : 'failed',
              at: receipt ?? sentAt,
              receiver: 'private-otlp-collector',
            },
            current: 'unknown',
          },
        ],
      },
    })
  })
  const panel = page.getByRole('tabpanel', { name: 'Loggning' })
  const check = panel.getByRole('button', {
    name: 'Kontrollera mottagning',
    exact: true,
  })
  const metric = panel.getByRole('row').filter({
    has: page.getByRole('rowheader', {
      name: 'Gemensam · Mått',
    }),
  })
  const privateMetric = panel.getByRole('row').filter({
    has: page.getByRole('rowheader', {
      name: 'Skyddad styrning · Mått',
    }),
  })

  await test.step('open the test reference help', async () => {
    await page.goto('/sv/admin')
    await page.getByRole('tab', { name: 'Loggning' }).click()
    await panel.getByRole('button', { name: 'Test', exact: true }).click()
    await panel.getByRole('button', { name: 'Hjälp: Testreferens' }).click()
    await expect(
      panel.getByText('Klistra in referensen från ett tidigare test', {
        exact: false,
      }),
    ).toBeVisible()
  })

  await test.step('send a test and read the acknowledged handoff', async () => {
    try {
      await panel
        .getByRole('button', { name: 'Skicka testobservationer' })
        .click()
      await expect(
        panel.getByRole('button', { name: 'Skickar testobservationer…' }),
      ).toBeDisabled()
    } finally {
      sendResponse.resolve()
    }
    await expect(
      panel.getByRole('textbox', { name: 'Testreferens' }),
    ).toHaveValue(reference)
    await expect(check).toBeEnabled()
    await expect(metric.getByText(/Kvitterad/)).toHaveCount(1)
    await expect(metric.getByRole('cell', { name: 'Okänd' })).toHaveCount(3)
    await expect(privateMetric.getByText(/Misslyckad/)).toHaveCount(1)
    await expect(
      privateMetric.getByRole('cell', { name: 'Okänd' }),
    ).toHaveCount(3)
    expect(posted).toBe(true)
    expect(checks).toBe(1)
  })

  await test.step('check the same reference and read the confirmed receipt', async () => {
    try {
      await check.click()
      await expect(
        panel.getByRole('button', { name: 'Kontrollerar mottagning…' }),
      ).toBeDisabled()
    } finally {
      checkResponse.resolve()
    }
    await expect(metric.getByText('Bekräftad')).toHaveCount(1)
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)
    await expect(privateMetric.getByText(/Kvitterad/)).toHaveCount(1)
    await expect(
      privateMetric.getByRole('cell', { name: 'Okänd' }),
    ).toHaveCount(3)
    expect(checks).toBe(2)
  })

  await test.step('check the earlier reference after changing the shared reader', async () => {
    await panel.getByRole('textbox', { name: 'Testreferens' }).fill(reference)
    await check.click()
    await expect(metric.getByRole('cell', { name: 'Okänd' })).toHaveCount(1)
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)
  })
})
