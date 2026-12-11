import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  currentDeliveryStatus,
  deliveryStatus,
  sendDeliveryProbe,
  startSecurityDeliveryWatch,
} from '@/lib/observability/telemetry-delivery'
import type {
  OtlpRoute,
  TelemetryHandoff,
  TelemetryProbe,
  TelemetryReceipts,
} from '@/lib/observability/telemetry-delivery-contract'
import { setTelemetryDeliverySignals } from '@/lib/observability/telemetry-delivery-signals'
import { createDeliveryBook } from '../../scripts/platform-logging/delivery.mjs'

const latest = '2026-12-10T18:04:00.000Z'
const sent = '2026-12-10T18:02:00.000Z'
const outage = '2026-12-10T18:03:00.000Z'
const recovery: TelemetryHandoff = {
  at: latest,
  receiver: 'otlp-collector',
  outcome: 'acknowledged',
  failedAt: outage,
}

const reference = '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb'
const sharedOrigin = 'https://shared.test'
const privateOrigin = 'https://private.test'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  setTelemetryDeliverySignals(undefined)
  setTelemetryDeliverySignals(undefined, 'private')
})

async function withDeliveryBook(
  verify: (fixture: {
    readerOriginsWithSample: Set<string>
    readerOriginsUnavailable: Set<string>
    readerOriginsWithoutDatasourceAccess: Set<string>
  }) => Promise<void>,
  legacy = false,
) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(latest))
  vi.stubEnv('OTEL_SERVICE_NAME', 'test')
  vi.stubEnv('OTEL_RESOURCE_ATTRIBUTES', 'deployment.environment.name=test')
  vi.stubEnv('OTEL_DELIVERY_GRAFANA_URL', sharedOrigin)
  vi.stubEnv('OTEL_DELIVERY_GRAFANA_TOKEN', 'test-shared')
  vi.stubEnv('OTEL_GOVERNANCE_DELIVERY_GRAFANA_URL', privateOrigin)
  vi.stubEnv('OTEL_GOVERNANCE_DELIVERY_GRAFANA_TOKEN', 'test-private')
  vi.stubEnv('PLATFORM_LOG_URL', 'https://platform.test')
  vi.stubEnv('PLATFORM_LOG_OPERATOR_TOKEN', 'test-operator')
  vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', undefined)
  const signalProvider = {
    prepare() {
      throw new Error('Verification only')
    },
    recordSecurityStatus() {},
  }
  setTelemetryDeliverySignals(signalProvider, 'private')

  const target = {
    instance: 'd4c0139b-af00-43ca-9b5a-542d87394cb2',
    traceId: 'a'.repeat(32),
    metricValue: 183,
  }
  const probe: TelemetryProbe = {
    ...target,
    reference,
    sentAt: latest,
    environment: 'test',
    service: 'test',
    private: { ...target, metricValue: 184 },
  }
  const readerOriginsWithSample = new Set([sharedOrigin, privateOrigin])
  const readerOriginsUnavailable = new Set<string>()
  const readerOriginsWithoutDatasourceAccess = new Set<string>()
  const directory = await mkdtemp(`${tmpdir()}/receiver-proof-`)
  try {
    const book = await createDeliveryBook(directory, 'test', writeFile)
    await book.add({ probe, kind: 'manual' })
    if (legacy) {
      await book.receive({
        reference,
        receipts: { metrics: latest, 'private-metrics': latest },
      })
      readerOriginsWithSample.clear()
    }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: URL, options?: RequestInit) => {
        if (url.origin === 'https://platform.test') {
          if (url.pathname === '/delivery/probes') {
            const reopened = await createDeliveryBook(
              directory,
              'test',
              writeFile,
            )
            return Response.json(reopened.list('test'))
          }
          if (url.pathname === '/delivery/handoffs')
            return Response.json({
              metrics: recovery,
              'private-metrics': recovery,
            })
          if (url.pathname === '/delivery/receipts') {
            await book.receive(JSON.parse(String(options?.body)))
            return Response.json({})
          }
          return new Response(null, { status: 404 })
        }
        if (readerOriginsUnavailable.has(url.origin))
          return new Response(null, { status: 503 })
        if (url.pathname === '/api/user')
          return Response.json({ login: 'reader', orgId: 1 })
        if (readerOriginsWithoutDatasourceAccess.has(url.origin))
          return new Response(null, { status: 403 })
        if (!url.pathname.endsWith('/api/v1/query'))
          return new Response(null, { status: 404 })
        return Response.json({
          status: 'success',
          data: {
            result: readerOriginsWithSample.has(url.origin)
              ? [
                  {
                    values: [
                      [
                        Date.parse(latest) / 1000,
                        url.origin === privateOrigin ? '184' : '183',
                      ],
                    ],
                  },
                ]
              : [],
          },
        })
      }),
    )
    await verify({
      readerOriginsWithSample,
      readerOriginsUnavailable,
      readerOriginsWithoutDatasourceAccess,
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

async function metricRow(route: OtlpRoute) {
  return (await deliveryStatus(reference))?.rows.find(
    row => row.signal === 'metrics' && row.route === route,
  )
}

const proof = { at: latest, id: 'a'.repeat(64) }
const missingProof = { error: 'Probe unavailable' }

function stubSecurityDelivery(kind: 'manual' | 'automatic' = 'manual') {
  const origin = 'https://platform.test'
  const probeToken = 'test-security-probe'
  vi.stubEnv('OTEL_SERVICE_NAME', 'test')
  vi.stubEnv('OTEL_RESOURCE_ATTRIBUTES', 'deployment.environment.name=test')
  vi.stubEnv('PLATFORM_LOG_URL', origin)
  vi.stubEnv('PLATFORM_LOG_OPERATOR_TOKEN', 'test-operator')
  vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', probeToken)
  vi.stubEnv('PLATFORM_LOG_PROBE_GRACE_SECONDS', '90')
  vi.stubEnv('PLATFORM_LOG_PROBE_INTERVAL_SECONDS', '60')
  const entries = [
    {
      probe: {
        reference,
        sentAt: sent,
        environment: 'test',
        service: 'test',
      } as TelemetryProbe,
      kind,
      receipts: {} as TelemetryReceipts,
    },
  ]
  const lookup: {
    journal: (reference: string) => Response
    receiver: (reference: string) => Response
    capacity: (reference: string) => Response
  } = {
    journal: () => Response.json(proof),
    receiver: () => Response.json(proof),
    capacity: () => Response.json(proof),
  }
  const fetchPlatform = vi.fn(async (url: URL, options?: RequestInit) => {
    const authorization = new Headers(options?.headers).get('Authorization')
    if (url.pathname.startsWith('/delivery/security-log/')) {
      if (authorization !== `Bearer ${probeToken}`)
        return new Response(null, { status: 401 })
      if (url.origin !== origin)
        return Response.json({ error: 'Unknown operation' }, { status: 404 })
      return lookup.receiver(
        url.pathname.slice('/delivery/security-log/'.length),
      )
    }
    if (authorization !== 'Bearer test-operator')
      return new Response(null, { status: 403 })
    if (url.pathname.startsWith('/delivery/protected-journal/'))
      return lookup.journal(
        url.pathname.slice('/delivery/protected-journal/'.length),
      )
    if (url.pathname.startsWith('/delivery/operations/'))
      return lookup.capacity(url.pathname.slice('/delivery/operations/'.length))
    if (url.pathname === '/delivery/probes' && options?.method === 'POST') {
      const posted = JSON.parse(String(options.body)) as (typeof entries)[0]
      entries.push({ ...posted, receipts: {} })
      return Response.json({})
    }
    if (url.pathname === '/delivery/probes') return Response.json(entries)
    if (url.pathname === '/delivery/handoffs') return Response.json({})
    if (url.pathname === '/delivery/receipts') {
      const posted = JSON.parse(String(options?.body)) as {
        reference: string
        receipts: TelemetryReceipts
      }
      const entry = entries.find(
        item => item.probe.reference === posted.reference,
      )
      if (!entry) return new Response(null, { status: 404 })
      entry.receipts['security-log'] ??= posted.receipts['security-log']
      entry.receipts['capacity-log'] ??= posted.receipts['capacity-log']
      return Response.json({})
    }
    throw new Error('Unexpected platform request')
  })
  vi.stubGlobal('fetch', fetchPlatform)
  return { entries, fetchPlatform, lookup }
}

async function securityLogRow() {
  return (await deliveryStatus(reference))?.rows.find(
    row => row.signal === 'security-log',
  )
}

describe('Security log delivery evidence', () => {
  it('keeps a recorded receipt historical when the current probe credential is missing', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(latest))
    const { fetchPlatform } = stubSecurityDelivery()

    const confirmed = await securityLogRow()
    expect(confirmed?.current).toBe('confirmed')
    expect(confirmed?.lastReceipt?.reference).toBe(reference)
    const requestPaths = fetchPlatform.mock.calls.map(([url]) => url.pathname)
    expect(
      requestPaths.filter(
        path => path === `/delivery/security-log/${reference}`,
      ),
    ).toHaveLength(1)
    expect(
      requestPaths.filter(
        path => path === `/delivery/protected-journal/${reference}`,
      ),
    ).toHaveLength(1)
    vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', undefined)

    expect(await securityLogRow()).toMatchObject({
      current: 'unknown',
      handoff: confirmed?.handoff,
      lastReceipt: confirmed?.lastReceipt,
      probeReceipt: confirmed?.probeReceipt,
    })
  })

  it('requires a verified probe absence before reporting a delivery failure', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(latest))
    const { lookup } = stubSecurityDelivery()
    const confirmed = await securityLogRow()
    const historical = {
      lastReceipt: confirmed?.lastReceipt,
      probeReceipt: confirmed?.probeReceipt,
    }

    vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', 'rejected')
    expect(await securityLogRow()).toMatchObject({
      current: 'unknown',
      handoff: confirmed?.handoff,
      ...historical,
    })

    vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', 'test-security-probe')
    vi.stubEnv('PLATFORM_LOG_URL', 'https://replacement.test')
    expect(await securityLogRow()).toMatchObject({
      current: 'unknown',
      ...historical,
    })

    vi.stubEnv('PLATFORM_LOG_URL', 'https://platform.test')
    lookup.receiver = () => Response.json(missingProof, { status: 404 })
    expect(await securityLogRow()).toMatchObject({
      current: 'failed',
      ...historical,
    })

    lookup.journal = () => Response.json(missingProof, { status: 404 })
    expect(await securityLogRow()).toMatchObject({
      current: 'unknown',
      handoff: undefined,
      ...historical,
    })

    lookup.receiver = () => Response.json(proof)
    expect(await securityLogRow()).toMatchObject({
      current: 'confirmed',
      handoff: undefined,
      ...historical,
    })
  })

  it('keeps an outage visible while a newer probe waits for the grace period', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(latest))
    const { entries, lookup } = stubSecurityDelivery()
    const newest = 'd9d74d30-36ab-44af-b988-4b92ea27100a'
    entries.push({
      ...entries[0],
      probe: { ...entries[0].probe, reference: newest, sentAt: latest },
      receipts: {},
    })
    lookup.receiver = () => Response.json(missingProof, { status: 404 })
    expect((await securityLogRow())?.current).toBe('failed')

    lookup.receiver = candidate =>
      candidate === newest
        ? new Response(null, { status: 503 })
        : Response.json(missingProof, { status: 404 })
    expect((await securityLogRow())?.current).toBe('unknown')

    lookup.receiver = candidate =>
      candidate === newest
        ? Response.json(proof)
        : Response.json(missingProof, { status: 404 })
    expect((await securityLogRow())?.current).toBe('confirmed')
  })

  it('reports scheduled status from live evidence after recording a receipt', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(latest))
    const { entries, lookup } = stubSecurityDelivery('automatic')
    const recordSecurityStatus = vi.fn()
    setTelemetryDeliverySignals({
      prepare() {
        throw new Error('Verification only')
      },
      recordSecurityStatus,
    })
    const timer = startSecurityDeliveryWatch()
    expect(timer).toBeDefined()
    try {
      await vi.advanceTimersByTimeAsync(0)
      expect(recordSecurityStatus).toHaveBeenLastCalledWith(
        'test',
        'confirmed',
        Date.parse(latest),
      )
      expect(entries[0].receipts['security-log']).toBe(latest)

      vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', 'rejected')
      await vi.advanceTimersByTimeAsync(60_000)
      expect(recordSecurityStatus).toHaveBeenLastCalledWith(
        'test',
        'unknown',
        Date.parse(latest) + 60_000,
      )
      expect(entries[0].receipts['security-log']).toBe(latest)

      vi.stubEnv('PLATFORM_LOG_SECURITY_PROBE_TOKEN', 'test-security-probe')
      lookup.receiver = () => Response.json(missingProof, { status: 404 })
      await vi.advanceTimersByTimeAsync(60_000)
      expect(recordSecurityStatus).toHaveBeenLastCalledWith(
        'test',
        'failed',
        Date.parse(latest) + 120_000,
      )

      lookup.journal = () => new Response(null, { status: 503 })
      await vi.advanceTimersByTimeAsync(60_000)
      expect(recordSecurityStatus).toHaveBeenLastCalledWith(
        'test',
        'unknown',
        Date.parse(latest) + 180_000,
      )

      lookup.receiver = () => Response.json(proof)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(recordSecurityStatus).toHaveBeenLastCalledWith(
        'test',
        'confirmed',
        Date.parse(latest) + 240_000,
      )
    } finally {
      clearInterval(timer)
    }
  })
})

describe('telemetry delivery evidence', () => {
  it('registers a capacity-only test and checks its reception independently of Security log tests', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(latest))
    const { fetchPlatform, lookup } = stubSecurityDelivery()
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const prepare = vi.fn()
    setTelemetryDeliverySignals({ prepare, recordSecurityStatus() {} })
    try {
      const probe = await sendDeliveryProbe('manual', 'capacity-log')
      expect(probe.type).toBe('capacity-log')
      expect(prepare).not.toHaveBeenCalled()
      expect(info).toHaveBeenCalledOnce()
      expect(JSON.parse(String(info.mock.calls[0][0]))).toMatchObject({
        event: 'capacity.delivery.probe',
        event_id: probe.reference,
      })

      const rows = async () => (await deliveryStatus(probe.reference))?.rows
      expect(
        (await rows())?.find(row => row.signal === 'capacity-log'),
      ).toEqual({
        signal: 'capacity-log',
        receiver: 'operations',
        handoff: {
          at: latest,
          receiver: 'protected-journal',
          outcome: 'acknowledged',
        },
        lastReceipt: {
          sentAt: latest,
          reference: probe.reference,
          receivedAt: latest,
        },
        probeReceipt: latest,
        current: 'confirmed',
      })
      expect(
        (await rows())?.find(row => row.signal === 'security-log'),
      ).toMatchObject({
        current: 'confirmed',
        lastReceipt: { reference },
        probeReceipt: undefined,
      })
      expect(
        fetchPlatform.mock.calls.some(
          ([url]) =>
            url.pathname === `/delivery/security-log/${probe.reference}`,
        ),
      ).toBe(false)

      lookup.capacity = () => new Response(null, { status: 403 })
      expect(
        (await rows())?.find(row => row.signal === 'capacity-log'),
      ).toMatchObject({
        current: 'unknown',
        handoff: { outcome: 'acknowledged' },
        probeReceipt: latest,
      })
    } finally {
      info.mockRestore()
    }
  })

  it.each([
    ['shared', 'OTEL_DELIVERY_GRAFANA_URL', sharedOrigin, 'private'],
    [
      'private',
      'OTEL_GOVERNANCE_DELIVERY_GRAFANA_URL',
      privateOrigin,
      'shared',
    ],
  ] as const)(
    'keeps a receipt from the old %s receiver historical after a reader change',
    async (route, setting, originalOrigin, otherRoute) => {
      await withDeliveryBook(async ({ readerOriginsWithSample }) => {
        const old = await metricRow(route)
        expect(old?.current).toBe('confirmed')
        expect(old?.lastReceipt?.reference).toBe(reference)

        readerOriginsWithSample.delete(originalOrigin)
        expect((await metricRow(route))?.current).toBe('confirmed')

        vi.stubEnv(setting, 'https://replacement.test')
        expect(await metricRow(route)).toMatchObject({
          current: 'unknown',
          lastReceipt: old?.lastReceipt,
          probeReceipt: old?.probeReceipt,
        })
        expect((await metricRow(otherRoute))?.current).toBe('confirmed')
      })
    },
  )

  it('keeps historical receipts when the shared reader is disabled or unavailable', async () => {
    await withDeliveryBook(
      async ({
        readerOriginsUnavailable,
        readerOriginsWithoutDatasourceAccess,
      }) => {
        const old = await metricRow('shared')
        expect(old?.current).toBe('confirmed')
        const historical = {
          current: 'unknown',
          lastReceipt: old?.lastReceipt,
        }

        readerOriginsUnavailable.add(sharedOrigin)
        expect(await metricRow('shared')).toMatchObject(historical)
        readerOriginsUnavailable.clear()
        readerOriginsWithoutDatasourceAccess.add(sharedOrigin)
        expect(await metricRow('shared')).toMatchObject(historical)

        readerOriginsWithoutDatasourceAccess.clear()
        vi.stubEnv('OTEL_DELIVERY_GRAFANA_URL', undefined)
        expect(await metricRow('shared')).toMatchObject(historical)
        expect((await metricRow('private'))?.current).toBe('confirmed')
      },
    )
  })

  it('requires a new authorized read to make a legacy receipt current', async () => {
    await withDeliveryBook(async ({ readerOriginsWithSample }) => {
      expect(await metricRow('shared')).toMatchObject({
        current: 'unknown',
        lastReceipt: { reference, receivedAt: latest },
        probeReceipt: latest,
      })
      readerOriginsWithSample.add(sharedOrigin)
      expect((await metricRow('shared'))?.current).toBe('confirmed')
      expect((await metricRow('private'))?.current).toBe('unknown')
    }, true)
  })

  it('keeps receipt unknown after exporter recovery until a fresh probe is found', () => {
    const now = Date.parse(latest)
    expect(currentDeliveryStatus(undefined, undefined, now)).toBe('unknown')
    expect(currentDeliveryStatus(recovery, sent, now)).toBe('unknown')
    expect(currentDeliveryStatus(recovery, latest, now)).toBe('confirmed')
    expect(currentDeliveryStatus(recovery, latest, now + 181_000)).toBe(
      'unknown',
    )
  })

  it('keeps a late receipt from a probe sent during an outage historical', () => {
    const afterRecovery = '2026-12-10T18:04:01.000Z'
    const now = Date.parse(afterRecovery)
    const handoff = { ...recovery, recoveredAt: latest }
    expect(
      currentDeliveryStatus(handoff, '2026-12-10T18:03:30.000Z', now),
    ).toBe('unknown')
    expect(currentDeliveryStatus(handoff, afterRecovery, now)).toBe('confirmed')
  })
})
