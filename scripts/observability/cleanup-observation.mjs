export const cleanupTargets = [
  'ai_forensic_evidence',
  'ai_model_verification_attempts',
  'ai_run_coordination_entries',
  'export_actor_quota_entries',
  'hsa_verification_quota_buckets',
  'requirement_import_validation_rate_buckets',
  'requirement_import_validation_sessions',
]
const targetKinds = new Set(cleanupTargets)

const systemdEvent = {
  starting: '7d4958e842da4a758f6c1cdc7b36dcc5',
  started: '39f53479d3a045ac8e11786248231fbf',
  exited: '98e322203f7a4ed290d09fe03c09fe15',
  failed: 'd9b373ed55a64feb8242e02dbe79a49c',
}

const unitName = /^[a-z0-9][a-z0-9-]{0,79}$/
const invocationId = /^[a-f0-9]{32}$/

function bounded(value, min, max) {
  return Number.isSafeInteger(value) && value >= min && value <= max
}

export function parseMonitorConfig(config) {
  const {
    environment,
    host,
    unit = 'kravhantering-host-cleanup',
    intervalSeconds = 300,
    graceSeconds = 100,
    windowSeconds = 900,
  } = config ?? {}
  if (
    !['development', 'test', 'production'].includes(environment) ||
    typeof host !== 'string' ||
    !unitName.test(host) ||
    typeof unit !== 'string' ||
    !unitName.test(unit) ||
    !bounded(intervalSeconds, 10, 3600) ||
    3600 % intervalSeconds !== 0 ||
    !bounded(graceSeconds, 1, intervalSeconds - 1) ||
    !bounded(windowSeconds, intervalSeconds + graceSeconds, 3600)
  ) {
    throw new Error('Invalid cleanup monitoring configuration')
  }
  return {
    environment,
    host,
    service: `${unit}.service`,
    timer: `${unit}.timer`,
    intervalSeconds,
    graceSeconds,
    windowSeconds,
  }
}

function jsonObject(text) {
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value
      : null
  } catch {
    return null
  }
}

function journalTime(raw) {
  return typeof raw === 'string' && /^\d{1,16}$/.test(raw)
    ? Number(raw) / 1000
    : null
}

function unixTimestamp(raw) {
  if (raw && /^@\d{1,12}$/.test(raw)) return Number(raw.slice(1)) * 1000
  const match = /^\w{3} (\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) UTC$/.exec(raw)
  if (!match) return null
  const timestamp = Date.parse(`${match[1]}T${match[2]}Z`)
  return Number.isFinite(timestamp) ? timestamp : null
}

function getRuns(journal, unit, now) {
  const runs = new Map()
  for (const line of journal.split('\n').filter(Boolean)) {
    const entry = jsonObject(line)
    if (!entry) throw new Error('Cleanup journal output was incomplete')
    const at = journalTime(entry.__REALTIME_TIMESTAMP)
    if (at === null || at > now) continue

    const native =
      entry.USER_UNIT === unit &&
      entry._COMM === 'systemd' &&
      entry._SYSTEMD_USER_UNIT === 'init.scope' &&
      entry._TRANSPORT === 'journal'
    const app = entry._SYSTEMD_USER_UNIT === unit
    const id = native
      ? entry.USER_INVOCATION_ID
      : app && entry._SYSTEMD_INVOCATION_ID
    if (typeof id !== 'string' || !invocationId.test(id)) continue
    if (!runs.has(id)) runs.set(id, { targets: new Map() })
    const run = runs.get(id)
    if (native) readServiceEvent(run, entry, at)
    else readCleanupEvent(run, entry.MESSAGE, at)
  }
  return [...runs.values()]
}

function readServiceEvent(run, entry, at) {
  switch (entry.MESSAGE_ID) {
    case systemdEvent.starting:
      run.start = Math.min(run.start ?? at, at)
      break
    case systemdEvent.started:
      if (entry.JOB_TYPE === 'start' && entry.JOB_RESULT === 'done') {
        run.success = Math.min(run.success ?? at, at)
      }
      break
    case systemdEvent.exited:
      if (entry.EXIT_CODE === 'exited' && /^\d{1,3}$/.test(entry.EXIT_STATUS)) {
        run.exitStatus = Number(entry.EXIT_STATUS)
      }
      break
    case systemdEvent.failed:
      run.failure = Math.min(run.failure ?? at, at)
      break
  }
}

function safeValue(value) {
  return bounded(value, 0, Number.MAX_SAFE_INTEGER) ? value : null
}

function readCleanupEvent(run, message, at) {
  if (typeof message !== 'string') return
  const event = jsonObject(message)
  if (
    event?.channel !== 'transient-cleanup' ||
    event.operation !== 'transient_state_cleanup'
  )
    return

  if (
    event.event === 'transient_cleanup.run.completed' &&
    event.kind === 'all' &&
    ['success', 'failure'].includes(event.outcome)
  ) {
    run.terminal = Math.max(run.terminal ?? at, at)
  } else if (
    event.event === 'transient_cleanup.target.completed' &&
    targetKinds.has(event.kind) &&
    ['success', 'failure', 'not_applicable'].includes(event.outcome) &&
    (run.targets.get(event.kind)?.at ?? Infinity) > at
  ) {
    run.targets.set(event.kind, {
      at,
      kind: event.kind,
      count: safeValue(event.remaining_expired_row_count),
      oldestAgeMs: safeValue(event.remaining_oldest_expired_age_ms),
    })
  }
}

function lastTimestamp(timestamps) {
  const last = Math.max(...timestamps.filter(Number.isFinite))
  return Number.isFinite(last) ? last : null
}

export function readCleanupObservation(config, timerStatus, journal, now) {
  const timer = Object.fromEntries(
    timerStatus
      .split('\n')
      .map(line => line.split('=', 2))
      .filter(parts => parts.length === 2),
  )
  const scheduled =
    timer.LoadState === 'loaded' && timer.Unit === config.service
  const runs = getRuns(journal, config.service, now)
  const starts = runs.map(run => run.start).filter(Number.isFinite)
  const actualStartAt = lastTimestamp(starts)
  const period = config.intervalSeconds * 1000
  const grace = config.graceSeconds * 1000
  const nominal = Math.floor(now / period) * period
  const expectedAt = starts.some(start => start >= nominal)
    ? nominal
    : Math.floor((now - grace) / period) * period
  const observedStart = starts.some(
    start => start >= expectedAt && start <= expectedAt + grace,
  )
  const completed = runs
    .map(run => ({
      ...run,
      outcome: run.failure === undefined ? 'success' : 'failure',
      completedAt: run.failure ?? run.success,
    }))
    .filter(run => run.completedAt > now - config.windowSeconds * 1000)
    .sort((a, b) => b.completedAt - a.completedAt)
  const latest = completed[0]

  return {
    expectedAt: scheduled ? expectedAt : null,
    actualStartAt,
    timerActive: scheduled ? timer.ActiveState === 'active' : null,
    lastTriggerAt: scheduled ? unixTimestamp(timer.LastTriggerUSec) : null,
    nextTriggerAt: scheduled
      ? unixTimestamp(timer.NextElapseUSecRealtime)
      : null,
    schedule: scheduled ? (observedStart ? 'observed' : 'missed') : 'unknown',
    completedCount: completed.length,
    failedCount: completed.filter(run => run.outcome === 'failure').length,
    completedAt: latest?.completedAt ?? null,
    outcome: latest?.outcome ?? 'unknown',
    exitStatus:
      latest?.outcome === 'success' ? 0 : (latest?.exitStatus ?? null),
    backlog: latest?.terminal
      ? [...latest.targets.values()].filter(
          target => target.at <= latest.terminal,
        )
      : [],
  }
}
