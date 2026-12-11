import { spawn } from 'node:child_process'
import { createHash, timingSafeEqual } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { probeReference, probeService } from './delivery.mjs'
import { parseSourceRecord, privateJournal } from './rules.mjs'
import { createPlatformLogStore } from './store.mjs'

const logReaders = new Map([
  ['operations', 'PLATFORM_LOG_OPERATIONS_TOKEN'],
  ['security-log', 'PLATFORM_LOG_SECURITY_TOKEN'],
  ['service-journal', 'PLATFORM_LOG_SERVICE_JOURNAL_TOKEN'],
])
const securityProbeTokenKey = 'PLATFORM_LOG_SECURITY_PROBE_TOKEN'
const operatorTokenKey = 'PLATFORM_LOG_OPERATOR_TOKEN'
const privateOperatorTokenKey = 'PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN'
const managesRetention = new Set([
  '/settings',
  '/retention/preview',
  '/retention',
])
const cutoffCursor = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z~[a-f0-9]{64}$/u

function fail(status, message) {
  return Object.assign(new Error(message), { status })
}

function digest(secret) {
  return createHash('sha256').update(secret).digest()
}

function readTokens(env) {
  const tokens = new Map()
  for (const key of [
    operatorTokenKey,
    privateOperatorTokenKey,
    securityProbeTokenKey,
    ...logReaders.values(),
  ]) {
    if (!env[key] && key !== operatorTokenKey) continue
    if (!/^[A-Za-z0-9_-]{32,256}$/u.test(env[key] ?? '')) {
      throw new Error(
        'Platform logging access requires a strong, distinct token per receiver',
      )
    }
    const token = digest(env[key])
    if (
      [...tokens.values()].some(existing => timingSafeEqual(existing, token))
    ) {
      throw new Error(
        'Platform logging access requires a strong, distinct token per receiver',
      )
    }
    tokens.set(key, token)
  }
  return tokens
}

async function readJson(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    size += chunk.length
    if (size > 4096) throw fail(413, 'Request too large')
    chunks.push(chunk)
  }
  const body = parseSourceRecord(Buffer.concat(chunks).toString('utf8'))
  if (!body) throw fail(400, 'Invalid request')
  return body
}

function respond(response, status, data) {
  response.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(data))
}

export function createPlatformLoggingServer(store, env) {
  const tokens = readTokens(env)
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      const path = url.pathname
      const match =
        /^\/records\/(protected-journal|operations|security-log|service-journal|private-journal)(?:\/([a-f0-9]{64}))?$/u.exec(
          path,
        )
      const proof =
        /^\/delivery\/(security-log|protected-journal)\/([^/]+)$/u.exec(path)
      const csp = /^\/metrics\/csp-(edge|security)$/u.exec(path)?.[1]
      const cspReceiver =
        csp && (csp === 'edge' ? 'operations' : 'security-log')
      const receiver = match?.[1] ?? proof?.[1] ?? cspReceiver
      const given = request.headers.authorization?.match(
        /^Bearer ([A-Za-z0-9_-]{32,256})$/u,
      )?.[1]
      if (!given) throw fail(401, 'Authentication required')
      const provided = digest(given)
      const operator = timingSafeEqual(tokens.get(operatorTokenKey), provided)
      const privateToken = tokens.get(privateOperatorTokenKey)
      const privateOperator =
        privateToken && timingSafeEqual(privateToken, provided)
      const reader = receiver && tokens.get(logReaders.get(receiver))
      const probeToken = tokens.get(securityProbeTokenKey)
      const mayCheckProbe =
        proof?.[1] === 'security-log' &&
        probeToken &&
        timingSafeEqual(probeToken, provided)
      const privateManagement = privateOperator && managesRetention.has(path)
      const allowed =
        receiver === privateJournal
          ? privateOperator
          : operator ||
            privateManagement ||
            mayCheckProbe ||
            (reader && timingSafeEqual(reader, provided))
      if (!allowed) throw fail(403, 'Access denied')

      if (request.method === 'GET' && proof) {
        if (!probeReference.test(proof[2]))
          throw fail(400, 'Invalid probe reference')
        const result = await store.lookupSecurityProbe(receiver, proof[2])
        if (!result) throw fail(404, 'Probe unavailable')
        respond(response, 200, result)
        return
      }
      if (request.method === 'GET' && csp) {
        const metrics = await store.cspObservations(csp)
        response.writeHead(200, {
          'Cache-Control': 'no-store',
          'Content-Type': 'text/plain; version=0.0.4; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        })
        response.end(metrics)
        return
      }
      if (!match && !operator && !privateManagement)
        throw fail(403, 'Access denied')
      if (
        request.method === 'GET' &&
        ['/delivery/probes', '/delivery/handoffs'].includes(path) &&
        url.searchParams.get('environment') !== store.settings().environment
      )
        throw fail(400, 'Invalid delivery environment')
      if (request.method === 'GET' && path === '/delivery/probes') {
        respond(
          response,
          200,
          store.delivery.list(url.searchParams.get('service')),
        )
        return
      }
      if (request.method === 'GET' && path === '/delivery/handoffs') {
        const service = url.searchParams.get('service')
        if (!probeService.test(service ?? ''))
          throw fail(400, 'Invalid service')
        respond(response, 200, await store.deliveryHandoffs(service))
        return
      }
      if (request.method === 'POST' && path === '/delivery/probes') {
        await store.delivery.add(await readJson(request))
        respond(response, 200, {})
        return
      }
      if (request.method === 'POST' && path === '/delivery/receipts') {
        await store.delivery.receive(await readJson(request))
        respond(response, 200, {})
        return
      }
      if (request.method === 'GET' && match) {
        const id = match[2]
        const before = url.searchParams.get('before')
        if (before && !cutoffCursor.test(before))
          throw fail(400, 'Invalid cursor')
        const result = id
          ? await store.read(receiver, id)
          : await store.list(receiver, before)
        if (!result) throw fail(404, 'Log record unavailable')
        respond(response, 200, result)
        return
      }
      if (request.method === 'GET' && path === '/settings') {
        respond(response, 200, store.settings(privateOperator))
        return
      }
      if (request.method === 'POST' && path === '/retention/preview') {
        const { id, days } = await readJson(request)
        respond(
          response,
          200,
          store.previewRetention(id, days, new Date(), privateOperator),
        )
        return
      }
      if (request.method === 'PATCH' && path === '/retention') {
        const { id, days, confirmation } = await readJson(request)
        respond(
          response,
          200,
          await store.changeRetention(
            id,
            days,
            confirmation,
            new Date(),
            privateOperator,
          ),
        )
        return
      }
      throw fail(404, 'Unknown operation')
    } catch (error) {
      const status = error.status ?? 500
      respond(response, status, {
        error: status === 500 ? 'Logging unavailable' : error.message,
      })
    }
  })
}

function journalMappings(config) {
  const sources = Object.entries(config.journalSources ?? {})
  if (!sources.length)
    throw new Error('Configure at least one platform log source')
  const trustedFields = new Set(['_SYSTEMD_USER_UNIT', '_SYSTEMD_UNIT'])
  if (config.environment === 'development')
    trustedFields.add('SYSLOG_IDENTIFIER')
  return sources.map(([match, source]) => {
    const [field, value] = match.split('=')
    if (
      !trustedFields.has(field) ||
      !/^[A-Za-z0-9_.@-]{1,128}$/u.test(value ?? '') ||
      match !== `${field}=${value}` ||
      !Object.hasOwn(config.sources, source)
    ) {
      throw new Error('Invalid platform journal source selector')
    }
    return { field, match, source, value }
  })
}

async function followJournal(store, config) {
  const mappings = journalMappings(config)
  const cursor = await store.cursor()
  const args = [
    '--output=json',
    '--all',
    '--follow',
    '--no-pager',
    '--output-fields=MESSAGE,CONTAINER_NAME,_SYSTEMD_USER_UNIT,_SYSTEMD_UNIT,SYSLOG_IDENTIFIER',
    ...(cursor ? [`--after-cursor=${cursor}`] : ['--since=30 days ago']),
    '--no-tail',
    ...mappings.flatMap(({ match }, index) => (index ? ['+', match] : [match])),
  ]
  const journal = spawn('journalctl', args, {
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  let spawnFailure
  journal.on('error', error => {
    spawnFailure = error
  })
  const stop = () => journal.kill()
  process.once('SIGTERM', stop)
  process.once('SIGINT', stop)
  try {
    const reader = createInterface({
      input: journal.stdout,
      crlfDelay: Infinity,
    })
    for await (const line of reader) {
      const row = parseSourceRecord(line)
      if (!row) continue
      const source = mappings.find(
        ({ field, value }) => row[field] === value,
      )?.source
      if (!source || typeof row.__CURSOR !== 'string') continue
      const message =
        typeof row.MESSAGE === 'string'
          ? row.MESSAGE
          : JSON.stringify(row.MESSAGE ?? null)
      const receivedAt = new Date(Number(row.__REALTIME_TIMESTAMP) / 1000)
      if (!Number.isFinite(receivedAt.getTime())) continue
      await store.ingest(source, message, receivedAt, row.__CURSOR)
    }
    if (spawnFailure) throw spawnFailure
    throw new Error('Platform journal collection stopped')
  } finally {
    process.off('SIGTERM', stop)
    process.off('SIGINT', stop)
    journal.kill()
  }
}

async function main(configPath) {
  const config = JSON.parse(await readFile(configPath, 'utf8'))
  if (
    !/^[A-Za-z0-9_-]{1,40}$/u.test(config.environment) ||
    typeof config.directory !== 'string' ||
    !config.directory.startsWith('/') ||
    !config.sources ||
    !Object.keys(config.sources).length
  ) {
    throw new Error('Invalid logging platform configuration')
  }
  const bind = config.bind ?? '127.0.0.1'
  if (bind !== '127.0.0.1' && bind !== '::1')
    throw new Error('Bind the log service to loopback')
  const port = config.port ?? 21489
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65535)
    throw new Error('Invalid logging port')
  const store = await createPlatformLogStore(config.directory, config)
  await store.prune()
  const server = createPlatformLoggingServer(store, process.env)
  const pruneTimer = setInterval(() => {
    store.prune().catch(() => console.error('Platform log retention failed'))
  }, 60_000).unref()
  server.listen(port, bind)
  try {
    await followJournal(store, config)
  } finally {
    server.close()
    clearInterval(pruneTimer)
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main(process.argv[2]).catch(() => {
    console.error(
      'Platform logging service stopped. Check configuration, storage and journal access.',
    )
    process.exitCode = 1
  })
}
