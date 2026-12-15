// @vitest-environment node

import { createServer } from 'node:http'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { register } from '@/instrumentation'
import { recordCapacityEvent } from '@/lib/observability/capacity'
import { shutdownCapacityProviders } from '@/lib/observability/capacity-providers'

const signals = ['logs', 'metrics', 'traces']
const responses: { path: string; bodySize: number }[] = []
let respondSuccessfully: boolean | null
const receiver = createServer((request, response) => {
  let bodySize = 0
  request.on('data', (chunk: Buffer) => {
    bodySize += chunk.length
  })
  request.on('end', () => {
    responses.push({ path: request.url ?? '', bodySize })
    if (respondSuccessfully === null) {
      request.socket.destroy()
      return
    }
    response.writeHead(respondSuccessfully ? 200 : 400, {
      'Content-Type': 'application/x-protobuf',
    })
    response.end(respondSuccessfully ? undefined : 'private receiver detail')
  })
})

beforeEach(async () => {
  respondSuccessfully = false
  responses.length = 0
  await new Promise<void>(resolve => receiver.listen(0, '127.0.0.1', resolve))
  const address = receiver.address()
  if (!address || typeof address === 'string') {
    throw new Error('OTLP test receiver has no TCP address')
  }
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('OTEL_SDK_ENABLED', 'true')
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', `http://127.0.0.1:${address.port}`)
  vi.stubEnv(
    'OTEL_RESOURCE_ATTRIBUTES',
    'deployment.environment.name=development',
  )
  vi.stubEnv('OTEL_EXPORTER_OTLP_LOGS_RECEIVER', 'approved-dev-logs')
  vi.stubEnv('OTEL_EXPORTER_OTLP_TRACES_RECEIVER', 'invalid/name')
  vi.stubEnv('OTEL_BSP_SCHEDULE_DELAY', '50')
  for (const signal of signals) {
    vi.stubEnv(`OTEL_EXPORTER_OTLP_${signal.toUpperCase()}_ENDPOINT`, '')
  }
})

afterEach(async () => {
  try {
    await shutdownCapacityProviders()
  } finally {
    await new Promise<void>((resolve, reject) => {
      receiver.close(error => {
        if (error) reject(error)
        else resolve()
      })
      receiver.closeAllConnections()
    })
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  }
})

function captureJournal() {
  const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  return () =>
    [...info.mock.calls, ...warn.mock.calls].map(([entry]) =>
      JSON.parse(String(entry)),
    )
}

function recordPdf() {
  recordCapacityEvent({
    event: 'capacity.operation.completed',
    operation: 'reports.specification_items',
    outcome: 'success',
    source: 'rest',
  })
}

it('journals actual startup failures, recurring failures and recovery for each configured signal', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-11-19T11:00:00.000Z'))
  const journal = captureJournal()
  const notices = (notice: string) =>
    journal().filter(entry => entry.notice === notice)
  const probeEntries = (notice: string) =>
    notices(notice).filter(entry => entry.kind === 'probe')

  await register()
  await vi.waitFor(() => expect(probeEntries('first_failure')).toHaveLength(3))

  for (const signal of signals) {
    expect(responses).toContainEqual(
      expect.objectContaining({ path: `/v1/${signal}` }),
    )
    expect(probeEntries('first_failure')).toContainEqual({
      channel: 'otlp-export',
      duration_ms: expect.any(Number),
      environment: 'development',
      event: 'otlp.export.completed',
      kind: 'probe',
      level: 'warn',
      notice: 'first_failure',
      outcome: 'failed',
      reason: 'receiver_rejected',
      receiver: signal === 'logs' ? 'approved-dev-logs' : 'otlp-collector',
      route: 'shared',
      service: 'kravhantering',
      signal,
      ts: expect.stringMatching(/^2026-11-19T11:00:/),
    })
  }

  recordPdf()
  await vi.waitFor(
    () => {
      expect(journal()).toContainEqual(
        expect.objectContaining({
          channel: 'capacity-observability',
          operation: 'reports.specification_items',
        }),
      )
      for (const signal of ['logs', 'traces']) {
        expect(
          responses.some(
            row => row.path === `/v1/${signal}` && row.bodySize > 0,
          ),
        ).toBe(true)
        expect(journal()).toContainEqual(
          expect.objectContaining({ kind: 'batch', signal, outcome: 'failed' }),
        )
      }
    },
    { timeout: 3000 },
  )

  vi.setSystemTime(new Date('2026-11-19T11:05:00.000Z'))
  await vi.advanceTimersByTimeAsync(60_000)
  await vi.waitFor(() =>
    expect(
      notices('outage_reminder')
        .map(entry => entry.signal)
        .sort(),
    ).toEqual(signals),
  )

  respondSuccessfully = true
  await vi.advanceTimersByTimeAsync(60_000)
  await vi.waitFor(() => expect(notices('recovered')).toHaveLength(3))
  expect(notices('recovered')).toEqual(
    expect.arrayContaining(
      signals.map(signal =>
        expect.objectContaining({
          signal,
          level: 'info',
          outcome: 'acknowledged',
          reason: 'receiver_acknowledged',
        }),
      ),
    ),
  )
  expect(JSON.stringify(journal())).not.toMatch(
    /private receiver detail|127\.0\.0\.1/,
  )
})

it('records a failed handoff when the receiver disconnects without a response', async () => {
  const journal = captureJournal()
  respondSuccessfully = null
  vi.stubEnv('OTEL_EXPORTER_OTLP_TIMEOUT', '300')

  await register()

  await vi.waitFor(() => {
    const failures = journal().filter(row => row.reason === 'export_failed')
    expect(failures.map(row => row.signal).sort()).toEqual(signals)
    expect(failures).toEqual(
      signals.map(() =>
        expect.objectContaining({ notice: 'first_failure', outcome: 'failed' }),
      ),
    )
  })
})

it('keeps regular capacity JSON available with configured export disabled', async () => {
  const journal = captureJournal()
  vi.stubEnv('OTEL_SDK_ENABLED', 'false')

  await register()
  recordPdf()

  expect(responses).toEqual([])
  expect(journal()).toEqual([
    expect.objectContaining({
      channel: 'capacity-observability',
      operation: 'reports.specification_items',
    }),
  ])
})
