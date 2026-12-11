const ALIAS_PATTERN = /^[a-z][a-z0-9_-]{0,31}$/
const ENVIRONMENTS = new Set(['development', 'staging', 'production'])
const LOOPBACK = new Set(['127.0.0.1', '[::1]', 'localhost'])
const REQUEST_TIMEOUT_MS = 5_000
const MAX_RESPONSE_BYTES = 1_024

function alias(value, field) {
  if (typeof value !== 'string' || !ALIAS_PATTERN.test(value)) {
    throw new Error(`Invalid readiness monitor ${field}`)
  }
  return value
}

function endpoint(value, field) {
  const url = typeof value === 'string' ? URL.parse(value) : null
  if (
    !url ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && LOOPBACK.has(url.hostname))) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (field === 'readinessUrl' && url.pathname !== '/api/ready')
  ) {
    throw new Error(`Invalid readiness monitor ${field}`)
  }
  return url.href
}

export function parseMonitorConfig(config) {
  if (!ENVIRONMENTS.has(config?.environment)) {
    throw new Error('Invalid readiness monitor environment')
  }
  const pool = alias(config.pool, 'pool')
  if (
    !Array.isArray(config.targets) ||
    config.targets.length === 0 ||
    config.targets.length > 128
  ) {
    throw new Error('Configure between 1 and 128 readiness monitor targets')
  }
  const targets = config.targets.map(target => {
    if (
      target?.probeEnabled !== undefined &&
      typeof target.probeEnabled !== 'boolean'
    ) {
      throw new Error('Invalid readiness monitor probeEnabled')
    }
    return {
      name: alias(target?.name, 'target name'),
      readinessUrl: endpoint(target?.readinessUrl, 'readinessUrl'),
      trafficUrl: endpoint(target?.trafficUrl, 'trafficUrl'),
      probeEnabled: target?.probeEnabled ?? true,
    }
  })
  if (
    new Set(targets.map(target => target.name)).size !== targets.length ||
    new Set(targets.map(target => target.readinessUrl)).size !== targets.length
  ) {
    throw new Error(
      'Readiness monitor target names and readiness URLs must be unique',
    )
  }
  return { environment: config.environment, pool, targets }
}

async function readStatus(response) {
  if (!response.body) return undefined
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let bytes = 0
  let body = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_RESPONSE_BYTES) return undefined
      body += decoder.decode(value, { stream: true })
    }
    return JSON.parse(body + decoder.decode())?.status
  } catch {
    return undefined
  } finally {
    await reader.cancel().catch(() => undefined)
  }
}

function request(url, options) {
  return options.fetch(url, {
    headers: { Accept: 'application/json' },
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
}

async function checkReadiness(url, options) {
  let response
  try {
    response = await request(url, options)
  } catch {
    return 'transport_error'
  }
  if (response.status === 503 && response.headers.get('Retry-After') === '1') {
    await response.body?.cancel().catch(() => undefined)
    return 'edge_limited'
  }
  const status = await readStatus(response)
  if (response.status === 200 && status === 'ready') return 'ready'
  if (response.status === 503 && status === 'not_ready')
    return 'dependency_failure'
  return 'unexpected_response'
}

async function checkTraffic(url, options) {
  try {
    const response = await request(url, options)
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => undefined)
      return 'unknown'
    }
    const status = await readStatus(response)
    if (status === 'in_traffic' || status === 'out_of_traffic') return status
  } catch {
    // The load balancer can be unavailable independently of the instance.
  }
  return 'unknown'
}

export async function observeReadiness(
  target,
  { fetch = globalThis.fetch, onAttempt = () => {} } = {},
) {
  const options = { fetch }
  const traffic = checkTraffic(target.trafficUrl, options)
  if (!target.probeEnabled) {
    return { outcome: 'disabled', observedAt: null, traffic: await traffic }
  }
  const outcome = await checkReadiness(target.readinessUrl, options)
  const observedAt = Date.now()
  onAttempt(target, outcome, observedAt)
  return { outcome, observedAt, traffic: await traffic }
}
