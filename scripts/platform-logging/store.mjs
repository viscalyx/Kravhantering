import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import {
  appendFile,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import {
  DEFAULT_LOG_RETENTION_DAYS,
  MAX_LOG_RETENTION_DAYS,
} from '../../lib/observability/platform-logging-contract.ts'
import {
  capacityDeliveryProbeEvent,
  otlpSignals,
  securityDeliveryProbeEvent,
} from '../../lib/observability/telemetry-delivery-contract.ts'
import { cspMetrics, cspWindowMs } from './csp-observations.mjs'
import {
  createDeliveryBook,
  maximumProbeAge,
  probeReference,
} from './delivery.mjs'
import {
  approvedRecord,
  isRestrictedChannel,
  parseSourceRecord,
  privateJournal,
  recordChannel,
  sourceRules,
  timestamp,
} from './rules.mjs'

const dayMs = 86_400_000
const pageSize = 50
const previewLifetimeMs = 300_000
const previewLimit = 1000
const handoffWindowMs = 300_000
const recordId = /^[0-9a-f]{64}$/u

function failure(status, message) {
  return Object.assign(new Error(message), { status })
}

function key(row) {
  return `${row.time}~${row.id}`
}

function cutoffTime(days, now) {
  return new Date(now.getTime() - days * dayMs).toISOString()
}

async function atomicFile(file, contents) {
  const temporary = `${file}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, contents, { mode: 0o600 })
    await rename(temporary, file)
  } finally {
    await rm(temporary, { force: true })
  }
}

async function* readRecords(file) {
  const input = createReadStream(file)
  const lines = createInterface({ input, crlfDelay: Infinity })
  try {
    for await (const line of lines) {
      const row = parseSourceRecord(line)
      if (row) yield row
    }
  } finally {
    lines.close()
    input.destroy()
  }
}

export async function createPlatformLogStore(directory, config) {
  const definitions = sourceRules(config.sources, config.privateSources)
  const byId = new Map(definitions.map(rule => [rule.id, rule]))
  let policies = new Map()
  let initialCutoffs = new Map()
  const previews = new Map()
  const policyPath = join(directory, 'retention.json')
  const cursorPath = join(directory, 'cursor')
  let queue = Promise.resolve()

  await mkdir(directory, { mode: 0o700, recursive: true })
  for (const rule of definitions)
    await mkdir(join(directory, rule.id), { mode: 0o700, recursive: true })
  try {
    const saved = JSON.parse(await readFile(policyPath, 'utf8'))
    for (const [id, days] of Object.entries(saved)) {
      if (
        byId.has(id) &&
        Number.isSafeInteger(days) &&
        days >= 1 &&
        days <= MAX_LOG_RETENTION_DAYS
      ) {
        policies.set(id, days)
        const cutoff = timestamp(saved.initialCutoffs?.[id])
        if (cutoff) initialCutoffs.set(id, cutoff)
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  const delivery = await createDeliveryBook(
    directory,
    config.environment,
    atomicFile,
  )

  const retainDays = id => policies.get(id) ?? DEFAULT_LOG_RETENTION_DAYS

  function retentionCutoff(id, now) {
    const rollingCutoff = cutoffTime(retainDays(id), now)
    const initialCutoff = initialCutoffs.get(id)
    return initialCutoff && initialCutoff < rollingCutoff
      ? initialCutoff
      : rollingCutoff
  }

  async function saveRetention(nextPolicies, nextCutoffs) {
    // Keep the existing numeric stream entries readable by older collectors.
    const saved = Object.fromEntries(nextPolicies)
    if (nextCutoffs.size) saved.initialCutoffs = Object.fromEntries(nextCutoffs)
    await atomicFile(policyPath, JSON.stringify(saved))
  }

  function serialized(action) {
    const next = queue.then(action)
    queue = next.catch(() => {})
    return next
  }

  const isPrivate = rule => rule.destinations.includes(privateJournal)

  function settings(includePrivate = false) {
    return {
      environment: config.environment,
      rules: definitions
        .filter(rule => includePrivate || !isPrivate(rule))
        .map(rule => ({ ...rule, retentionDays: retainDays(rule.id) })),
    }
  }

  function validateRule(id, days, includePrivate) {
    const rule = byId.get(id)
    if (!rule || (isPrivate(rule) && !includePrivate))
      throw failure(404, 'Log stream unavailable')
    if (
      !Number.isSafeInteger(days) ||
      days < 1 ||
      days > MAX_LOG_RETENTION_DAYS
    ) {
      throw failure(400, 'Invalid retention period')
    }
  }

  function previewRetention(
    id,
    days,
    now = new Date(),
    includePrivate = false,
  ) {
    validateRule(id, days, includePrivate)
    for (const [token, preview] of previews) {
      if (preview.expiresAt < now.getTime()) previews.delete(token)
    }
    if (previews.size >= previewLimit)
      throw failure(503, 'Retention previews temporarily unavailable')
    const confirmation = randomUUID()
    const cutoff = cutoffTime(days, now)
    previews.set(confirmation, {
      id,
      days,
      cutoff,
      prior: retainDays(id),
      expiresAt: now.getTime() + previewLifetimeMs,
    })
    return { cutoff, confirmation }
  }

  async function* files(rule) {
    const folder = join(directory, rule.id)
    for (const filename of await readdir(folder)) {
      if (/^\d{4}-\d{2}-\d{2}\.jsonl$/u.test(filename))
        yield join(folder, filename)
    }
  }

  async function removeExpired(rule, now) {
    const cutoff = retentionCutoff(rule.id, now)
    const cutoffDay = cutoff.slice(0, 10)
    for await (const file of files(rule)) {
      const day = file.slice(-16, -6)
      if (day < cutoffDay) {
        await rm(file)
        continue
      }
      if (day > cutoffDay) continue
      const temporary = `${file}.${randomUUID()}.tmp`
      const output = await open(temporary, 'wx', 0o600)
      let retained = false
      let expired = false
      try {
        try {
          for await (const row of readRecords(file)) {
            if (row.time < cutoff) {
              expired = true
            } else {
              retained = true
              await output.write(`${JSON.stringify(row)}\n`)
            }
          }
        } finally {
          await output.close()
        }
        if (expired && retained) await rename(temporary, file)
        if (expired && !retained) await rm(file)
      } finally {
        await rm(temporary, { force: true })
      }
    }
  }

  function changeRetention(
    id,
    days,
    token,
    now = new Date(),
    includePrivate = false,
  ) {
    return serialized(async () => {
      validateRule(id, days, includePrivate)
      const prior = retainDays(id)
      const preview = previews.get(token)
      if (token !== undefined || days < prior) {
        if (
          !preview ||
          preview.id !== id ||
          preview.days !== days ||
          preview.prior !== prior ||
          preview.expiresAt < now.getTime()
        ) {
          throw failure(409, 'Refresh the retention preview')
        }
      }
      if (days === prior) return settings(includePrivate)
      const next = new Map(policies)
      next.set(id, days)
      const nextCutoffs = new Map(initialCutoffs)
      if (days < prior) nextCutoffs.set(id, preview.cutoff)
      await saveRetention(next, nextCutoffs)
      policies = next
      initialCutoffs = nextCutoffs
      for (const [confirmation, outstanding] of previews) {
        if (outstanding.id === id) previews.delete(confirmation)
      }
      return settings(includePrivate)
    })
  }

  function ingest(source, message, receivedAt, journalCursor) {
    return serialized(async () => {
      const fallback = byId.get(`${source}~unclassified`)
      if (!fallback) throw failure(400, 'Unknown log source')
      const received = receivedAt.toISOString()
      const parsed = parseSourceRecord(message)
      const channel = recordChannel(parsed)
      const restricted = isRestrictedChannel(channel)
      const candidate =
        typeof parsed?.channel === 'string'
          ? byId.get(`${source}~${restricted ? channel : parsed.channel}`)
          : undefined
      const approved = candidate?.channel ? candidate : undefined
      const localFallback =
        restricted || isPrivate(fallback)
          ? byId.get(`${source}~private-unclassified`)
          : fallback
      // Source protection stays with the file even if the source is later reconfigured.
      const rule =
        !restricted && isPrivate(fallback)
          ? localFallback
          : (approved ?? localFallback)
      const eventTime = timestamp(parsed?.ts) ?? timestamp(parsed?.timestamp)
      const time = eventTime ?? received
      const id = createHash('sha256')
        .update(`${source}\0${journalCursor}`)
        .digest('hex')
      const record = {
        id,
        source,
        channel,
        time,
        timeSource: eventTime ? 'event' : 'received',
        payload: approved ? approvedRecord(parsed, approved.channel) : message,
      }
      if (time >= retentionCutoff(rule.id, receivedAt)) {
        const file = join(directory, rule.id, `${time.slice(0, 10)}.jsonl`)
        await appendFile(file, `${JSON.stringify(record)}\n`, { mode: 0o600 })
      }
      await atomicFile(cursorPath, journalCursor)
    })
  }

  async function* visibleRows(receiver, now) {
    for (const rule of definitions) {
      if (receiver !== privateJournal && !rule.destinations.includes(receiver))
        continue
      const cutoff = retentionCutoff(rule.id, now)
      for await (const file of files(rule)) {
        if (file.slice(-16, -6) < cutoff.slice(0, 10)) continue
        for await (const row of readRecords(file)) {
          if (row.time >= cutoff) yield row
        }
      }
    }
  }

  function list(receiver, before, now = new Date()) {
    return serialized(async () => {
      const rows = []
      for await (const row of visibleRows(receiver, now)) {
        if (before && key(row) >= before) continue
        if (rows.some(existing => existing.id === row.id)) continue
        const summary = {
          id: row.id,
          source: row.source,
          channel: row.channel,
          time: row.time,
          timeSource: row.timeSource,
        }
        const index = rows.findIndex(existing => key(existing) < key(summary))
        if (index < 0) rows.push(summary)
        else rows.splice(index, 0, summary)
        if (rows.length > pageSize + 1) rows.pop()
      }
      const hasNext = rows.length > pageSize
      if (hasNext) rows.pop()
      return { rows, next: hasNext ? key(rows.at(-1)) : null }
    })
  }

  function read(receiver, id, now = new Date()) {
    if (!recordId.test(id)) return Promise.resolve(null)
    return serialized(async () => {
      for await (const row of visibleRows(receiver, now)) {
        if (row.id === id) return row
      }
      return null
    })
  }

  async function* recentChannelRows(receiver, channel, from, now) {
    const oldest = new Date(
      Math.max(from, now.getTime() - maximumProbeAge),
    ).toISOString()
    for (const rule of definitions) {
      if (
        (rule.channel !== channel && rule.channel !== null) ||
        !rule.destinations.includes(receiver)
      )
        continue
      const cutoff = retentionCutoff(rule.id, now)
      for await (const file of files(rule)) {
        if (file.slice(-16, -6) < oldest.slice(0, 10)) continue
        for await (const row of readRecords(file)) {
          if (
            row.channel === channel &&
            row.time >= oldest &&
            row.time >= cutoff
          )
            yield row
        }
      }
    }
  }

  function lookupProbe(receiver, channel, matches, now) {
    return serialized(async () => {
      for await (const row of recentChannelRows(receiver, channel, 0, now)) {
        const message =
          typeof row.payload === 'string'
            ? parseSourceRecord(row.payload)
            : row.payload
        if (message && matches(message)) return { at: row.time, id: row.id }
      }
      return null
    })
  }

  function lookupSecurityProbe(receiver, reference, now = new Date()) {
    if (!probeReference.test(reference)) return Promise.resolve(null)
    return lookupProbe(
      receiver,
      'security-audit',
      message =>
        message.event === securityDeliveryProbeEvent &&
        message.request?.requestId === reference,
      now,
    )
  }

  function lookupCapacityProbe(receiver, reference, now = new Date()) {
    if (!probeReference.test(reference)) return Promise.resolve(null)
    return lookupProbe(
      receiver,
      'capacity-observability',
      message =>
        message.event === capacityDeliveryProbeEvent &&
        message.event_id === reference,
      now,
    )
  }

  async function* cspRows(kind, now) {
    const receiver = kind === 'edge' ? 'operations' : 'security-log'
    const channel = kind === 'edge' ? 'csp-edge' : 'security-audit'
    const until = now.toISOString()
    for await (const row of recentChannelRows(
      receiver,
      channel,
      now.getTime() - cspWindowMs,
      now,
    )) {
      if (row.time <= until) yield row
    }
  }

  function cspObservations(kind, now = new Date()) {
    return cspMetrics(kind, cspRows(kind, now), config.environment)
  }

  function readHandoff(row, service) {
    const message =
      typeof row.payload === 'string'
        ? parseSourceRecord(row.payload)
        : row.payload
    if (
      message?.event !== 'otlp.export.completed' ||
      message.service !== service ||
      message.environment !== config.environment ||
      !otlpSignals.includes(message.signal) ||
      !['acknowledged', 'failed'].includes(message.outcome) ||
      typeof message.receiver !== 'string' ||
      !/^[A-Za-z0-9_-]{1,40}$/u.test(message.receiver)
    ) {
      return undefined
    }
    return message
  }

  function deliveryHandoffs(service, now = new Date()) {
    return serialized(async () => {
      const results = {}
      for await (const row of recentChannelRows(
        'protected-journal',
        'otlp-export',
        now.getTime() - handoffWindowMs,
        now,
      )) {
        const message = readHandoff(row, service)
        if (!message) continue
        const { route = 'shared', signal, outcome, receiver } = message
        if (
          !['shared', 'private'].includes(route) ||
          (route === 'private' && message.kind !== 'probe')
        )
          continue
        const key = route === 'private' ? `private-${signal}` : signal
        const previous = results[key]
        const failedAt = [
          previous?.failedAt,
          outcome === 'failed' ? row.time : undefined,
        ]
          .filter(Boolean)
          .sort()
          .at(-1)
        // A meter may export a sample queued during an outage after reconnection.
        // Retain the recovery boundary even after later successful handoffs.
        const recoveredAt = [
          previous?.recoveredAt,
          outcome === 'acknowledged' && message.notice === 'recovered'
            ? row.time
            : undefined,
        ]
          .filter(Boolean)
          .sort()
          .at(-1)
        results[key] =
          previous?.at > row.time
            ? { ...previous, failedAt, recoveredAt }
            : { at: row.time, receiver, outcome, failedAt, recoveredAt }
      }
      return results
    })
  }

  function privateBatchHandoffs(service, now = new Date()) {
    return serialized(async () => {
      const results = {}
      const until = now.toISOString()
      for await (const row of recentChannelRows(
        privateJournal,
        'restricted-otlp-export',
        now.getTime() - handoffWindowMs,
        now,
      )) {
        if (row.time > until) continue
        const message = readHandoff(row, service)
        if (message?.route !== 'private' || message.kind !== 'batch') continue
        const { signal, receiver, outcome } = message
        if (results[signal]?.at > row.time) continue
        results[signal] = { at: row.time, receiver, outcome }
      }
      return results
    })
  }

  async function cursor() {
    try {
      return await readFile(cursorPath, 'utf8')
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
      return null
    }
  }

  function prune(now = new Date()) {
    return serialized(async () => {
      for (const rule of definitions) await removeExpired(rule, now)
      if (initialCutoffs.size) {
        // Keep the confirmed cutoffs on disk until cleanup has succeeded.
        await saveRetention(policies, new Map())
        initialCutoffs.clear()
      }
      await delivery.prune()
    })
  }

  return {
    cspObservations,
    changeRetention,
    cursor,
    delivery,
    deliveryHandoffs,
    privateBatchHandoffs,
    lookupSecurityProbe,
    lookupCapacityProbe,
    ingest,
    list,
    previewRetention,
    prune,
    read,
    settings,
  }
}
