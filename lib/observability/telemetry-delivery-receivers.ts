import { URL } from 'node:url'
import { z } from 'zod'
import { requestPlatformLogging } from './platform-logging-client'
import type {
  DeliveryKey,
  OtlpRoute,
  OtlpSignal,
  TelemetryProbe,
  TelemetryReceipts,
} from './telemetry-delivery-contract'
import { deliveryProbeEvent } from './telemetry-delivery-signals'

const boundedService = /^[A-Za-z0-9_.-]{1,80}$/u
const boundedEnvironment = /^[A-Za-z0-9_-]{1,40}$/u

function grafanaReader(route: OtlpRoute) {
  const prefix =
    route === 'private' ? 'OTEL_GOVERNANCE_DELIVERY' : 'OTEL_DELIVERY'
  const endpoint = process.env[`${prefix}_GRAFANA_URL`]?.trim()
  const token = process.env[`${prefix}_GRAFANA_TOKEN`]?.trim()
  if (!endpoint || !token) return
  const base = URL.parse(endpoint)
  if (!base || base.username || base.password || base.search || base.hash)
    return
  if (
    route === 'private' &&
    (token === process.env.OTEL_DELIVERY_GRAFANA_TOKEN?.trim() ||
      base.origin ===
        URL.parse(process.env.OTEL_DELIVERY_GRAFANA_URL?.trim() ?? '')?.origin)
  )
    return
  if (
    base.protocol !== 'https:' &&
    !(
      base.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
    )
  )
    return
  return (path: string, query?: Record<string, string>) => {
    const target = new URL(path, base)
    if (query) target.search = new URLSearchParams(query).toString()
    return fetch(target, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(4_000),
    })
      .then(response =>
        response.ok ? (response.json() as Promise<unknown>) : undefined,
      )
      .catch(() => undefined)
  }
}

const metricResponse = z.object({
  status: z.literal('success'),
  data: z.object({
    result: z.array(
      z.object({ values: z.array(z.tuple([z.number(), z.string()])) }),
    ),
  }),
})
const logResponse = z.object({
  status: z.literal('success'),
  data: z.object({
    result: z.array(
      z.object({
        values: z.array(
          z
            .tuple([z.string(), z.literal(deliveryProbeEvent)])
            .rest(z.unknown()),
        ),
      }),
    ),
  }),
})
const traceResponse = z.object({
  batches: z.array(
    z.object({
      scopeSpans: z.array(
        z.object({
          spans: z.array(
            z.object({
              name: z.string(),
              attributes: z
                .array(
                  z.object({
                    key: z.string(),
                    value: z.object({ stringValue: z.string().optional() }),
                  }),
                )
                .optional(),
            }),
          ),
        }),
      ),
    }),
  ),
})
const receipt = z.object({
  at: z.iso.datetime(),
  id: z.string().regex(/^[a-f0-9]{64}$/u),
})

export async function checkSecurityProbe(
  reference: string,
  receiver: 'security-log' | 'protected-journal',
) {
  const path = `/delivery/${receiver}/${reference}`
  const token =
    receiver === 'security-log'
      ? process.env.PLATFORM_LOG_SECURITY_PROBE_TOKEN
      : undefined
  if (receiver === 'security-log' && !token) return 'unknown'
  const { status, data } = await requestPlatformLogging(
    path,
    'GET',
    undefined,
    token,
  )
  if (status === 404) return 'absent'
  return status === 200 && receipt.safeParse(data).success ? 'found' : 'unknown'
}

export function hasPrivateDeliveryReader() {
  return Boolean(grafanaReader('private'))
}

async function checkOtlpProbe(probe: TelemetryProbe, route: OtlpRoute) {
  const { sentAt, environment, service, reference } = probe
  const { instance, traceId, metricValue } =
    (route === 'private' ? probe.private : probe) ?? {}
  const isPrivate = route === 'private'
  const read = grafanaReader(route)
  if (
    !read ||
    !instance ||
    !traceId ||
    !metricValue ||
    !boundedService.test(service) ||
    !boundedEnvironment.test(environment)
  )
    return []
  const profile = await read('/api/user')
  if (
    !z
      .object({ login: z.string().min(1), orgId: z.number().positive() })
      .safeParse(profile).success
  )
    return []

  const start = Date.parse(sentAt)
  const end = Math.min(Date.now(), start + 90_000)
  const seconds = Math.max(1, Math.ceil((end - start) / 1000))
  const source = '/api/datasources/proxy/uid'
  const metricRoute = isPrivate ? ',delivery_route="private"' : ''
  const logRoute = isPrivate ? ' | delivery_route="private"' : ''
  const [metrics, logs, traces] = await Promise.all([
    read(`${source}/Prometheus/api/v1/query`, {
      query: `kravhantering_delivery_probe{environment="${environment}",job="${service}",instance="${instance}"${metricRoute}}[${seconds}s]`,
      time: String(end / 1000),
    }),
    read(`${source}/Loki/loki/api/v1/query_range`, {
      query: `{service_name="${service}"} |= "${deliveryProbeEvent}" | environment="${environment}" | probe_reference="${reference}"${logRoute}`,
      start: `${start}000000`,
      end: `${end}000000`,
      limit: '1',
    }),
    read(`${source}/Tempo/api/traces/${traceId}`),
  ])
  const found: OtlpSignal[] = []
  const samples = metricResponse.safeParse(metrics)
  if (
    samples.success &&
    samples.data.data.result.some(row =>
      row.values.some(
        ([at, value]) => at * 1000 >= start && Number(value) === metricValue,
      ),
    )
  )
    found.push('metrics')
  const entries = logResponse.safeParse(logs)
  if (
    entries.success &&
    entries.data.data.result.some(stream => stream.values.length)
  )
    found.push('logs')
  const trace = traceResponse.safeParse(traces)
  if (
    trace.success &&
    trace.data.batches.some(batch =>
      batch.scopeSpans.some(scope =>
        scope.spans.some(
          span =>
            span.name === deliveryProbeEvent &&
            span.attributes?.some(
              attribute =>
                attribute.key === 'probe.reference' &&
                attribute.value.stringValue === reference,
            ) &&
            (!isPrivate ||
              span.attributes.some(
                attribute =>
                  attribute.key === 'delivery_route' &&
                  attribute.value.stringValue === 'private',
              )),
        ),
      ),
    )
  )
    found.push('traces')
  return found
}

export async function checkDeliveryReceivers(
  probe: TelemetryProbe,
  checkPrivate: boolean,
): Promise<TelemetryReceipts> {
  const [shared, privateSignals, security] = await Promise.all([
    checkOtlpProbe(probe, 'shared'),
    checkPrivate ? checkOtlpProbe(probe, 'private') : [],
    checkSecurityProbe(probe.reference, 'security-log'),
  ])
  const verified: DeliveryKey[] = [
    ...shared,
    ...privateSignals.map((signal): DeliveryKey => `private-${signal}`),
  ]
  if (security === 'found') verified.push('security-log')
  const checked = new Date().toISOString()
  return Object.fromEntries(verified.map(signal => [signal, checked]))
}
