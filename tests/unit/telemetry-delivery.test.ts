import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  currentDeliveryStatus,
  deliveryStatus,
} from '@/lib/observability/telemetry-delivery'
import type {
  OtlpRoute,
  TelemetryHandoff,
  TelemetryProbe,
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

describe('telemetry delivery evidence', () => {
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
