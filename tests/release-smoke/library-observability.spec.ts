import assert from 'node:assert/strict'
import { expect, type Page, test } from '@playwright/test'
import type { SuggestionData } from '@/app/[locale]/requirements/[id]/_detail/types'
import { LOCALE_STORAGE_KEY } from '@/lib/locale-preference'
import { STATUS_PUBLISHED } from '@/lib/requirements/status-constants.mjs'
import type { RequirementDetailResponse } from '@/lib/requirements/types'
import { RELEASE_SMOKE_ADMIN, RELEASE_SMOKE_AUTHOR } from './auth-roles'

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

test('serves the authenticated home entry and reports its opening with the served release', async ({
  page,
  request,
}) => {
  const build = await request.get('/build.json')
  expect(build.ok()).toBe(true)
  const { version } = await build.json()
  expect(typeof version).toBe('string')

  await page.addInitScript(
    key => localStorage.setItem(key, 'en'),
    LOCALE_STORAGE_KEY,
  )
  const observed = report(page, 'home', 'success')
  const home = await page.goto('/', { waitUntil: 'commit' })
  expect(home?.status()).toBe(200)
  expect(new URL(home?.url() ?? '').pathname).toBe('/')
  await expect(page).toHaveURL('/en/requirements')

  const observation = await observed
  expect(observation.status()).toBe(204)
  const { releaseProof } = observation.request().postDataJSON()
  expect(releaseProof?.split(':')[0]).toBe(version)
  expect(releaseProof?.split(':')[1]).toMatch(/^[A-Za-z0-9_-]{43}$/)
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
  await test.step('open and close the focused in-flight detail with the keyboard', async () => {
    await row.focus()
    await seen.wait
    expect(source).toBe('prefetch')
    try {
      const abandoned = report(page, 'requirement_detail', 'aborted')
      await row.press('Enter')
      await expect(row).toHaveAttribute('aria-expanded', 'true')
      await row.press('Enter')
      await expect(row).toHaveAttribute('aria-expanded', 'false')
      expect((await abandoned).status()).toBe(204)
    } finally {
      held.release()
    }
  })
  await test.step('reach a usable detail and select a version from its returned history', async () => {
    const usable = report(page, 'requirement_detail', 'success')
    await row.press('Enter')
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

test('times standalone version navigation before mount and reports abandonment', async ({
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
  const detailPath = `/sv/requirements/${requirement.uniqueId}`
  const usablePath = `${detailPath}/1101`
  const linkedVersionId = 1_001_102
  const abandonedPath = `/sv/requirements/${requirement.id}/1102`
  const historyReports: unknown[] = []
  let detailReads = 0
  page.on('request', observed => {
    if (new URL(observed.url()).pathname !== telemetryPath) return
    const observation = observed.postDataJSON()
    if (observation.view === 'requirement_history')
      historyReports.push(observation)
  })
  await page.route(
    url =>
      url.pathname === `/api/requirements/${requirement.uniqueId}` ||
      url.pathname === `/api/requirements/${requirement.id}`,
    async route => {
      detailReads += 1
      const upstream = await route.fetch()
      expect(upstream.ok()).toBe(true)
      const detail = await upstream.json()
      const published = detail.versions.find(
        (version: { status: number }) => version.status === 3,
      )
      expect(published).toBeDefined()
      await route.fulfill({
        response: upstream,
        json: {
          ...detail,
          versions: [
            ...detail.versions,
            {
              ...published,
              id: 1_001_101,
              versionNumber: 1101,
              status: 4,
              description: 'Routed release history fixture',
            },
            {
              ...published,
              id: linkedVersionId,
              versionNumber: 1102,
              status: 4,
            },
          ],
        },
      })
    },
  )

  const suggestion: SuggestionData = {
    id: 1,
    content: 'Förslag med genomförandeversion',
    createdAt: '2026-06-01T10:00:00.000Z',
    createdBy: null,
    implementation: {
      recordedAt: '2026-06-01T11:00:00.000Z',
      version: {
        id: linkedVersionId,
        requirementId: requirement.id,
        versionNumber: 1102,
        statusId: 3,
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      },
    },
    isReviewRequested: 1,
    requirementVersionId: 1_001_101,
    resolution: 1,
    resolutionMotivation: null,
    resolvedAt: '2026-06-01T10:30:00.000Z',
    resolvedBy: null,
  }
  await page.route(`**/api/requirement-suggestions/${requirement.id}`, route =>
    route.fulfill({ json: { suggestions: [suggestion] } }),
  )
  const abandonedRoute = latch()
  const abandonedRequested = latch()
  await page.route(
    url => url.pathname === abandonedPath,
    async route => {
      abandonedRequested.release()
      await abandonedRoute.wait
      await route.abort()
    },
  )

  await page.clock.install()
  const initial = report(page, 'requirement_detail', 'success')
  await page.goto(detailPath)
  const opening = await initial
  expect(opening.status()).toBe(204)
  const { releaseProof } = opening.request().postDataJSON()
  expect(releaseProof).toEqual(expect.any(String))
  const usableRoute = latch()
  const usableRequested = latch()
  await page.route(
    url => url.pathname === usablePath,
    async route => {
      usableRequested.release()
      await usableRoute.wait
      await route.continue()
    },
  )

  await test.step('include the wait for the version route in the time until usable', async () => {
    const usable = report(page, 'requirement_history', 'success')
    try {
      await page
        .getByRole('button', { name: /^v1101\b/ })
        .last()
        .click()
      await usableRequested.wait
      await page.clock.fastForward(1_000)
      await expect(page).toHaveURL(detailPath)
      expect(historyReports).toEqual([])
    } finally {
      usableRoute.release()
    }
    await expect(page).toHaveURL(usablePath)
    await expect(page.getByText('Routed release history fixture')).toHaveCount(
      1,
    )
    const observed = await usable
    expect(observed.status()).toBe(204)
    expect(observed.request().postDataJSON().durationMs).toBeGreaterThanOrEqual(
      1_000,
    )
    expect(detailReads).toBe(2)
  })

  await test.step('leave the linked implementing version before its detail mounts', async () => {
    const aborted = report(page, 'requirement_history', 'aborted')
    try {
      const link = page.getByRole('link', { name: 'Version 1102', exact: true })
      await expect(link).toHaveAttribute(
        'href',
        `${abandonedPath}?versionId=${linkedVersionId}`,
      )
      await link.click()
      await abandonedRequested.wait
      await page.clock.fastForward(1_000)
      await expect(page).toHaveURL(usablePath)
      await page
        .getByRole('link', { name: 'Kravbibliotek', exact: true })
        .click()
      await expect(page).toHaveURL('/sv/requirements')
      const observed = await aborted
      expect(observed.status()).toBe(204)
      expect(
        observed.request().postDataJSON().durationMs,
      ).toBeGreaterThanOrEqual(1_000)
    } finally {
      abandonedRoute.release()
    }
    expect(historyReports).toEqual([
      {
        view: 'requirement_history',
        outcome: 'success',
        durationMs: expect.any(Number),
        releaseProof,
      },
      {
        view: 'requirement_history',
        outcome: 'aborted',
        durationMs: expect.any(Number),
        releaseProof,
      },
    ])
    expect(detailReads).toBe(2)
  })
})

test('reports one rejected opening for a missing standalone version while showing the published fallback', async ({
  page,
  request,
}) => {
  test.skip(
    process.env.PRODUCTION_SMOKE_SCOPE === 'core',
    'Core release fixture has an empty library',
  )
  const results = await request.get(
    `/api/requirements?limit=5&statuses=${STATUS_PUBLISHED}`,
  )
  expect(results.ok()).toBe(true)
  const [requirement] = (await results.json()).requirements as {
    uniqueId: string
  }[]
  expect(requirement).toBeDefined()
  const detail = await request.get(`/api/requirements/${requirement.uniqueId}`)
  expect(detail.ok()).toBe(true)
  const { versions } = (await detail.json()) as RequirementDetailResponse
  const published = versions.find(
    version => version.status === STATUS_PUBLISHED,
  )
  const publishedDescription = published?.description
  assert(publishedDescription, 'Expected text in the published fixture')
  const missing =
    Math.max(...versions.map(version => version.versionNumber)) + 1
  const detailPath = `/sv/requirements/${requirement.uniqueId}`

  const historyOutcomes: string[] = []
  page.on('request', observed => {
    if (new URL(observed.url()).pathname !== telemetryPath) return
    const { view, outcome } = observed.postDataJSON()
    if (view === 'requirement_history') historyOutcomes.push(outcome)
  })

  await test.step('open an unavailable version and read the published fallback', async () => {
    const rejected = report(page, 'requirement_history', 'rejected')
    await page.goto(`${detailPath}/${missing}`)
    await expect(
      page.getByText(publishedDescription, { exact: true }),
    ).toHaveCount(1)
    expect((await rejected).status()).toBe(204)
  })

  await test.step('open unversioned detail and verify the previous opening was counted once', async () => {
    const opened = report(page, 'requirement_detail', 'success')
    await page.goto(detailPath)
    expect((await opened).status()).toBe(204)
    expect(historyOutcomes).toEqual(['rejected'])
  })
})

test.describe('library detail links from catalogs', () => {
  test.use({
    storageState:
      process.env.PRODUCTION_SMOKE_SCOPE === 'core'
        ? RELEASE_SMOKE_AUTHOR.filePath
        : RELEASE_SMOKE_ADMIN.filePath,
  })

  test('times the route wait from a Priority Levels link to a usable requirement version', async ({
    page,
    request,
  }) => {
    test.skip(
      process.env.PRODUCTION_SMOKE_SCOPE === 'core',
      'Core release fixture has an empty library',
    )
    const [priorities, requirements] = await Promise.all([
      request.get('/api/priority-levels'),
      request.get('/api/requirements?limit=1&statuses=3'),
    ])
    expect(priorities.ok()).toBe(true)
    expect(requirements.ok()).toBe(true)
    const [priority] = (await priorities.json()).priorityLevels as {
      code: string
      id: number
      nameSv: string
    }[]
    const [requirement] = (await requirements.json()).requirements as {
      id: number
      uniqueId: string
      version: { description: string; versionNumber: number }
    }[]
    expect(priority).toBeDefined()
    expect(requirement).toBeDefined()
    const { description, versionNumber } = requirement.version
    await page.route(`**/api/priority-levels/${priority.id}`, route =>
      route.fulfill({
        json: {
          linkedRequirements: [
            {
              description,
              id: requirement.id,
              source: 'library',
              uniqueId: requirement.uniqueId,
              versionNumber,
            },
          ],
        },
      }),
    )

    const origin = '/sv/priority-levels'
    const detailPath = `/sv/requirements/${requirement.uniqueId}/${versionNumber}`
    const allowDetailRoute = latch()
    const detailRouteRequested = latch()
    await page.route(
      url => url.pathname === detailPath,
      async route => {
        detailRouteRequested.release()
        await allowDetailRoute.wait
        await route.continue()
      },
    )
    const observations: unknown[] = []
    let detailReads = 0
    page.on('request', observed => {
      const { pathname } = new URL(observed.url())
      if (pathname === `/api/requirements/${requirement.uniqueId}`)
        detailReads++
      if (pathname === telemetryPath) {
        const observation = observed.postDataJSON()
        if (observation.view === 'requirement_history') {
          observations.push(observation)
        }
      }
    })

    await page.clock.install()
    await page.goto(origin)
    await page
      .getByRole('row', { name: `${priority.code} – ${priority.nameSv}` })
      .getByRole('button', { name: 'Redigera', exact: true })
      .click()
    const link = page.getByRole('link', {
      name: requirement.uniqueId,
      exact: true,
    })
    await expect(link).toHaveAttribute('href', detailPath)

    const usable = report(page, 'requirement_history', 'success')
    try {
      await link.press('Enter')
      await detailRouteRequested.wait
      await page.clock.fastForward(1_000)
      await expect(page).toHaveURL(origin)
      expect(observations).toEqual([])
      expect(detailReads).toBe(0)
    } finally {
      allowDetailRoute.release()
    }
    await expect(page).toHaveURL(detailPath)
    await expect(
      page.getByRole('heading', { name: requirement.uniqueId, exact: true }),
    ).toBeVisible()
    const observed = await usable
    expect(observed.status()).toBe(204)
    expect(observed.request().postDataJSON().durationMs).toBeGreaterThanOrEqual(
      1_000,
    )
    expect(observations).toEqual([
      {
        view: 'requirement_history',
        outcome: 'success',
        durationMs: expect.any(Number),
        releaseProof: expect.any(String),
      },
    ])
    expect(detailReads).toBe(1)
  })
})
