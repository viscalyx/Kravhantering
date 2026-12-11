import { createServer } from 'node:http'
import { PLATFORM_LOG_PAGE_CURSOR_PATTERN } from '../../lib/observability/platform-logging-contract.ts'
import { createPlatformLogAccess } from './access.mjs'
import { probeReference, probeService } from './delivery.mjs'
import { parseSourceRecord, privateJournal } from './rules.mjs'

function fail(status, message) {
  return Object.assign(new Error(message), { status })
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
  const authorize = createPlatformLogAccess(env)
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      const path = url.pathname
      const match =
        /^\/records\/(protected-journal|operations|security-log|service-journal|private-journal)(?:\/([a-f0-9]{64}))?$/u.exec(
          path,
        )
      const proof =
        /^\/delivery\/(security-log|protected-journal|operations)\/([^/]+)$/u.exec(
          path,
        )
      const csp = /^\/metrics\/csp-(edge|security)$/u.exec(path)?.[1]
      const cspReceiver =
        csp && (csp === 'edge' ? 'operations' : 'security-log')
      const privateHandoffs = path === '/delivery/private-handoffs'
      const receiver = privateHandoffs
        ? privateJournal
        : (match?.[1] ?? proof?.[1] ?? cspReceiver)
      const { privateOperator } = authorize(request.headers.authorization, {
        path,
        receiver,
        readable: Boolean(
          match || (request.method === 'GET' && (proof || csp)),
        ),
        securityProbe: proof?.[1] === 'security-log',
      })

      if (request.method === 'GET' && proof) {
        if (!probeReference.test(proof[2]))
          throw fail(400, 'Invalid probe reference')
        const type = url.searchParams.get('type')
        const capacity =
          receiver === 'operations' ||
          (receiver === 'protected-journal' && type === 'capacity-log')
        if (type !== null && (type !== 'capacity-log' || !capacity))
          throw fail(400, 'Invalid probe type')
        const result = capacity
          ? await store.lookupCapacityProbe(receiver, proof[2])
          : await store.lookupSecurityProbe(receiver, proof[2])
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
      if (
        request.method === 'GET' &&
        (privateHandoffs ||
          ['/delivery/probes', '/delivery/handoffs'].includes(path)) &&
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
      if (
        request.method === 'GET' &&
        (path === '/delivery/handoffs' || privateHandoffs)
      ) {
        const service = url.searchParams.get('service')
        if (!probeService.test(service ?? ''))
          throw fail(400, 'Invalid service')
        const handoffs = privateHandoffs
          ? await store.privateBatchHandoffs(service)
          : await store.deliveryHandoffs(service)
        respond(response, 200, handoffs)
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
      if (request.method === 'POST' && path === '/delivery/receiver-check') {
        respond(
          response,
          200,
          await store.delivery.checkReceivers(await readJson(request)),
        )
        return
      }
      if (request.method === 'GET' && match) {
        const id = match[2]
        const before = url.searchParams.get('before')
        if (before && !PLATFORM_LOG_PAGE_CURSOR_PATTERN.test(before))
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
