import { rm } from 'node:fs/promises'
import path from 'node:path'
import {
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  test as base,
  type Page,
  type PlaywrightWorkerOptions,
  type TestInfo,
  type Video,
} from '@playwright/test'

type Recording = {
  name: string
  context?: BrowserContext
  videos: Video[]
  passed: boolean
}

type VariantState = {
  timeout?: number
  failures: string[]
  recordVideo?: NonNullable<BrowserContextOptions['recordVideo']> & {
    dir: string
  }
  recordings: Recording[]
  finished: boolean
}

const variants = new WeakMap<TestInfo, VariantState>()

function videoRetention(
  video: PlaywrightWorkerOptions['video'],
  retry: number,
): 'always' | 'failure' | undefined {
  const mode = typeof video === 'string' ? video : video.mode
  switch (mode) {
    case 'on':
      return 'always'
    case 'on-first-retry':
    case 'retry-with-video':
      return retry === 1 ? 'always' : undefined
    case 'on-all-retries':
      return retry > 0 ? 'always' : undefined
    case 'retain-on-first-failure':
      return retry === 0 ? 'failure' : undefined
    case 'retain-on-failure-and-retries':
      return retry > 0 ? 'always' : 'failure'
    case 'retain-on-failure':
      return 'failure'
    default:
      return undefined
  }
}

export const test = base.extend<{ variantState: undefined }>({
  variantState: [
    async ({ video }, use, testInfo) => {
      const keepVideo = videoRetention(video, testInfo.retry)
      const state: VariantState = {
        failures: [],
        recordings: [],
        finished: false,
      }
      if (keepVideo) {
        const options = typeof video === 'object' ? video : undefined
        state.recordVideo = {
          dir: testInfo.outputPath('variant-recordings'),
          size: options?.size,
          fps: options?.fps,
          showActions: options?.show?.actions,
        }
      }
      variants.set(testInfo, state)
      try {
        await use(undefined)
      } finally {
        state.finished = true
        for (const [index, recording] of state.recordings.entries()) {
          // Teardown also covers an interrupted test that did not close its context.
          await recording.context?.close().catch(() => {})
          const retain =
            keepVideo === 'always' ||
            (!recording.passed &&
              (state.failures.length > 0 ||
                testInfo.status !== testInfo.expectedStatus))
          if (!state.recordVideo || !retain) continue
          for (const [pageIndex, video] of recording.videos.entries()) {
            const file = path.join(
              state.recordVideo.dir,
              `variant-${index}-page-${pageIndex}.webm`,
            )
            const suffix = pageIndex ? ` (tab ${pageIndex + 1})` : ''
            try {
              await video.saveAs(file)
              await testInfo.attach(`Video: ${recording.name}${suffix}`, {
                path: file,
                contentType: 'video/webm',
              })
            } catch {
              // A recording failure must not obscure the test result.
            }
          }
        }
        if (state.recordVideo && state.recordings.length) {
          await rm(state.recordVideo.dir, { recursive: true, force: true })
        }
      }
      if (state.failures.length) throw new Error(state.failures.join('\n\n'))
    },
    { auto: true, box: true },
  ],
})

export async function withVariantStep(
  name: string,
  run: () => Promise<void>,
): Promise<void> {
  const testInfo = test.info()
  const state = variants.get(testInfo)
  if (!state) throw new Error('Variant steps require the variant test fixture')
  state.timeout ??= testInfo.timeout
  const timeout = state.timeout
  const originalTimeout = testInfo.timeout
  const start = performance.now()
  // Let the step's timeout fire before the outer test's timeout.
  if (timeout) testInfo.setTimeout(originalTimeout + timeout)
  try {
    await test.step(name, run, { timeout })
  } catch (error) {
    if (testInfo.expectedStatus === 'skipped' || state.finished) throw error
    const detail =
      error instanceof Error ? (error.stack ?? error.message) : String(error)
    state.failures.push(`${name}: ${detail}`)
  } finally {
    if (timeout)
      testInfo.setTimeout(
        originalTimeout + Math.ceil(performance.now() - start),
      )
  }
}

/** Give each variant its own cookies, storage, routes and page. */
export async function withVariantPage(
  browser: Browser,
  name: string,
  options: BrowserContextOptions,
  run: (page: Page) => Promise<void>,
): Promise<void> {
  const testInfo = test.info()
  const state = variants.get(testInfo)
  if (!state) throw new Error('Variant pages require the variant test fixture')
  const recording: Recording = { name, videos: [], passed: false }
  state.recordings.push(recording)
  const originalErrors = testInfo.errors.length
  let ended = false
  await withVariantStep(name, async () => {
    const context = await browser.newContext({
      recordVideo: state.recordVideo,
      ...options,
    })
    recording.context = context
    if (ended || state.finished) {
      await context.close()
      return
    }
    if (state.recordVideo) {
      context.on('page', page => {
        const video = page.video()
        if (video) recording.videos.push(video)
      })
    }
    try {
      await run(await context.newPage())
    } catch (error) {
      await context.close().catch(() => {})
      throw error
    }
    await context.close()
    recording.context = undefined
    recording.passed = !ended && testInfo.errors.length === originalErrors
  })
  ended = true
  // A step timeout can leave a browser operation running in the background.
  await recording.context?.close().catch(() => {})
}
