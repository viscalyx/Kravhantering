import { expect, type Locator, test } from '@playwright/test'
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
  const secondRule = {
    ...rule,
    id: 'app-probe~transient-cleanup',
    channel: 'transient-cleanup',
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
  const cutoff = '2026-12-05T18:00:00.123Z'
  const confirmation = '5825add1-7ff8-4cea-b197-5b226bc91dfb'
  const changes: unknown[] = []
  let previews = 0
  const previewResponse = Promise.withResolvers<void>()
  const saveResponse = Promise.withResolvers<void>()
  const recordResponse = Promise.withResolvers<void>()
  const olderResponse = Promise.withResolvers<void>()

  await page.route('**/api/admin/logging**', async route => {
    const request = route.request()
    const query = new URL(request.url()).searchParams
    if (request.method() === 'POST') {
      previews++
      await previewResponse.promise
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
    await route.fulfill({
      json: { environment: 'development', rules: [rule, secondRule] },
    })
  })

  const panel = page.getByRole('tabpanel', { name: 'Loggning' })
  const save = panel.getByRole('button', {
    name: 'Spara lagringstid',
    exact: true,
  })

  await test.step('open Logging help from the main navigation', async () => {
    await page.goto('/sv/admin')
    await page.getByRole('tab', { name: 'Loggning' }).click()
    await expect(
      panel.getByRole('heading', { name: 'Inställningar', exact: true }),
    ).toHaveCount(1)
    await page.getByRole('button', { name: 'Hjälp', exact: true }).click()

    const help = page.getByRole('dialog', { name: 'Loggning' })
    await expect(
      help.getByRole('heading', { name: 'Inställningar' }),
    ).toHaveCount(1)
    await expect(help).toContainText('Granska brytdatumet i UTC')
    await expect(
      help.getByRole('heading', { name: 'Test', exact: true }),
    ).toHaveCount(1)
    await expect(help).toContainText(
      'Välj OTLP och säkerhetslogg för det samlade provet.',
    )
    await expect(help).toContainText(
      'Välj Säkerhetslogg eller Kapacitetslogg för att kontrollera en mottagare.',
    )
    await expect(help).toContainText(
      'Skicka testobservationer och spara referensen.',
    )
    await expect(help).toContainText(
      'Använd Kontrollera mottagning för att söka efter samma prov igen.',
    )
    await help.getByRole('button', { name: 'Stäng' }).click()
    await expect(help).toHaveCount(0)
  })

  await test.step('inspect the approved log stream and field help', async () => {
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

  const dialog = page.getByRole('alertdialog', {
    name: 'Förkorta lagringstiden',
  })
  const stream = panel.getByRole('combobox', { name: 'Loggström' })
  const retention = panel.getByRole('form', { name: 'Lagringstid i dagar' })
  const days = retention.getByRole('spinbutton', {
    name: 'Lagringstid i dagar',
  })
  await test.step('learn how to enable Save from the keyboard', async () => {
    await days.focus()
    await page.keyboard.press('Tab')
    await expect(save).toBeFocused()
    await expect(save).toBeDisabled()
    await expect(save).toHaveAccessibleDescription(
      'Ändra lagringstiden innan du sparar.',
    )
    await expect(
      retention.getByText('Ändra lagringstiden innan du sparar.', {
        exact: true,
      }),
    ).toHaveCount(1)
    await page.keyboard.press('Enter')
    expect(previews).toBe(0)
    expect(changes).toHaveLength(0)
  })

  await test.step('lock the stream during the preview and cancel without saving', async () => {
    await days.fill('5')
    try {
      await save.press('Enter')
      const previewing = retention.getByRole('button', {
        name: 'Beräknar brytdatum…',
      })
      await expect(previewing).toBeDisabled()
      await expect(previewing).toBeFocused()
      await expect(previewing).toHaveAttribute('title', 'Beräknar brytdatum…')
      await expect(stream).toBeDisabled()
      await expect(days).toHaveAttribute('readonly', '')
      await expect(retention.getByRole('status')).toHaveText(
        'Beräknar brytdatum…',
      )
      await previewing.press('Enter')
    } finally {
      previewResponse.resolve()
    }
    await expect(dialog).toHaveAccessibleDescription(
      /Vid den första gallringen kan poster daterade före 5 dec\. 2026 18:00:00,123 UTC tas bort\./,
    )
    const cancel = dialog.getByRole('button', { name: 'Avbryt' })
    await expect(cancel).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(save).toBeFocused()
    await expect(stream).toBeEnabled()
    expect(previews).toBe(1)
    expect(changes).toHaveLength(0)
  })

  await test.step('confirm the shorter retention and keep the stream locked until saving completes', async () => {
    await save.click()
    await expect(dialog).toContainText('5 dec. 2026 18:00:00,123 UTC')
    await expect(dialog).toContainText(
      'Därefter flyttas brytdatumet fram enligt den nya lagringstiden.',
    )
    try {
      await dialog.getByRole('button', { name: 'Spara lagringstid' }).click()
      const saving = retention.getByRole('button', {
        name: 'Sparar lagringstid…',
      })
      await expect(saving).toBeDisabled()
      await expect(saving).toBeFocused()
      await expect(saving).toHaveAttribute('title', 'Sparar lagringstid…')
      await expect(stream).toBeDisabled()
      await expect(days).toHaveAttribute('readonly', '')
      await expect(retention.getByRole('status')).toHaveText(
        'Sparar lagringstid…',
      )
      await saving.press('Enter')
    } finally {
      saveResponse.resolve()
    }
    await expect(retention.getByRole('status')).toHaveText(
      'Lagringstiden har sparats.',
    )
    await expect(save).toBeFocused()
    await stream.selectOption(secondRule.id)
    await expect(days).toHaveValue('30')
    await stream.selectOption(rule.id)
    await expect(days).toHaveValue('5')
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
  const freshProbe = {
    ...probe,
    reference: 'c83e51fc-726d-493e-9ec4-a1b0b91a293f',
    sentAt: '2026-12-10T18:02:00.000Z',
  }
  const logReferences = {
    'security-log': '435de709-b1ad-49ab-b33a-5bad14b3230e',
    'capacity-log': '09bb6fe3-98ca-451c-8435-1989c0951984',
  } as const
  let posts = 0
  let checks = 0
  const receiver = {
    readable: true,
    hasFreshProof: true,
    securityReadable: true,
  }
  const loadResponse = Promise.withResolvers<void>()
  const sendResponse = Promise.withResolvers<void>()
  const checkResponse = Promise.withResolvers<void>()
  await page.route('**/api/admin/logging/tests**', async route => {
    if (route.request().method() === 'POST') {
      const { type } = route.request().postDataJSON() as {
        type?: keyof typeof logReferences
      }
      if (type) {
        await route.fulfill({
          status: 202,
          json: { ...probe, type, reference: logReferences[type] },
        })
        return
      }
      posts++
      await sendResponse.promise
      await route.fulfill({
        status: 202,
        json: posts === 1 ? probe : freshProbe,
      })
      return
    }
    const view = new URL(route.request().url())
    const logProbe = Object.entries(logReferences).find(
      ([, testReference]) =>
        view.searchParams.get('reference') === testReference,
    )
    if (logProbe) {
      const [type, testReference] = logProbe
      const receiver = type === 'capacity-log' ? 'operations' : 'security-log'
      await route.fulfill({
        json: {
          environment: 'development',
          probe: { ...probe, type, reference: testReference },
          rows: [
            {
              signal: type,
              receiver,
              handoff: {
                outcome: 'acknowledged',
                at: sentAt,
                receiver: 'protected-journal',
              },
              current: 'confirmed',
              probeReceipt: receivedAt,
              lastReceipt: { reference: testReference, sentAt, receivedAt },
            },
          ],
        },
      })
      return
    }
    const selected = [probe, freshProbe].find(
      candidate => candidate.reference === view.searchParams.get('reference'),
    )
    if (selected) checks++
    else await loadResponse.promise
    const receipt =
      selected && checks > 1
        ? selected === freshProbe
          ? '2026-12-10T18:03:00.000Z'
          : receivedAt
        : undefined
    if (receipt) await checkResponse.promise
    await route.fulfill({
      json: {
        environment: 'development',
        probe: selected,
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
            current:
              receipt && receiver.readable && receiver.hasFreshProof
                ? 'confirmed'
                : 'unknown',
            probeReceipt: receipt,
            lastReceipt:
              receipt && selected
                ? {
                    reference: selected.reference,
                    sentAt: selected.sentAt,
                    receivedAt: receipt,
                  }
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
          {
            signal: 'security-log',
            receiver: 'security-log',
            handoff: {
              outcome: 'acknowledged',
              at: sentAt,
              receiver: 'protected-journal',
            },
            current:
              receipt && receiver.securityReadable ? 'confirmed' : 'unknown',
            probeReceipt: receipt,
            lastReceipt: receipt
              ? { reference, sentAt, receivedAt }
              : undefined,
          },
        ],
      },
    })
  })
  const panel = page.getByRole('tabpanel', { name: 'Loggning' })
  const observationType = panel.getByRole('combobox', {
    name: 'Typ av observation',
  })
  const referenceInput = panel.getByRole('textbox', { name: 'Testreferens' })
  const status = panel.getByRole('status')
  const send = panel.getByRole('button', {
    name: 'Skicka testobservationer',
    exact: true,
  })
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
      name: 'Skyddad styrning · Mått (syntetiskt prov)',
    }),
  })
  const securityLog = panel.getByRole('row').filter({
    has: page.getByRole('rowheader', { name: 'Säkerhetslogg' }),
  })

  async function expectReceptionAnnouncement(
    shared: string,
    privateReception: string,
    security: string,
  ) {
    const announcement =
      `Aktuell mottagning. Gemensam · Mått hos Prometheus – ${shared}. ` +
      `Skyddad styrning · Mått (syntetiskt prov) hos Prometheus – ${privateReception}. ` +
      `Säkerhetslogg hos security-log – ${security}.`
    await expect(status).toMatchAriaSnapshot(
      `- status: ${JSON.stringify(announcement)}`,
    )
  }

  async function selectTests(
    loggingPanel: Locator,
    settingsName: string,
    testsName: string,
  ) {
    const settings = loggingPanel.getByRole('button', {
      name: settingsName,
      exact: true,
    })
    const tests = loggingPanel.getByRole('button', {
      name: testsName,
      exact: true,
    })
    const checkmark = 'svg.lucide-check[aria-hidden="true"]'
    await expect(settings).toHaveAttribute('aria-pressed', 'true')
    await expect(settings.locator(checkmark)).toBeVisible()
    await expect(tests).toHaveAttribute('aria-pressed', 'false')
    await expect(tests.locator(checkmark)).toHaveCount(0)

    await tests.press('Enter')

    await expect(settings).toHaveAttribute('aria-pressed', 'false')
    await expect(settings.locator(checkmark)).toHaveCount(0)
    await expect(tests).toHaveAttribute('aria-pressed', 'true')
    await expect(tests.locator(checkmark)).toBeVisible()
    await expect(tests).toBeFocused()
    return tests
  }

  await test.step('switch to the Tests view in light mode and check its initial loading state', async () => {
    await page.addInitScript(() => localStorage.setItem('theme', 'system'))
    await page.emulateMedia({
      colorScheme: 'light',
      reducedMotion: 'no-preference',
    })
    await page.goto('/sv/admin')
    await expect(page.locator('html')).toHaveClass(/\blight\b/)
    await page.getByRole('tab', { name: 'Loggning' }).click()
    await expect(
      panel.getByRole('button', { name: 'Test', exact: true }),
    ).toHaveAttribute('aria-pressed', 'false')

    try {
      await test.step('announce that the selected Test view is loading while its scripts are pending', async () => {
        const scriptResponse = Promise.withResolvers<void>()
        const origin = new URL(page.url()).origin
        // Chunk names differ between the dev server and packaged builds.
        const isChunk = (url: URL) =>
          url.origin === origin &&
          url.pathname.startsWith('/_next/static/chunks/') &&
          url.pathname.endsWith('.js')
        let chunkRequested = false
        await page.route(isChunk, async route => {
          chunkRequested = true
          await scriptResponse.promise
          await route.continue()
        })
        try {
          const tests = await selectTests(panel, 'Inställningar', 'Test')
          await expect.poll(() => chunkRequested).toBe(true)
          await expect(status).toHaveText('Laddar Test…')
          await expect(status).toBeVisible()
          await expect(tests).toBeFocused()

          const spinner = status.locator('svg')
          await expect(spinner).toBeVisible()
          await expect(spinner).toHaveAttribute('aria-hidden', 'true')
          await expect(spinner).toHaveCSS('animation-name', 'spin')
          await page.emulateMedia({ reducedMotion: 'reduce' })
          await expect(spinner).toHaveCSS('animation-name', 'none')
          await page.emulateMedia({ reducedMotion: 'no-preference' })
        } finally {
          scriptResponse.resolve()
          await page.unroute(isChunk)
        }
      })
      await expect(status).toHaveText('Kontrollerar leverans…')
      await expect(referenceInput).toHaveAttribute('readonly', '')
      await expect(send).toBeDisabled()
      await expect(check).toBeDisabled()
    } finally {
      loadResponse.resolve()
    }
    await expect(referenceInput).toBeEditable()
    await panel.getByRole('button', { name: 'Hjälp: Testreferens' }).click()
    await expect(
      panel.getByText('Klistra in referensen från ett tidigare test', {
        exact: false,
      }),
    ).toBeVisible()
  })

  await test.step('read the observation type help with the keyboard', async () => {
    const help = panel.getByRole('button', {
      name: 'Hjälp: Typ av observation',
    })
    const guidance =
      'Välj OTLP och säkerhetslogg för att kontrollera både leveransen av mått, spår och loggar via OTLP och mottagningen i säkerhetsloggen. Välj Säkerhetslogg eller Kapacitetslogg för att kontrollera den loggens mottagare separat.'
    await expect(help).toHaveAttribute('aria-expanded', 'false')
    await help.press('Enter')
    await expect(help).toHaveAttribute('aria-expanded', 'true')
    await expect(panel.getByText(guidance, { exact: true })).toBeVisible()
    await page.keyboard.press('Tab')
    await expect(observationType).toBeFocused()
    await expect(observationType).toHaveAccessibleDescription(guidance)
  })

  await test.step('send a test and read the acknowledged handoff', async () => {
    try {
      await send.press('Enter')
      const sending = panel.getByRole('button', {
        name: 'Skickar testobservationer…',
      })
      await expect(sending).toBeDisabled()
      await expect(sending).toBeFocused()
      await expect(status).toHaveText('Skickar testobservationer…')
      await expect(referenceInput).toHaveAttribute('readonly', '')
      await expect(check).toBeDisabled()
      await sending.press('Enter')
    } finally {
      sendResponse.resolve()
    }
    await expect(referenceInput).toHaveValue(reference)
    await expect(referenceInput).toBeEditable()
    await expect(check).toBeEnabled()
    await expect(metric.getByText(/Kvitterad/)).toHaveCount(1)
    await expect(metric.getByRole('cell', { name: 'Okänd' })).toHaveCount(3)
    await expect(privateMetric.getByText(/Misslyckad/)).toHaveCount(1)
    await expect(
      privateMetric.getByRole('cell', { name: 'Okänd' }),
    ).toHaveCount(3)
    await expect(status).toHaveAttribute('aria-atomic', 'true')
    await expectReceptionAnnouncement('Okänd', 'Okänd', 'Okänd')
    expect(posts).toBe(1)
    expect(checks).toBe(1)
  })

  await test.step('check the same reference and read the confirmed receipt', async () => {
    try {
      await check.press('Enter')
      const checking = panel.getByRole('button', {
        name: 'Kontrollerar mottagning…',
      })
      await expect(checking).toBeDisabled()
      await expect(checking).toBeFocused()
      await expect(status).toHaveText('Kontrollerar mottagning…')
      await expect(referenceInput).toHaveAttribute('readonly', '')
      await expect(send).toBeDisabled()
      await checking.press('Enter')
    } finally {
      checkResponse.resolve()
    }
    await expect(referenceInput).toBeEditable()
    await expect(check).toBeFocused()
    await expect(metric.getByText('Bekräftad')).toHaveCount(1)
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)
    await expect(securityLog.getByText('Bekräftad')).toHaveCount(1)
    await expect(securityLog.getByText(/18:01:00 UTC/)).toHaveCount(2)
    await expect(privateMetric.getByText(/Kvitterad/)).toHaveCount(1)
    await expect(
      privateMetric.getByRole('cell', { name: 'Okänd' }),
    ).toHaveCount(3)
    await expectReceptionAnnouncement('Bekräftad', 'Okänd', 'Bekräftad')
    expect(checks).toBe(2)
  })

  await test.step('keep the prior time through a receiver outage and require fresh proof', async () => {
    receiver.readable = false
    receiver.hasFreshProof = false
    await check.click()
    await expectReceptionAnnouncement('Okänd', 'Okänd', 'Bekräftad')
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)

    receiver.readable = true
    await check.click()
    await expect(check).toBeEnabled()
    await expectReceptionAnnouncement('Okänd', 'Okänd', 'Bekräftad')
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)

    receiver.hasFreshProof = true
    await send.click()
    await expect(referenceInput).toHaveValue(freshProbe.reference)
    await expectReceptionAnnouncement('Bekräftad', 'Okänd', 'Bekräftad')
    await expect(metric.getByText(/18:03:00 UTC/)).toHaveCount(2)
  })

  await test.step('check the earlier reference after changing the shared reader', async () => {
    receiver.hasFreshProof = false
    await referenceInput.fill(reference)
    await check.click()
    await expect(metric.getByRole('cell', { name: 'Okänd' })).toHaveCount(1)
    await expect(metric.getByText(/18:01:00 UTC/)).toHaveCount(2)
    await expect(securityLog.getByText('Bekräftad')).toHaveCount(1)
    await expectReceptionAnnouncement('Okänd', 'Okänd', 'Bekräftad')
  })

  await test.step('keep the Security log receipt when the current lookup is unavailable', async () => {
    receiver.securityReadable = false
    await check.click()
    await expect(securityLog.getByRole('cell', { name: 'Okänd' })).toHaveCount(
      1,
    )
    await expect(securityLog.getByText(/Kvitterad/)).toHaveCount(1)
    await expect(securityLog.getByText(/18:01:00 UTC/)).toHaveCount(2)
    await expectReceptionAnnouncement('Okänd', 'Okänd', 'Okänd')
  })

  await test.step('send separate Security log and Capacity log observations', async () => {
    for (const [type, signalLabel, receiver] of [
      ['security-log', 'Säkerhetslogg', 'security-log'],
      ['capacity-log', 'Kapacitetslogg', 'operations'],
    ] as const) {
      await observationType.selectOption({ label: signalLabel })
      await send.click()
      await expect(referenceInput).toHaveValue(logReferences[type])
      const row = panel.getByRole('row').filter({
        has: page.getByRole('rowheader', { name: signalLabel }),
      })
      await expect(
        row.getByRole('cell', { name: receiver, exact: true }),
      ).toHaveCount(1)
      await expect(
        row.getByRole('cell', { name: 'Bekräftad', exact: true }),
      ).toHaveCount(1)
      await expect(row.getByText(/18:01:00 UTC/)).toHaveCount(2)
      await expect(status).toMatchAriaSnapshot(
        `- status: "Aktuell mottagning. ${signalLabel} hos ${receiver} – Bekräftad."`,
      )
    }
  })

  await test.step('switch views in dark mode and read the Capacity log reception announcement in English', async () => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/en/admin')
    await expect(page.locator('html')).toHaveClass(/\bdark\b/)
    await page.getByRole('tab', { name: 'Logging', exact: true }).click()
    const englishPanel = page.getByRole('tabpanel', { name: 'Logging' })
    await selectTests(englishPanel, 'Settings', 'Tests')
    await englishPanel
      .getByRole('textbox', { name: 'Test reference' })
      .fill(logReferences['capacity-log'])
    await englishPanel.getByRole('button', { name: 'Check reception' }).click()
    await expect(englishPanel.getByRole('status')).toMatchAriaSnapshot(
      '- status: "Current reception. Capacity log at operations – Confirmed."',
    )
  })
})

test('ADMIN-59: reports a successfully loaded empty protected journal', async ({
  page,
}) => {
  const response = Promise.withResolvers<void>()
  await page.route('**/api/admin/logging**', async route => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('view') === 'journal') {
      await response.promise
      await route.fulfill({ json: { rows: [], next: null } })
      return
    }
    await route.fulfill({
      json: {
        environment: 'development',
        rules: [
          {
            id: 'app-probe~security-audit',
            source: 'app-probe',
            channel: 'security-audit',
            destinations: ['protected-journal'],
            allowedFields: ['time', 'event'],
            readerRoles: ['Platform log operator'],
            retentionDays: 30,
          },
        ],
      },
    })
  })

  const logging = page.getByRole('tab', { name: 'Loggning' })
  const journal = page.getByRole('region', {
    name: 'Skyddad plattformsjournal',
  })
  const status = journal.getByRole('status')
  await test.step('open Logging and wait for the journal', async () => {
    try {
      await page.goto('/sv/admin')
      await logging.click()
      await expect(status).toHaveText('Läser in journalen…')
      await expect(status).toBeVisible()
      await logging.focus()
      await expect(logging).toBeFocused()
    } finally {
      response.resolve()
    }
  })

  await test.step('read a single empty status without changing focus', async () => {
    const emptyMessage = 'Journalen har inga bevarade poster.'
    await expect(status).toMatchAriaSnapshot(`- status: "${emptyMessage}"`)
    await expect(status).toBeVisible()
    await expect(journal.getByText(emptyMessage, { exact: true })).toHaveCount(
      1,
    )
    await expect(journal.getByRole('table')).toHaveCount(0)
    await expect(journal.getByRole('alert')).toHaveCount(0)
    await expect(logging).toBeFocused()
  })
})
