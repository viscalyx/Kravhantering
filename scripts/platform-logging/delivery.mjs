import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  deliveryKeys,
  deliveryReceiptAgeMs,
  otlpSignals,
  telemetryLogProbeTypes,
} from '../../lib/observability/telemetry-delivery-contract.ts'
import { timestamp } from './rules.mjs'

export const probeReference =
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u
export const probeService = /^[A-Za-z0-9_.-]{1,80}$/u
export const maximumProbeAge = 86_400_000
const maximumProbes = 600
const receiverScope = /^[a-f0-9]{64}$/u

function failure(status) {
  return Object.assign(new Error('Invalid delivery evidence request'), {
    status,
  })
}

export async function createDeliveryBook(directory, environment, write) {
  const path = join(directory, 'delivery-probes.json')
  const outagesPath = join(directory, 'delivery-receiver-outages.json')
  async function read(file, fallback) {
    try {
      return JSON.parse(await readFile(file, 'utf8'))
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return fallback
    }
  }
  let probes = await read(path, [])
  let receiverOutages = await read(outagesPath, {})
  let queue = Promise.resolve()

  function enqueue(change) {
    const next = queue.then(change)
    queue = next.catch(() => {})
    return next
  }

  function update(change) {
    return enqueue(async () => {
      const cutoff = new Date(Date.now() - maximumProbeAge).toISOString()
      const retained = probes.filter(entry => entry.probe.sentAt >= cutoff)
      const changed = change(retained).slice(-maximumProbes)
      await write(path, JSON.stringify(changed))
      probes = changed
    })
  }

  function list(service) {
    if (!probeService.test(service ?? '')) throw failure(400)
    const cutoff = new Date(Date.now() - maximumProbeAge).toISOString()
    return probes.filter(
      entry => entry.probe.service === service && entry.probe.sentAt >= cutoff,
    )
  }

  function readTarget(target) {
    const { instance, traceId, metricValue } = target ?? {}
    if (
      typeof instance !== 'string' ||
      !probeReference.test(instance) ||
      typeof traceId !== 'string' ||
      !/^[a-f0-9]{32}$/u.test(traceId) ||
      !Number.isSafeInteger(metricValue) ||
      metricValue <= 0 ||
      metricValue >= 2 ** 48
    )
      throw failure(400)
    return { instance, traceId, metricValue }
  }

  function add({ probe, kind }) {
    const sentAt = timestamp(probe?.sentAt)
    if (
      !probe ||
      !probeReference.test(probe.reference ?? '') ||
      probe.environment !== environment ||
      !probeService.test(probe.service ?? '') ||
      !sentAt ||
      Math.abs(Date.parse(sentAt) - Date.now()) > 60_000 ||
      (kind !== 'manual' && kind !== 'automatic') ||
      (probe.type !== undefined &&
        (kind !== 'manual' || !telemetryLogProbeTypes.includes(probe.type)))
    )
      throw failure(400)

    const { reference, service } = probe
    const entry = {
      probe: { reference, environment, service, sentAt },
      kind,
      receipts: {},
    }
    if (kind === 'manual') {
      if (probe.type !== undefined) entry.probe.type = probe.type
      else {
        if (probe.instance !== undefined)
          Object.assign(entry.probe, readTarget(probe))
        if (probe.private !== undefined)
          entry.probe.private = readTarget(probe.private)
      }
    }
    return update(entries => {
      if (entries.some(item => item.probe.reference === reference))
        throw failure(409)
      return [...entries, entry]
    })
  }

  function receive({ reference, receipts, receiverScopes = {} }) {
    if (
      !probeReference.test(reference ?? '') ||
      !receipts ||
      typeof receipts !== 'object'
    )
      throw failure(400)
    return update(entries => {
      const index = entries.findIndex(
        entry => entry.probe.reference === reference,
      )
      if (index < 0) throw failure(404)
      const entry = entries[index]
      const verified = { ...entry.receipts }
      const scopes = { ...entry.receiverScopes }
      for (const signal of deliveryKeys) {
        if (telemetryLogProbeTypes.includes(signal)) {
          const expected = entry.probe.type ?? 'security-log'
          if (signal !== expected) continue
        }
        const isPrivate = signal.startsWith('private-')
        if (isPrivate && !entry.probe.private) continue
        const receivedAt = timestamp(receipts[signal])
        if (!receivedAt || receivedAt < entry.probe.sentAt) continue
        verified[signal] ??= receivedAt
        const scope = receiverScopes?.[signal]
        if (
          !telemetryLogProbeTypes.includes(signal) &&
          (isPrivate || entry.probe.instance) &&
          typeof scope === 'string' &&
          receiverScope.test(scope)
        )
          scopes[signal] = scope
      }
      entries[index] = {
        ...entry,
        receipts: verified,
        ...(Object.keys(scopes).length ? { receiverScopes: scopes } : {}),
      }
      return entries
    })
  }

  function retainReceiverOutages(now) {
    const cutoff = new Date(now - deliveryReceiptAgeMs).toISOString()
    const retained = {}
    for (const [identity, outages] of Object.entries(receiverOutages)) {
      const live = Object.fromEntries(
        Object.entries(outages).filter(([, at]) => at >= cutoff),
      )
      if (Object.keys(live).length) retained[identity] = live
    }
    return retained
  }

  function checkReceivers({ reference, readerIdentity, route, unavailable }) {
    if (
      !probeReference.test(reference ?? '') ||
      !receiverScope.test(readerIdentity ?? '') ||
      (route !== 'shared' && route !== 'private') ||
      !Array.isArray(unavailable) ||
      unavailable.length > otlpSignals.length ||
      unavailable.some(signal => !otlpSignals.includes(signal))
    )
      throw failure(400)
    return enqueue(async () => {
      const entry = probes.find(entry => entry.probe.reference === reference)
      if (
        !entry ||
        !(route === 'private' ? entry.probe.private : entry.probe.instance)
      )
        throw failure(404)
      const identity = JSON.stringify([
        entry.probe.service,
        route,
        readerIdentity,
      ])
      const now = Date.now()
      const retained = retainReceiverOutages(now)
      const outages = retained[identity] ?? {}
      if (unavailable.length) {
        const at = new Date(now).toISOString()
        for (const signal of unavailable) {
          const key = route === 'private' ? `private-${signal}` : signal
          outages[key] = at
        }
        await write(
          outagesPath,
          JSON.stringify({ ...retained, [identity]: outages }),
        )
        receiverOutages = { ...retained, [identity]: outages }
      }
      return outages
    })
  }

  async function prune() {
    const cutoff = new Date(Date.now() - maximumProbeAge).toISOString()
    if (probes.some(entry => entry.probe.sentAt < cutoff))
      await update(entries => entries)
    await enqueue(async () => {
      const retained = retainReceiverOutages(Date.now())
      if (JSON.stringify(retained) === JSON.stringify(receiverOutages)) return
      await write(outagesPath, JSON.stringify(retained))
      receiverOutages = retained
    })
  }

  return { add, checkReceivers, list, prune, receive }
}
