import { createHmac } from 'node:crypto'
import { URL } from 'node:url'
import { z } from 'zod'
import { requestPlatformLogging } from './platform-logging-client'
import type {
  OtlpRoute,
  OtlpSignal,
  TelemetryProbe,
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
  const origin = base.origin
  async function read(
    path: string,
    query?: Record<string, string>,
  ): Promise<{ data?: unknown; emptyNotFound?: boolean } | undefined> {
    const target = new URL(path, origin)
    if (query) target.search = new URLSearchParams(query).toString()
    try {
      const response = await fetch(target, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        redirect: 'error',
        signal: AbortSignal.timeout(4_000),
      })
      if (response.ok) return { data: await response.json() }
      if (response.status === 404)
        return { emptyNotFound: (await response.text()) === '' }
    } catch {
      return undefined
    }
  }
  return {
    read,
    readerIdentity: (key: string) =>
      createHmac('sha256', key)
        .update(JSON.stringify([route, origin, token]))
        .digest('hex'),
    receiverScope: (key: string, orgId: number) =>
      createHmac('sha256', key)
        .update(JSON.stringify([route, origin, orgId, token]))
        .digest('hex'),
  }
}

const grafanaProfile = z.object({
  login: z.string().min(1),
  orgId: z.number().positive(),
})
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

export type SecurityProbeLookup = 'unknown' | 'absent' | 'found'

async function readPlatformProbe(
  path: string,
  token?: string,
): Promise<{ state: 'found'; at: string } | { state: 'absent' | 'unknown' }> {
  const { status, data } = await requestPlatformLogging(
    path,
    'GET',
    undefined,
    token,
    'Probe unavailable',
  )
  if (status === 404) return { state: 'absent' }
  const parsed = receipt.safeParse(data)
  return status === 200 && parsed.success
    ? { state: 'found', at: parsed.data.at }
    : { state: 'unknown' }
}

export async function findCapacityProbe(
  reference: string,
  receiver: 'operations' | 'protected-journal',
): Promise<string | undefined> {
  const result = await readPlatformProbe(
    `/delivery/${receiver}/${reference}?type=capacity-log`,
  )
  return result.state === 'found' ? result.at : undefined
}

export async function checkSecurityProbe(
  reference: string,
  receiver: 'security-log' | 'protected-journal',
): Promise<SecurityProbeLookup> {
  const path = `/delivery/${receiver}/${reference}`
  const token =
    receiver === 'security-log'
      ? process.env.PLATFORM_LOG_SECURITY_PROBE_TOKEN
      : undefined
  if (receiver === 'security-log' && !token) return 'unknown'
  return (await readPlatformProbe(path, token)).state
}

interface OtlpProbeCheck {
  found: OtlpSignal[]
  readable: OtlpSignal[]
  readerIdentity: string
  scope?: string
}

export async function checkOtlpProbe(
  probe: TelemetryProbe,
  route: OtlpRoute,
): Promise<OtlpProbeCheck | undefined> {
  const { sentAt, environment, service, reference } = probe
  const { instance, traceId, metricValue } =
    (route === 'private' ? probe.private : probe) ?? {}
  const isPrivate = route === 'private'
  const reader = grafanaReader(route)
  const scopeKey = process.env.PLATFORM_LOG_OPERATOR_TOKEN
  if (
    !reader ||
    !scopeKey ||
    !instance ||
    !traceId ||
    !metricValue ||
    !boundedService.test(service) ||
    !boundedEnvironment.test(environment)
  )
    return undefined
  const { read } = reader
  const readerIdentity = reader.readerIdentity(scopeKey)
  const profile = await read('/api/user')
  const authorized = grafanaProfile.safeParse(profile?.data)
  if (!authorized.success) return { readerIdentity, readable: [], found: [] }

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
  const readable: OtlpSignal[] = []
  const found: OtlpSignal[] = []
  const samples = metricResponse.safeParse(metrics?.data)
  if (samples.success) readable.push('metrics')
  if (
    samples.success &&
    samples.data.data.result.some(row =>
      row.values.some(
        ([at, value]) => at * 1000 >= start && Number(value) === metricValue,
      ),
    )
  )
    found.push('metrics')
  const entries = logResponse.safeParse(logs?.data)
  if (entries.success) readable.push('logs')
  if (
    entries.success &&
    entries.data.data.result.some(stream => stream.values.length)
  )
    found.push('logs')
  const trace = traceResponse.safeParse(traces?.data)
  // Tempo returns an empty 404 for a trace that has not arrived.
  if (trace.success || traces?.emptyNotFound) readable.push('traces')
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
  return {
    readerIdentity,
    scope: reader.receiverScope(scopeKey, authorized.data.orgId),
    readable,
    found,
  }
}
