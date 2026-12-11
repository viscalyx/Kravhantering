import { randomUUID } from 'node:crypto'
import {
  getOpenTelemetryEnvironment,
  getOpenTelemetryServiceName,
} from './otel-config'
import { requestPlatformLogging } from './platform-logging-client'
import {
  type DeliveryKey,
  type OtlpDeliveryKey,
  type OtlpRoute,
  type OtlpSignal,
  otlpSignals,
  type TelemetryDeliveryRow,
  type TelemetryDeliveryStatus,
  type TelemetryHandoff,
  type TelemetryProbe,
  type TelemetryReceipts,
  type TelemetryReceiverScopes,
} from './telemetry-delivery-contract'
import {
  checkOtlpProbe,
  checkSecurityProbe,
} from './telemetry-delivery-receivers'
import {
  emitSecurityDeliveryProbe,
  getTelemetryDeliverySignals,
} from './telemetry-delivery-signals'

interface ProbeEntry {
  kind: 'manual' | 'automatic'
  probe: TelemetryProbe
  receipts: TelemetryReceipts
  receiverScopes?: TelemetryReceiverScopes
}

const receivers = {
  logs: 'Loki',
  metrics: 'Prometheus',
  traces: 'Tempo',
  'security-log': 'security-log',
}
const receiptAgeMs = 180_000
const handoffAgeMs = 120_000

function identity() {
  const service = getOpenTelemetryServiceName()
  return {
    environment: getOpenTelemetryEnvironment(),
    service: /^[A-Za-z0-9_.-]{1,80}$/u.test(service)
      ? service
      : 'kravhantering',
  }
}

async function platformData<T>(
  path: string,
  method?: string,
  body?: unknown,
): Promise<T> {
  const { status, data } = await requestPlatformLogging(path, method, body)
  if (status !== 200) throw new Error('Telemetry delivery evidence unavailable')
  return data as T
}

function deliveryScope(service: string) {
  return new URLSearchParams({
    service,
    environment: getOpenTelemetryEnvironment(),
  })
}

function listProbes(service: string) {
  return platformData<ProbeEntry[]>(
    `/delivery/probes?${deliveryScope(service)}`,
  )
}

export async function sendDeliveryProbe(
  kind: ProbeEntry['kind'],
): Promise<TelemetryProbe> {
  const probe = {
    ...identity(),
    reference: randomUUID(),
    sentAt: new Date().toISOString(),
  }
  const shared =
    kind === 'manual'
      ? getTelemetryDeliverySignals()?.prepare(probe)
      : undefined
  const privateRoute =
    kind === 'manual'
      ? getTelemetryDeliverySignals('private')?.prepare(probe)
      : undefined
  const selection: TelemetryProbe = {
    ...probe,
    ...shared?.target,
    private: privateRoute?.target,
  }
  await platformData('/delivery/probes', 'POST', { probe: selection, kind })
  emitSecurityDeliveryProbe(selection.reference, selection.sentAt)
  await Promise.allSettled(
    [shared, privateRoute].map(async route => route?.send()),
  )
  return selection
}

async function saveReceipts(
  entry: ProbeEntry,
  receipts: TelemetryReceipts,
  receiverScopes?: TelemetryReceiverScopes,
): Promise<void> {
  await platformData('/delivery/receipts', 'POST', {
    reference: entry.probe.reference,
    receipts,
    receiverScopes,
  })
  entry.receipts = { ...receipts, ...entry.receipts }
  if (receiverScopes)
    entry.receiverScopes = { ...entry.receiverScopes, ...receiverScopes }
}

function deliveryKey(route: OtlpRoute, signal: OtlpSignal): OtlpDeliveryKey {
  return route === 'private' ? `private-${signal}` : signal
}

async function confirmOtlpProbe(
  entries: ProbeEntry[],
  selected: ProbeEntry | undefined,
  route: OtlpRoute,
): Promise<TelemetryReceiverScopes> {
  const hasTarget = (entry: ProbeEntry) =>
    Boolean(route === 'private' ? entry.probe.private : entry.probe.instance)
  const entry =
    selected && hasTarget(selected) ? selected : entries.find(hasTarget)
  if (!entry) return {}
  const check = await checkOtlpProbe(entry.probe, route)
  if (!check) return {}

  const readable: TelemetryReceiverScopes = {}
  for (const signal of check.readable)
    readable[deliveryKey(route, signal)] = check.scope
  const receipts: TelemetryReceipts = {}
  const receiverScopes: TelemetryReceiverScopes = {}
  const receivedAt = new Date().toISOString()
  for (const signal of check.found) {
    const key = deliveryKey(route, signal)
    if (entry.receiverScopes?.[key] === check.scope) continue
    receipts[key] = receivedAt
    receiverScopes[key] = check.scope
  }
  if (Object.keys(receipts).length)
    await saveReceipts(entry, receipts, receiverScopes)
  return readable
}

async function confirmSecurityProbe(entry: ProbeEntry): Promise<void> {
  if (
    (await checkSecurityProbe(entry.probe.reference, 'security-log')) ===
    'found'
  )
    await saveReceipts(entry, { 'security-log': new Date().toISOString() })
}

function latestReceipt(entries: ProbeEntry[], signal: DeliveryKey) {
  const entry = entries.find(entry => entry.receipts[signal])
  return entry
    ? {
        sentAt: entry.probe.sentAt,
        reference: entry.probe.reference,
        receivedAt: entry.receipts[signal] as string,
      }
    : undefined
}

export function currentDeliveryStatus(
  handoff: TelemetryHandoff | undefined,
  sentAt: string | undefined,
  now: number,
): 'unknown' | 'confirmed' {
  if (
    handoff &&
    now - Date.parse(handoff.at) <= handoffAgeMs &&
    handoff.outcome === 'failed'
  )
    return 'unknown'
  if (
    !sentAt ||
    now - Date.parse(sentAt) > receiptAgeMs ||
    (handoff?.failedAt && sentAt <= handoff.failedAt) ||
    (handoff?.recoveredAt && sentAt <= handoff.recoveredAt)
  )
    return 'unknown'
  return 'confirmed'
}

export async function deliveryStatus(
  reference?: string,
): Promise<TelemetryDeliveryStatus | null> {
  const { environment, service } = identity()
  const [entries, handoffs] = await Promise.all([
    listProbes(service),
    platformData<Partial<Record<OtlpDeliveryKey, TelemetryHandoff>>>(
      `/delivery/handoffs?${deliveryScope(service)}`,
    ),
  ])
  entries.sort((left, right) =>
    right.probe.sentAt.localeCompare(left.probe.sentAt),
  )
  const selected = reference
    ? entries.find(
        entry => entry.probe.reference === reference && entry.kind === 'manual',
      )
    : entries.find(entry => entry.kind === 'manual')
  if (reference && !selected) return null
  const privateEnabled = Boolean(getTelemetryDeliverySignals('private'))
  const [sharedScopes, privateScopes] = await Promise.all([
    confirmOtlpProbe(entries, selected, 'shared'),
    privateEnabled ? confirmOtlpProbe(entries, selected, 'private') : undefined,
    selected ? confirmSecurityProbe(selected) : undefined,
  ])
  const now = Date.now()

  function otlpRow(signal: OtlpSignal, route: OtlpRoute): TelemetryDeliveryRow {
    const key = deliveryKey(route, signal)
    const available = route === 'shared' || privateEnabled
    const handoff = available ? handoffs[key] : undefined
    const lastReceipt = available ? latestReceipt(entries, key) : undefined
    const scope = (route === 'private' ? privateScopes : sharedScopes)?.[key]
    const currentReceipt = scope
      ? entries.find(
          entry => entry.receipts[key] && entry.receiverScopes?.[key] === scope,
        )
      : undefined
    return {
      signal,
      route,
      receiver: receivers[signal],
      handoff,
      lastReceipt,
      probeReceipt: available ? selected?.receipts[key] : undefined,
      current:
        handoff && now - Date.parse(handoff.at) <= handoffAgeMs
          ? currentDeliveryStatus(handoff, currentReceipt?.probe.sentAt, now)
          : 'unknown',
    }
  }

  const security = await securityRow(entries, selected, now)
  return {
    environment,
    probe: selected?.probe,
    rows: [
      ...otlpSignals.map(signal => otlpRow(signal, 'shared')),
      ...otlpSignals.map(signal => otlpRow(signal, 'private')),
      security,
    ],
  }
}

async function securityRow(
  entries: ProbeEntry[],
  selected: ProbeEntry | undefined,
  now: number,
): Promise<TelemetryDeliveryRow> {
  const latest = entries[0]
  const local = latest
    ? await checkSecurityProbe(latest.probe.reference, 'protected-journal')
    : undefined
  const grace = securityGraceMs()
  let current: TelemetryDeliveryRow['current'] = latest
    ? await resolveSecurityDelivery(latest, now, grace)
    : 'unknown'
  if (current === 'unknown' && local === 'found') {
    const settled = entries.find(
      entry => now - Date.parse(entry.probe.sentAt) >= grace,
    )
    if (
      settled &&
      settled !== latest &&
      (await resolveSecurityDelivery(settled, now, grace)) === 'failed'
    )
      current = 'failed'
  }
  return {
    signal: 'security-log',
    receiver: receivers['security-log'],
    handoff:
      latest && local === 'found'
        ? {
            at: latest.probe.sentAt,
            receiver: 'protected-journal',
            outcome: 'acknowledged',
          }
        : undefined,
    current,
    lastReceipt: latestReceipt(entries, 'security-log'),
    probeReceipt: selected?.receipts['security-log'],
  }
}

function secondsSetting(
  key: string,
  fallback: number,
  min: number,
  max: number,
) {
  const seconds = Number(process.env[key])
  return Number.isInteger(seconds) && seconds >= min && seconds <= max
    ? seconds
    : fallback
}

const securityGraceMs = () =>
  secondsSetting('PLATFORM_LOG_PROBE_GRACE_SECONDS', 90, 5, 600) * 1000

async function resolveSecurityDelivery(
  entry: ProbeEntry,
  now: number,
  grace: number,
) {
  const age = now - Date.parse(entry.probe.sentAt)
  if (age > grace * 2 + 120_000) return 'unknown'
  if (entry.receipts['security-log'] && age <= receiptAgeMs) return 'confirmed'
  const [local, received] = await Promise.all([
    checkSecurityProbe(entry.probe.reference, 'protected-journal'),
    checkSecurityProbe(entry.probe.reference, 'security-log'),
  ])
  if (received === 'found') {
    const receipts = { 'security-log': new Date(now).toISOString() }
    await saveReceipts(entry, receipts)
    return age <= Math.max(receiptAgeMs, grace) ? 'confirmed' : 'unknown'
  }
  return local === 'found' && age >= grace && received === 'absent'
    ? 'failed'
    : 'unknown'
}

export function startSecurityDeliveryWatch(): NodeJS.Timeout | undefined {
  if (
    !process.env.PLATFORM_LOG_SECURITY_PROBE_TOKEN ||
    !process.env.PLATFORM_LOG_URL
  )
    return undefined
  const interval =
    secondsSetting('PLATFORM_LOG_PROBE_INTERVAL_SECONDS', 60, 5, 300) * 1000
  const grace = securityGraceMs()
  const { environment, service } = identity()
  let running = false
  async function tick() {
    if (running) return
    running = true
    const now = Date.now()
    let result: 'unknown' | 'confirmed' | 'failed' = 'unknown'
    try {
      const entries = (await listProbes(service)).filter(
        entry => entry.kind === 'automatic',
      )
      const latest = entries.at(-1)
      if (!latest || now - Date.parse(latest.probe.sentAt) >= interval)
        await sendDeliveryProbe('automatic')
      const settled = entries.findLast(
        entry => now - Date.parse(entry.probe.sentAt) >= grace,
      )
      if (settled) result = await resolveSecurityDelivery(settled, now, grace)
    } catch {
      // The next independent probe can recover from a platform interruption.
    } finally {
      getTelemetryDeliverySignals()?.recordSecurityStatus(
        environment,
        result,
        now,
      )
      running = false
    }
  }
  void tick()
  return setInterval(() => void tick(), interval).unref()
}
