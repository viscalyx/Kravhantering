import { expect, type Page, test } from '@playwright/test'

const listPath = '/api/requirements'
const telemetryPath = '/api/telemetry/library'
const libraryTable = 'Lista över krav'

function report(page: Page, view: string, outcome: string) {
  return page.waitForResponse(response => {
    if (new URL(response.url()).pathname !== telemetryPath) return false
    const data = response.request().postDataJSON()
    return data.view === view && data.outcome === outcome
  })
}

function latch() {
  let release = () => {}
  const wait = new Promise<void>(resolve => {
    release = resolve
  })
  return { release, wait }
}

test.beforeEach(async ({ page }) => {
  // Deferred requests are intentionally detached from the document's fetch events.
  // Use the supported keepalive transport when asserting a browser HTTP receipt.
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'fetchLater', {
      configurable: true,
      value: undefined,
    })
  })
})

test('reports a render failure following a successful library server response', async ({
  page,
  request,
}) => {
  const build = await request.get('/build.json')
  expect(build.ok()).toBe(true)
  const { version } = await build.json()
  expect(typeof version).toBe('string')

  let originalStatus: number | undefined
  await page.route(
    url => url.pathname === listPath,
    async route => {
      const upstream = await route.fetch()
      originalStatus = upstream.status()
      expect(upstream.ok()).toBe(true)
      const payload = await upstream.json()
      const row = payload.requirements[0] ?? {
        id: 1,
        uniqueId: 'RELEASE-SMOKE',
      }
      await route.fulfill({
        response: upstream,
        json: {
          ...payload,
          requirements: [
            {
              ...row,
              version: {
                ...row.version,
                description: { invalidForRendering: true },
              },
            },
          ],
        },
      })
    },
  )
  await test.step('open the library and observe its localized rendering fallback', async () => {
    const observed = report(page, 'requirements_library', 'render_error')
    await page.goto('/sv/requirements')
    await expect(
      page.getByRole('alert', { name: 'Något gick fel' }),
    ).toBeVisible()
    expect(originalStatus).toBe(200)
    const response = await observed
    expect(response.status()).toBe(204)
    const { releaseProof } = response.request().postDataJSON()
    expect(releaseProof?.split(':')[0]).toBe(version)
    expect(releaseProof?.split(':')[1]).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })
})

test('reports a timed read failure when a linked detail cannot open', async ({
  page,
}) => {
  const selected = 'OBS-LINKED-READ'
  await page.route(`**/api/requirements/${selected}`, route =>
    route.fulfill({ status: 502, body: 'Controlled detail read failure' }),
  )
  const outcomes: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).pathname !== telemetryPath) return
    const observation = request.postDataJSON()
    if (observation.view === 'requirement_detail') {
      outcomes.push(observation.outcome)
    }
  })

  await test.step('open the linked requirement while the detail read fails', async () => {
    const failure = report(page, 'requirement_detail', 'read_error')
    const library = report(page, 'requirements_library', 'success')
    await page.goto(`/sv/requirements?selected=${selected}`)
    await expect(page.getByRole('table', { name: libraryTable })).toHaveCount(1)
    await expect(page).toHaveURL('/sv/requirements')
    const observed = await failure
    expect(observed.status()).toBe(204)
    expect(observed.request().postDataJSON().durationMs).toEqual(
      expect.any(Number),
    )
    expect((await library).status()).toBe(204)
    expect(outcomes).toEqual(['read_error'])
  })
})

test('attributes a first-render failure after selecting a prefetched row to the requirement detail', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.PRODUCTION_SMOKE_SCOPE === 'core',
    'Core release fixture has an empty library',
  )
  const results = await request.get('/api/requirements?limit=5&statuses=3')
  expect(results.ok()).toBe(true)
  const [requirement] = (await results.json()).requirements as {
    id: number
    uniqueId: string
  }[]
  expect(requirement).toBeDefined()

  const observations: unknown[] = []
  page.on('request', observed => {
    if (new URL(observed.url()).pathname === telemetryPath) {
      observations.push(observed.postDataJSON())
    }
  })
  const releaseProof =
    await test.step('open the library and receive its successful opening report', async () => {
      const library = report(page, 'requirements_library', 'success')
      await page.goto('/sv/requirements')
      const opening = await library
      expect(opening.status()).toBe(204)
      const proof = opening.request().postDataJSON().releaseProof
      expect(proof).toEqual(expect.any(String))
      return proof
    })
  const row = page.getByRole('button', {
    name: new RegExp(`^${requirement.uniqueId}\\b`),
  })

  await test.step('prefetch the detail through its normal server read', async () => {
    await page.getByRole('button', { name: 'Filtrera efter Krav-ID' }).click()
    await page
      .getByRole('textbox', { name: 'Krav-ID', exact: true })
      .fill(requirement.uniqueId)
    await page.keyboard.press('Enter')
    const prefetched = page.waitForResponse(async response => {
      return (
        new URL(response.url()).pathname ===
          `/api/requirements/${requirement.id}` &&
        (await response
          .request()
          .headerValue('x-kravhantering-library-source')) === 'prefetch'
      )
    })
    await row.focus()
    const response = await prefetched
    expect(response.status()).toBe(200)
    expect(await response.finished()).toBeNull()
  })

  await test.step('fail the first detail render and observe one timed detail failure', async () => {
    await page.evaluate(() => {
      // The inline detail serializes its actor and four absent specification
      // fields during render, before any of its effects have run.
      JSON.stringify = new Proxy(JSON.stringify, {
        apply(target, receiver, args) {
          const [input] = args
          if (
            Array.isArray(input) &&
            input.length === 5 &&
            (typeof input[0] === 'string' || input[0] === null) &&
            input.slice(1).every(value => value === undefined)
          ) {
            throw new Error('Release smoke: first detail render failed')
          }
          return Reflect.apply(target, receiver, args)
        },
      })
    })
    const failure = page.waitForResponse(response => {
      return (
        new URL(response.url()).pathname === telemetryPath &&
        response.request().postDataJSON().outcome === 'render_error'
      )
    })
    await row.click()
    await expect(
      page.getByRole('alert', { name: 'Något gick fel' }),
    ).toBeVisible()
    expect((await failure).status()).toBe(204)
    expect(observations).toEqual([
      {
        view: 'requirements_library',
        outcome: 'success',
        durationMs: expect.any(Number),
        releaseProof,
      },
      {
        view: 'requirement_detail',
        outcome: 'render_error',
        durationMs: expect.any(Number),
        releaseProof,
      },
    ])
  })
})

test('renders an empty search after a delayed successful server read', async ({
  page,
}) => {
  await page.goto('/sv/requirements')
  const table = page.getByRole('table', { name: libraryTable })
  await expect(table).toBeVisible()
  const hold = latch()
  const arrived = latch()
  const search = 'TELEMETRY-NO-RESULT'
  await page.route(
    url =>
      url.pathname === listPath &&
      url.searchParams.get('uniqueIdSearch') === search,
    async route => {
      const upstream = await route.fetch()
      expect(upstream.ok()).toBe(true)
      expect((await upstream.json()).requirements).toEqual([])
      arrived.release()
      await hold.wait
      await route.fulfill({ response: upstream })
    },
  )
  await test.step('search while the server response is held and show the empty result after release', async () => {
    await page.getByRole('button', { name: 'Filtrera efter Krav-ID' }).click()
    await page
      .getByRole('textbox', { name: 'Krav-ID', exact: true })
      .fill(search)
    await page.keyboard.press('Enter')
    try {
      await arrived.wait
    } finally {
      hold.release()
    }
    await expect(table.getByRole('status')).toHaveText('Inga resultat hittades')
  })
})

test('reuses one prefetched detail and observes an abandoned selection separately', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.PRODUCTION_SMOKE_SCOPE === 'core',
    'Core release fixture has an empty library',
  )
  const results = await request.get('/api/requirements?limit=5&statuses=3')
  expect(results.ok()).toBe(true)
  const [requirement] = (await results.json()).requirements as {
    id: number
    uniqueId: string
  }[]
  expect(requirement).toBeDefined()
  const url = `/api/requirements/${requirement.id}`
  const held = latch()
  const seen = latch()
  let reads = 0
  let source: string | null | undefined
  await page.route(
    candidate => candidate.pathname === url,
    async route => {
      reads += 1
      source = await route
        .request()
        .headerValue('x-kravhantering-library-source')
      const upstream = await route.fetch()
      expect(upstream.ok()).toBe(true)
      seen.release()
      const detail = await upstream.json()
      const published = detail.versions.find(
        (version: { status: number }) => version.status === 3,
      )
      expect(published).toBeDefined()
      const versionNumber = published.versionNumber + 1000
      await held.wait
      await route.fulfill({
        response: upstream,
        json: {
          ...detail,
          versions: [
            ...detail.versions,
            {
              ...published,
              id: 1_000_001,
              versionNumber,
              status: 4,
              description: 'Read-only release history fixture',
            },
          ],
        },
      })
    },
  )
  await page.goto('/sv/requirements')
  await page.getByRole('button', { name: 'Filtrera efter Krav-ID' }).click()
  await page
    .getByRole('textbox', { name: 'Krav-ID', exact: true })
    .fill(requirement.uniqueId)
  await page.keyboard.press('Enter')
  const row = page.getByRole('button', {
    name: new RegExp(`^${requirement.uniqueId}\\b`),
  })
  await test.step('select and close an in-flight prefetched detail', async () => {
    await row.focus()
    await seen.wait
    expect(source).toBe('prefetch')
    try {
      const abandoned = report(page, 'requirement_detail', 'aborted')
      await row.click()
      await expect(row).toHaveAttribute('aria-expanded', 'true')
      await row.click()
      await expect(row).toHaveAttribute('aria-expanded', 'false')
      expect((await abandoned).status()).toBe(204)
    } finally {
      held.release()
    }
  })
  await test.step('reach a usable detail and select a version from its returned history', async () => {
    const usable = report(page, 'requirement_detail', 'success')
    await row.click()
    const detailId = await row.getAttribute('aria-controls')
    expect(detailId).toBeTruthy()
    const detail = page.locator(`#${detailId}`)
    await expect(detail).toContainText('Kravtext')
    expect((await usable).status()).toBe(204)
    const history = detail.getByRole('button', { name: /^v10\d\d\b/ }).last()
    await history.click()
    await expect(detail).toContainText('Read-only release history fixture')
    expect(reads).toBe(1)
  })
})
