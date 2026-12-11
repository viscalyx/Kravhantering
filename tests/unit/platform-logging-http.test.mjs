// @vitest-environment node

import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPlatformLoggingServer } from '../../scripts/platform-logging/service.mjs'
import { createPlatformLogStore } from '../../scripts/platform-logging/store.mjs'

const now = '2026-12-10T18:00:00.000Z'
const target = {
  reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
  service: 'app',
  environment: 'development',
  sentAt: now,
}
const deliveryQuery = '?environment=development&service=app'
const operator = 'o'.repeat(40)
const operations = 'p'.repeat(40)
const privateJournal = 'j'.repeat(40)
const securityProbe = 's'.repeat(40)
const config = {
  environment: 'development',
  sources: {
    app: [
      'otlp-export',
      'security-audit',
      'capacity-observability',
      'restricted-otlp-export',
    ],
    edge: ['csp-edge'],
  },
}

let directory
let store
let server
let base

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(now))
  directory = await mkdtemp(join(tmpdir(), 'platform-logging-http-'))
  store = await createPlatformLogStore(directory, config)
  server = createPlatformLoggingServer(store, {
    PLATFORM_LOG_OPERATOR_TOKEN: operator,
    PLATFORM_LOG_OPERATIONS_TOKEN: operations,
    PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN: privateJournal,
    PLATFORM_LOG_SECURITY_PROBE_TOKEN: securityProbe,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = `http://127.0.0.1:${server.address().port}`
})

afterEach(async () => {
  if (server?.listening) {
    server.close()
    server.closeAllConnections()
    await once(server, 'close')
  }
  if (directory) await rm(directory, { recursive: true, force: true })
  vi.useRealTimers()
})

function request(path, { token = operator, ...options } = {}) {
  return fetch(base + path, {
    ...options,
    headers: { Authorization: `Bearer ${token}` },
  })
}

async function expectError(response, status, error) {
  expect(response.status).toBe(status)
  expect(await response.json()).toEqual({ error })
}

describe('platform logging HTTP interface', () => {
  it('returns older protected journal records using the cursor from the first page', async () => {
    for (let secondsAgo = 0; secondsAgo < 51; secondsAgo++) {
      await store.ingest(
        'app',
        'Synthetic journal entry',
        new Date(Date.parse(now) - secondsAgo * 1000),
        `entry-${secondsAgo}`,
      )
    }

    const path = '/records/protected-journal'
    const firstResponse = await request(path)
    expect(firstResponse.status).toBe(200)
    const first = await firstResponse.json()
    expect(first.rows).toHaveLength(50)
    expect(first.rows[0]).toMatchObject({ time: now })
    expect(first.rows.at(-1)).toMatchObject({
      time: '2026-12-10T17:59:11.000Z',
    })
    expect(first.next).toEqual(expect.any(String))
    expect(await (await request(`${path}?before=`)).json()).toEqual(first)

    const nextResponse = await request(
      `${path}?before=${encodeURIComponent(first.next)}`,
    )
    expect(nextResponse.status).toBe(200)
    expect(await nextResponse.json()).toEqual({
      rows: [expect.objectContaining({ time: '2026-12-10T17:59:10.000Z' })],
      next: null,
    })
  })

  it('rejects a malformed protected journal cursor', async () => {
    const before = encodeURIComponent(`${now}~${'A'.repeat(64)}`)
    await expectError(
      await request(`/records/protected-journal?before=${before}`),
      400,
      'Invalid cursor',
    )
  })

  it('records receiver outages only for the platform operator and a configured probe target', async () => {
    const body = {
      reference: target.reference,
      route: 'shared',
      readerIdentity: 'a'.repeat(64),
      unavailable: ['metrics'],
    }
    const check = (data = body, token = operator) =>
      request('/delivery/receiver-check', {
        method: 'POST',
        body: JSON.stringify(data),
        token,
      })
    for (const token of [operations, privateJournal, securityProbe]) {
      expect((await check(body, token)).status).toBe(403)
    }
    expect(
      (await check({ ...body, unavailable: ['security-log'] })).status,
    ).toBe(400)
    expect((await check()).status).toBe(404)
    await store.delivery.add({ probe: target, kind: 'manual' })
    expect((await check()).status).toBe(404)
  })

  it('registers delivery probes and returns the recorded receipts in the requested environment', async () => {
    const body = JSON.stringify({ probe: target, kind: 'automatic' })
    expect(
      await (
        await request('/delivery/probes', {
          method: 'POST',
          body: body.padEnd(4096, ' '),
        })
      ).json(),
    ).toEqual({})
    await expectError(
      await request('/delivery/probes', {
        method: 'POST',
        body,
      }),
      409,
      'Invalid delivery evidence request',
    )
    expect(
      await (
        await request('/delivery/receipts', {
          method: 'POST',
          body: JSON.stringify({
            reference: target.reference,
            receipts: { 'security-log': now },
          }),
        })
      ).json(),
    ).toEqual({})
    expect(
      await (await request(`/delivery/probes${deliveryQuery}`)).json(),
    ).toEqual([
      { probe: target, kind: 'automatic', receipts: { 'security-log': now } },
    ])
    await expectError(
      await request('/delivery/probes?environment=other&service=app'),
      400,
      'Invalid delivery environment',
    )
    await expectError(
      await request('/delivery/probes?environment=development'),
      400,
      'Invalid delivery evidence request',
    )
  })

  it('validates delivery references and service names and returns handoff evidence', async () => {
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'otlp-export',
        event: 'otlp.export.completed',
        environment: 'development',
        service: 'app',
        signal: 'metrics',
        outcome: 'acknowledged',
        receiver: 'otlp-collector',
      }),
      new Date(now),
      'handoff',
    )
    expect(
      await (await request(`/delivery/handoffs${deliveryQuery}`)).json(),
    ).toEqual({
      metrics: { at: now, outcome: 'acknowledged', receiver: 'otlp-collector' },
    })
    await expectError(
      await request('/delivery/handoffs?service=app'),
      400,
      'Invalid delivery environment',
    )
    await expectError(
      await request('/delivery/handoffs?environment=development'),
      400,
      'Invalid service',
    )
    await expectError(
      await request('/delivery/security-log/wrong-format'),
      400,
      'Invalid probe reference',
    )
    await expectError(
      await request(`/delivery/protected-journal/${target.reference}`),
      404,
      'Probe unavailable',
    )
  })

  it('shows actual private handoffs to the qualified journal reader and keeps probe status separate', async () => {
    const handoff = {
      channel: 'restricted-otlp-export',
      event: 'otlp.export.completed',
      service: 'app',
      environment: 'development',
      receiver: 'private-otlp-collector',
      route: 'private',
      signal: 'logs',
      kind: 'batch',
      outcome: 'acknowledged',
    }
    const records = [
      { ts: '2026-12-10T17:59:58.000Z', outcome: 'failed' },
      { ts: '2026-12-10T17:59:57.000Z' },
      { ts: now, signal: 'metrics' },
      { ts: now, signal: 'traces', service: 'other-app' },
      { ts: now, signal: 'traces', environment: 'other' },
      { ts: now, signal: 'traces', route: 'shared' },
      { ts: now, signal: 'traces', kind: 'probe' },
      { ts: '2026-12-10T18:00:01.000Z', signal: 'traces' },
      { ts: '2026-12-10T17:54:59.000Z', signal: 'traces' },
      { ts: now, channel: 'otlp-export', kind: 'probe' },
    ]
    for (const [index, record] of records.entries()) {
      await store.ingest(
        'app',
        JSON.stringify({ ...handoff, ...record }),
        new Date(now),
        `private-handoff-${index}`,
      )
    }

    const path = '/delivery/private-handoffs'
    await expectError(
      await fetch(`${base}${path}${deliveryQuery}`),
      401,
      'Authentication required',
    )
    for (const token of [operator, operations, securityProbe]) {
      await expectError(
        await request(`${path}${deliveryQuery}`, { token }),
        403,
        'Access denied',
      )
    }
    const response = await request(`${path}${deliveryQuery}`, {
      token: privateJournal,
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({
      logs: {
        at: '2026-12-10T17:59:58.000Z',
        receiver: 'private-otlp-collector',
        outcome: 'failed',
      },
      metrics: {
        at: now,
        receiver: 'private-otlp-collector',
        outcome: 'acknowledged',
      },
    })
    expect(
      await (await request(`/delivery/handoffs${deliveryQuery}`)).json(),
    ).toEqual({
      'private-logs': {
        at: now,
        receiver: 'private-otlp-collector',
        outcome: 'acknowledged',
      },
    })
    await expectError(
      await request(`${path}?environment=other&service=app`, {
        token: privateJournal,
      }),
      400,
      'Invalid delivery environment',
    )
  })

  it('finds a capacity probe in both authorized views by its approved event ID', async () => {
    const { reference } = target
    const channel = 'capacity-observability'
    await store.ingest(
      'app',
      JSON.stringify({
        channel,
        event: 'capacity.operation.completed',
        event_id: reference,
        ts: now,
      }),
      new Date(now),
      'normal-operation',
    )
    await expectError(
      await request(`/delivery/operations/${reference}`),
      404,
      'Probe unavailable',
    )
    const payload = {
      event: 'capacity.delivery.probe',
      event_id: reference,
      level: 'info',
      outcome: 'success',
      source: 'server',
    }
    await store.ingest(
      'app',
      JSON.stringify({
        ...payload,
        channel,
        ts: now,
        secret: 'private-marker',
      }),
      new Date(now),
      'capacity-probe',
    )
    const protectedPath = `/delivery/protected-journal/${reference}?type=capacity-log`
    await expectError(
      await request(protectedPath, { token: operations }),
      403,
      'Access denied',
    )
    const journal = await request(protectedPath)
    const destination = await request(`/delivery/operations/${reference}`, {
      token: operations,
    })
    expect(journal.status).toBe(200)
    expect(destination.status).toBe(200)
    const proof = await journal.json()
    expect(proof).toEqual({
      at: now,
      id: expect.stringMatching(/^[a-f0-9]{64}$/u),
    })
    expect(await destination.json()).toEqual(proof)
    const record = await request(`/records/operations/${proof.id}`, {
      token: operations,
    })
    expect(await record.json()).toEqual({
      id: proof.id,
      source: 'app',
      channel,
      time: now,
      timeSource: 'event',
      payload,
    })
    await expectError(
      await request(`/delivery/security-log/${reference}`),
      404,
      'Probe unavailable',
    )
  })

  it('previews and confirms retention changes, with bounded object bodies and stable error responses', async () => {
    for (const body of ['malformed', '[]']) {
      await expectError(
        await request('/retention/preview', { method: 'POST', body }),
        400,
        'Invalid request',
      )
    }
    await expectError(
      await request('/retention/preview', {
        method: 'POST',
        body: '{}'.padEnd(4097, ' '),
      }),
      413,
      'Request too large',
    )

    const settings = { id: 'app~security-audit', days: 7 }
    await expectError(
      await request('/retention', {
        method: 'PATCH',
        body: JSON.stringify(settings),
      }),
      409,
      'Refresh the retention preview',
    )
    const previewResponse = await request('/retention/preview', {
      method: 'POST',
      body: JSON.stringify(settings),
    })
    expect(previewResponse.status).toBe(200)
    const preview = await previewResponse.json()
    expect(preview).toEqual({
      cutoff: '2026-12-03T18:00:00.000Z',
      confirmation: expect.any(String),
    })
    const change = await request('/retention', {
      method: 'PATCH',
      body: JSON.stringify({ ...settings, confirmation: preview.confirmation }),
    })
    expect(change.status).toBe(200)
    expect(
      (await change.json()).rules.find(rule => rule.id === settings.id),
    ).toMatchObject({ retentionDays: 7 })
    await expectError(
      await request('/retention', { method: 'POST', body: '{}' }),
      404,
      'Unknown operation',
    )
  })

  it('serves fixed Operations metrics and redacts storage errors from HTTP responses', async () => {
    await store.ingest(
      'edge',
      JSON.stringify({
        channel: 'csp-edge',
        status: '204',
        forwarded: true,
      }),
      new Date(now),
      'edge',
    )
    const metrics = await request('/metrics/csp-edge', { token: operations })
    expect(metrics.status).toBe(200)
    expect(metrics.headers.get('cache-control')).toBe('no-store')
    expect(metrics.headers.get('content-type')).toBe(
      'text/plain; version=0.0.4; charset=utf-8',
    )
    expect(await metrics.text()).toContain(
      'kravhantering_csp_edge_requests_15m{environment="development",outcome="no_content"} 1',
    )
    await rm(join(directory, 'edge~csp-edge'), { recursive: true })
    await expectError(
      await request('/metrics/csp-edge', { token: operations }),
      500,
      'Logging unavailable',
    )
  })
})
