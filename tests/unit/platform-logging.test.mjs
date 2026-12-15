import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createPlatformLoggingServer } from '../../scripts/platform-logging/service.mjs'
import { createPlatformLogStore } from '../../scripts/platform-logging/store.mjs'

const config = {
  environment: 'development',
  sources: {
    app: [
      'security-audit',
      'capacity-observability',
      'ai-run-observability',
      'transient-cleanup',
      'otlp-export',
    ],
    edge: ['csp-edge'],
  },
}
const directories = []
const now = new Date('2026-12-10T18:00:00Z')

async function openStore(settings = config) {
  const directory = await mkdtemp(join(tmpdir(), 'platform-logging-test-'))
  directories.push(directory)
  return createPlatformLogStore(directory, settings)
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map(path => rm(path, { recursive: true, force: true })),
  )
})

describe('platform log collection', () => {
  it('retains an unlisted restricted report only in the private chronology', async () => {
    const store = await openStore()
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'restricted-report-observability',
        operation: 'privacy.data_subject_pdf_export',
        output_format: 'pdf',
      }),
      now,
      'restricted-report',
    )

    expect((await store.list('protected-journal', null, now)).rows).toEqual([])
    const { rows } = await store.list('private-journal', null, now)
    expect(rows).toEqual([
      {
        id: expect.any(String),
        channel: 'restricted-report-observability',
        source: 'app',
        time: now.toISOString(),
        timeSource: 'received',
      },
    ])
    expect(await store.read('private-journal', rows[0].id, now)).toMatchObject({
      payload: {
        operation: 'privacy.data_subject_pdf_export',
        output_format: 'pdf',
      },
    })
    expect(await store.cursor()).toBe('restricted-report')
  })

  it('prunes restricted records on their own retention policy after a restart', async () => {
    const store = await openStore()
    const oldTime = new Date('2026-12-05T18:00:00Z')
    const message = JSON.stringify({
      channel: 'restricted-governance-diagnostics',
    })
    await store.ingest('app', message, oldTime, 'expired-private')
    await store.ingest('app', message, now, 'current-private')
    await store.ingest('app', 'public fixture', oldTime, 'public')

    const id = 'app~restricted-governance-diagnostics'
    const { confirmation, cutoff } = store.previewRetention(id, 4, now, true)
    expect(cutoff).toBe('2026-12-06T18:00:00.000Z')
    await store.changeRetention(id, 4, confirmation, now, true)
    const reopened = await createPlatformLogStore(directories.at(-1), config)
    expect(
      reopened.settings(true).rules.find(rule => rule.id === id)?.retentionDays,
    ).toBe(4)
    await reopened.prune(now)
    await reopened.changeRetention(id, 30, undefined, now, true)
    const { rows } = await reopened.list('private-journal', null, now)
    expect(rows.map(row => [row.channel, row.time])).toEqual([
      ['restricted-governance-diagnostics', now.toISOString()],
      [null, oldTime.toISOString()],
    ])
  })

  it('keeps unclassified records from a private source private after a source configuration change', async () => {
    const store = await openStore({ ...config, privateSources: ['edge'] })
    await store.ingest(
      'edge',
      'private unreadable record',
      now,
      'private-source',
    )
    await store.ingest(
      'app',
      'ordinary unreadable record',
      now,
      'ordinary-source',
    )
    expect(store.settings().rules.some(rule => rule.source === 'edge')).toBe(
      false,
    )
    expect(
      (await store.list('protected-journal', null, now)).rows.map(
        row => row.source,
      ),
    ).toEqual(['app'])
    const restarted = await createPlatformLogStore(directories.at(-1), config)
    expect(
      (await restarted.list('protected-journal', null, now)).rows.map(
        row => row.source,
      ),
    ).toEqual(['app'])
    const { rows } = await restarted.list('private-journal', null, now)
    const privateRow = rows.find(row => row.source === 'edge')
    expect(privateRow).toMatchObject({ channel: null, timeSource: 'received' })
    expect(
      await restarted.read('private-journal', privateRow.id, now),
    ).toMatchObject({
      payload: 'private unreadable record',
    })
    expect(await restarted.read('operations', privateRow.id, now)).toBeNull()
  })

  it('rejects private selectors that do not refer to a configured source', async () => {
    await expect(
      openStore({ ...config, privateSources: ['absent'] }),
    ).rejects.toThrow('Invalid private platform log source configuration')
  })

  it('includes access diagnostics only for a dedicated Security log reader', async () => {
    const store = await openStore()
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'security-audit',
        event: 'auth.access.observed',
        detail: {
          operation: 'mcp_token',
          reason: 'signing_keys_unavailable',
          stage: 'signing_keys',
          extra: 'private-marker',
        },
      }),
      now,
      'access',
    )
    const [{ id }] = (await store.list('security-log', null, now)).rows
    expect((await store.read('security-log', id, now)).payload.detail).toEqual({
      operation: 'mcp_token',
      reason: 'signing_keys_unavailable',
      stage: 'signing_keys',
    })
    expect(await store.read('operations', id, now)).toBeNull()
  })

  it('keeps every approved CSP report separately in the Security log with fixed categories', async () => {
    const store = await openStore()
    const report = {
      channel: 'security-audit',
      event: 'security.csp.violation_reported',
      actor: { source: 'anonymous' },
      request: { method: 'POST', path: '/api/security/csp-reports' },
      outcome: 'success',
      ts: now.toISOString(),
      detail: {
        directive: 'img-src',
        blockedResource: 'data',
        surface: 'application',
        environment: 'development',
        version: '1.2.3-dev',
        documentURL: 'https://private.example',
      },
    }
    for (const cursor of ['first-event', 'second-event']) {
      await store.ingest('app', JSON.stringify(report), now, cursor)
    }
    const { rows } = await store.list('security-log', null, now)
    expect(rows).toHaveLength(2)
    for (const { id } of rows) {
      expect(await store.read('security-log', id, now)).toMatchObject({
        time: now.toISOString(),
        payload: {
          event: report.event,
          detail: {
            directive: 'img-src',
            blockedResource: 'data',
            surface: 'application',
            environment: 'development',
            version: '1.2.3-dev',
          },
        },
      })
      expect(
        (await store.read('security-log', id, now)).payload.detail,
      ).not.toHaveProperty('documentURL')
      expect(await store.read('operations', id, now)).toBeNull()
    }
  })

  it('keeps every source record in chronological order and exposes only approved fields to each receiver', async () => {
    const store = await openStore()
    const put = (message, id) => store.ingest('app', message, now, id)
    await put('unreadable fixture', 'unreadable')
    await put(
      JSON.stringify({
        event: 'other',
        channel: 'other-channel',
        timestamp: 'bad',
      }),
      'other',
    )
    await put(
      JSON.stringify({
        ts: '2026-12-10T16:00:00Z',
        event: 'auth.login.succeeded',
        channel: 'security-audit',
        outcome: 'success',
        detail: { token: 'private-marker' },
      }),
      'security',
    )
    await put(
      JSON.stringify({
        ts: '2026-12-10T17:00:00Z',
        channel: 'capacity-observability',
        event: 'capacity.operation.completed',
        operation: 'specification_export',
        outcome: 'success',
        request_id: 'private-marker',
      }),
      'capacity',
    )

    const journal = await store.list('protected-journal', null, now)
    expect(journal.rows.map(row => [row.channel, row.timeSource])).toEqual([
      ['other-channel', 'received'],
      [null, 'received'],
      ['capacity-observability', 'event'],
      ['security-audit', 'event'],
    ])
    expect(
      await store.read('protected-journal', journal.rows[1].id, now),
    ).toMatchObject({ payload: 'unreadable fixture' })
    const ops = await store.list('operations', null, now)
    expect(ops.rows).toHaveLength(1)
    expect(await store.read('operations', ops.rows[0].id, now)).toMatchObject({
      payload: {
        event: 'capacity.operation.completed',
        operation: 'specification_export',
      },
    })
    expect(
      JSON.stringify(await store.read('operations', ops.rows[0].id, now)),
    ).not.toContain('private-marker')
    expect(await store.read('operations', journal.rows[3].id, now)).toBeNull()
    const security = await store.read('security-log', journal.rows[3].id, now)
    expect(security.payload).toMatchObject({ outcome: 'success' })
    expect(JSON.stringify(security)).not.toContain('private-marker')
  })

  it('counts closed edge requests once and keeps report categories out of the Operations scrape', async () => {
    const store = await openStore()
    const edge = (status, forwarded, id, time = now) =>
      store.ingest(
        'edge',
        JSON.stringify({ channel: 'csp-edge', status, forwarded }),
        time,
        id,
      )
    await edge('204', true, 'acknowledged')
    await edge('204', true, 'acknowledged')
    await edge('413', false, 'edge-denied')
    await edge('413', true, 'upstream-denied')
    await edge('503', true, 'collector-failed')
    await edge('499', true, 'closed')
    await edge('200', true, 'other')
    await edge('not-a-status', true, 'unknown')
    await edge('204', true, 'stale', new Date(now.getTime() - 901_000))
    const reports = [
      {
        directive: 'script-src',
        blockedResource: 'inline',
        surface: 'application',
        environment: 'development',
        version: '1.2.3',
      },
      {
        directive: 'private-identity',
        blockedResource: 'private-url',
        surface: 'private-path',
        environment: 'development',
        version: 'private-version',
      },
    ]
    for (const [index, detail] of reports.entries())
      await store.ingest(
        'app',
        JSON.stringify({
          channel: 'security-audit',
          event: 'security.csp.violation_reported',
          detail,
        }),
        now,
        `report-${index}`,
      )
    const requests = await store.cspObservations('edge', now)
    for (const outcome of [
      'no_content',
      'edge_rejected',
      'upstream_rejected',
      'technical_error',
      'cancelled',
      'other',
      'unknown',
    ])
      expect(requests).toContain(
        `kravhantering_csp_edge_requests_15m{environment="development",outcome="${outcome}"} 1\n`,
      )
    expect(requests).not.toContain('violation_reported')
    const restricted = await store.cspObservations('security', now)
    expect(restricted).toContain(
      'directive="script-src",blocked_resource="inline",surface="application",version="1.2.3"} 1',
    )
    expect(restricted).toContain(
      'directive="unknown",blocked_resource="unknown",surface="unknown",version="unknown"} 1',
    )
    expect(restricted).not.toContain('private-')
    expect(
      await store.cspObservations(
        'security',
        new Date(now.getTime() + 901_000),
      ),
    ).toBe('')
  })

  it('requires server confirmation of the cutoff to shorten storage and leaves other streams intact', async () => {
    const store = await openStore()
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'security-audit',
        event: 'auth.login.succeeded',
        ts: '2026-12-01T18:00:00Z',
      }),
      new Date('2026-12-02T18:00:00Z'),
      'shortened',
    )
    await store.ingest(
      'app',
      'other fixture',
      new Date('2026-12-02T18:00:00Z'),
      'other',
    )
    const rule = (await store.settings()).rules.find(
      rule => rule.channel === 'security-audit',
    )
    expect(rule.retentionDays).toBe(30)
    await expect(
      store.changeRetention(rule.id, 5, undefined, now),
    ).rejects.toMatchObject({ status: 409 })
    const preview = await store.previewRetention(rule.id, 5, now)
    expect(preview.cutoff).toBe('2026-12-05T18:00:00.000Z')
    await expect(
      store.changeRetention(rule.id, 6, preview.confirmation, now),
    ).rejects.toMatchObject({ status: 409 })
    await store.changeRetention(rule.id, 5, preview.confirmation, now)
    expect(await store.list('security-log', null, now)).toEqual({
      rows: [],
      next: null,
    })
    expect(
      (await store.list('protected-journal', null, now)).rows,
    ).toHaveLength(1)
    expect(
      (await store.settings()).rules.find(item => item.id === rule.id)
        .retentionDays,
    ).toBe(5)
    await store.prune(now)
    await store.changeRetention(rule.id, 30, undefined, now)
    expect(await store.list('security-log', null, now)).toEqual({
      rows: [],
      next: null,
    })
  })
  it('preserves the source cursor and paginates across collector restarts', async () => {
    const store = await openStore()
    for (let number = 0; number < 51; number++) {
      const received = new Date(now.getTime() - (51 - number) * 1000)
      await store.ingest('app', `fixture ${number}`, received, String(number))
    }
    await store.ingest(
      'app',
      '{"channel":"unclassified"}',
      now,
      'unknown-cursor',
    )
    const reopened = await createPlatformLogStore(directories.at(-1), config)
    expect(await reopened.cursor()).toBe('unknown-cursor')
    const first = await reopened.list('protected-journal', null, now)
    expect(first.rows).toHaveLength(50)
    expect(first.rows[0].channel).toBe('unclassified')
    expect(first.next).toEqual(expect.any(String))
    const second = await reopened.list('protected-journal', first.next, now)
    expect(second.rows).toHaveLength(2)
    expect(second.rows.every(row => row.time < first.rows.at(-1).time)).toBe(
      true,
    )
    expect(second.next).toBeNull()
  })

  it('requires a strong private credential distinct from the ordinary operator credential', async () => {
    const store = await openStore()
    const operator = 'o'.repeat(32)
    for (const credentials of [
      { PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN: 'r'.repeat(32) },
      {
        PLATFORM_LOG_OPERATOR_TOKEN: operator,
        PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN: 'short',
      },
      {
        PLATFORM_LOG_OPERATOR_TOKEN: operator,
        PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN: operator,
      },
    ]) {
      expect(() => createPlatformLoggingServer(store, credentials)).toThrow(
        'Platform logging access requires a strong, distinct token per receiver',
      )
    }
  })

  it.each([true, false])(
    'isolates all private metadata and retention with private access configured = %s',
    async provisioned => {
      const store = await openStore({
        ...config,
        sources: {
          ...config.sources,
          app: [...config.sources.app, 'restricted-governance-diagnostics'],
        },
      })
      const operator = 'o'.repeat(32)
      const operations = 'p'.repeat(32)
      const privateOperator = 'r'.repeat(32)
      const environment = {
        PLATFORM_LOG_OPERATOR_TOKEN: operator,
        PLATFORM_LOG_OPERATIONS_TOKEN: operations,
      }
      if (provisioned)
        environment.PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN = privateOperator
      const server = createPlatformLoggingServer(store, environment)
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const request = (path, token, method = 'GET', body) =>
        fetch(`http://127.0.0.1:${server.address().port}${path}`, {
          method,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: body ? JSON.stringify(body) : undefined,
        })
      const privatePath = '/records/private-journal'
      const normalPath = '/records/protected-journal'
      const sharedPath = '/records/operations'
      const retention = { id: 'app~restricted-governance-diagnostics', days: 7 }
      try {
        const received = new Date()
        await store.ingest(
          'app',
          '{"channel":"capacity-observability"}',
          received,
          'ordinary',
        )
        const normalBefore = await (await request(normalPath, operator)).json()
        const sharedBefore = await (
          await request(sharedPath, operations)
        ).json()
        const settingsBefore = await (
          await request('/settings', operator)
        ).json()
        const records = [
          {
            channel: 'restricted-governance-diagnostics',
            event: 'sql.operation.failed',
            correlation_id: 'fixture-sql-reference',
            request_id: 'unapproved-marker',
          },
          {
            channel: 'restricted-report-observability',
            operation: 'privacy.archive_export',
          },
          { channel: 'restricted-unlisted', event: 'unknown_schema' },
        ]
        for (const [index, record] of records.entries()) {
          const timestamp = new Date(
            received.getTime() + (index + 1) * 1000,
          ).toISOString()
          await store.ingest(
            'app',
            JSON.stringify({ ...record, timestamp }),
            received,
            record.channel,
          )
        }
        expect(await (await request(normalPath, operator)).json()).toEqual(
          normalBefore,
        )
        expect(await (await request(sharedPath, operations)).json()).toEqual(
          sharedBefore,
        )
        expect(await (await request('/settings', operator)).json()).toEqual(
          settingsBefore,
        )
        expect(
          settingsBefore.rules.some(rule => rule.id === retention.id),
        ).toBe(false)
        for (const [token, status] of [
          [operator, 403],
          [operations, 403],
          [undefined, 401],
        ]) {
          expect((await request(privatePath, token)).status).toBe(status)
        }
        expect(
          (await request('/retention/preview', operator, 'POST', retention))
            .status,
        ).toBe(404)
        expect(
          (await request('/retention', operator, 'PATCH', retention)).status,
        ).toBe(404)

        expect((await request(privatePath, 'invalid')).status).toBe(401)
        expect(
          (await request('/metrics/csp-edge', privateOperator)).status,
        ).toBe(403)
        const privatePage = await request(privatePath, privateOperator)
        if (!provisioned) {
          expect(privatePage.status).toBe(403)
          expect((await request('/settings', privateOperator)).status).toBe(403)
          expect((await store.list('private-journal', null)).rows).toHaveLength(
            4,
          )
          return
        }
        expect(privatePage.status).toBe(200)
        const { rows, next } = await privatePage.json()
        expect(rows.map(row => [row.channel, row.timeSource])).toEqual([
          ['restricted-unlisted', 'event'],
          ['restricted-report-observability', 'event'],
          ['restricted-governance-diagnostics', 'event'],
          ['capacity-observability', 'received'],
        ])
        expect(next).toBeNull()
        const privateRecord = await request(
          `${privatePath}/${rows[2].id}`,
          privateOperator,
        )
        expect(privateRecord.status).toBe(200)
        const detail = await privateRecord.json()
        expect(detail).toMatchObject({
          payload: {
            event: 'sql.operation.failed',
            correlation_id: 'fixture-sql-reference',
          },
          time: new Date(received.getTime() + 1000).toISOString(),
        })
        expect(detail.payload).not.toHaveProperty('request_id')
        for (const row of rows.slice(0, 3)) {
          expect(
            (await request(`${privatePath}/${row.id}`, operator)).status,
          ).toBe(403)
          expect(
            (await request(`${normalPath}/${row.id}`, operator)).status,
          ).toBe(404)
          expect(
            (await request(`${sharedPath}/${row.id}`, operations)).status,
          ).toBe(404)
        }
        const settings = await (
          await request('/settings', privateOperator)
        ).json()
        expect(
          settings.rules.find(rule => rule.id === retention.id),
        ).toMatchObject({
          destinations: ['private-journal'],
          retentionDays: 30,
        })
        expect(
          (await request('/retention', privateOperator, 'PATCH', retention))
            .status,
        ).toBe(409)
        const previewStart = Date.now()
        const preview = await request(
          '/retention/preview',
          privateOperator,
          'POST',
          retention,
        )
        expect(preview.status).toBe(200)
        const { cutoff, confirmation } = await preview.json()
        const retentionMs = 7 * 86_400_000
        expect(Date.parse(cutoff)).toBeGreaterThanOrEqual(
          previewStart - retentionMs,
        )
        expect(Date.parse(cutoff)).toBeLessThanOrEqual(Date.now() - retentionMs)
        const applied = await request('/retention', privateOperator, 'PATCH', {
          ...retention,
          confirmation,
        })
        expect(
          (await applied.json()).rules.find(rule => rule.id === retention.id),
        ).toMatchObject({ retentionDays: 7 })
      } finally {
        server.closeAllConnections()
        server.close()
        await once(server, 'close')
      }
    },
  )

  it('limits each credential to its receiver and protects raw records over HTTP', async () => {
    const store = await openStore()
    const receivedAt = new Date()
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'security-audit',
        event: 'auth.login.succeeded',
        detail: { originalToken: 'private-marker' },
      }),
      receivedAt,
      'security-fixture',
    )
    await store.ingest(
      'app',
      JSON.stringify({
        channel: 'transient-cleanup',
        event: 'transient_cleanup.target.completed',
        deleted_rows: 42,
        remaining_expired_row_count: 2,
        remaining_oldest_expired_age_ms: 126_000,
      }),
      receivedAt,
      'cleanup-fixture',
    )
    const operatorToken = 'A'.repeat(32)
    const opsToken = 'B'.repeat(32)
    const securityToken = 'C'.repeat(32)
    const serviceToken = 'D'.repeat(32)
    const server = createPlatformLoggingServer(store, {
      PLATFORM_LOG_OPERATOR_TOKEN: operatorToken,
      PLATFORM_LOG_OPERATIONS_TOKEN: opsToken,
      PLATFORM_LOG_SECURITY_TOKEN: securityToken,
      PLATFORM_LOG_SERVICE_JOURNAL_TOKEN: serviceToken,
    })
    try {
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const base = `http://127.0.0.1:${server.address().port}`
      const get = (path, token) =>
        fetch(base + path, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
      expect((await get('/settings')).status).toBe(401)
      expect((await get('/metrics/csp-edge')).status).toBe(401)
      expect((await get('/metrics/csp-security', opsToken)).status).toBe(403)
      expect((await get('/metrics/csp-edge', securityToken)).status).toBe(403)
      const securityMetrics = await get('/metrics/csp-security', securityToken)
      expect(securityMetrics.status).toBe(200)
      expect(securityMetrics.headers.get('content-type')).toContain(
        'text/plain',
      )
      expect(await securityMetrics.text()).toBe('')
      expect((await get('/settings', opsToken)).status).toBe(403)
      const settings = await get('/settings', operatorToken)
      expect(settings.status).toBe(200)
      const cleanupRule = (await settings.json()).rules.find(
        rule => rule.channel === 'transient-cleanup',
      )
      expect(cleanupRule).toMatchObject({
        destinations: ['protected-journal', 'service-journal', 'operations'],
        readerRoles: [
          'Platform log operator',
          'Service journal reader',
          'Operations log reader',
        ],
      })
      expect((await get('/records/service-journal', opsToken)).status).toBe(403)
      const protectedCleanup = await get(
        '/records/service-journal',
        serviceToken,
      )
      expect(protectedCleanup.status).toBe(200)
      const { rows: cleanupRows } = await protectedCleanup.json()
      expect(cleanupRows).toEqual([
        expect.objectContaining({ channel: 'transient-cleanup' }),
      ])
      const cleanupDetail = await get(
        `/records/service-journal/${cleanupRows[0].id}`,
        serviceToken,
      )
      expect(cleanupDetail.status).toBe(200)
      expect(await cleanupDetail.json()).toMatchObject({
        payload: { remaining_oldest_expired_age_ms: 126_000 },
      })
      expect(
        (await get('/records/protected-journal', securityToken)).status,
      ).toBe(403)
      const list = await get('/records/security-log', securityToken)
      const { rows } = await list.json()
      expect(rows).toHaveLength(1)
      expect(rows[0].timeSource).toBe('received')
      const id = rows[0].id
      expect((await get(`/records/security-log/${id}`, opsToken)).status).toBe(
        403,
      )
      expect((await get(`/records/operations/${id}`, opsToken)).status).toBe(
        404,
      )
      const record = await get(`/records/security-log/${id}`, securityToken)
      expect(record.headers.get('Cache-Control')).toBe('no-store')
      expect(await record.json()).toMatchObject({
        payload: { event: 'auth.login.succeeded' },
      })
      expect(
        (await get('/records/protected-journal?before=invalid', operatorToken))
          .status,
      ).toBe(400)
    } finally {
      server.closeAllConnections()
      if (server.listening) {
        server.close()
        await once(server, 'close')
      }
    }
  })
})

it('allows a restricted Security log probe lookup and keeps local evidence during a routing interruption', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'platform-delivery-test-'))
  directories.push(directory)
  const probe = '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb'
  const sourceMessage = JSON.stringify({
    channel: 'security-audit',
    event: 'security.delivery.probe',
    request: { requestId: probe },
  })
  const isolated = { ...config, sources: { app: ['otlp-export'] } }
  const store = await createPlatformLogStore(directory, isolated)
  await store.ingest(
    'app',
    sourceMessage,
    new Date(),
    'local-during-interruption',
  )
  expect(
    await store.lookupSecurityProbe('protected-journal', probe),
  ).toHaveProperty('id')
  expect(await store.lookupSecurityProbe('security-log', probe)).toBeNull()

  const recovered = await createPlatformLogStore(directory, config)
  await recovered.ingest(
    'app',
    sourceMessage,
    new Date(),
    'routed-after-recovery',
  )
  const operator = 'o'.repeat(40)
  const synthetic = 's'.repeat(40)
  const ops = 'p'.repeat(40)
  const server = createPlatformLoggingServer(recovered, {
    PLATFORM_LOG_OPERATOR_TOKEN: operator,
    PLATFORM_LOG_SECURITY_PROBE_TOKEN: synthetic,
    PLATFORM_LOG_OPERATIONS_TOKEN: ops,
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const request = (path, token) =>
    fetch(base + path, { headers: { Authorization: `Bearer ${token}` } })
  try {
    expect((await request(`/delivery/security-log/${probe}`, ops)).status).toBe(
      403,
    )
    expect((await request('/records/security-log', synthetic)).status).toBe(403)
    const proof = await request(`/delivery/security-log/${probe}`, synthetic)
    expect(proof.status).toBe(200)
    expect(Object.keys(await proof.json()).sort()).toEqual(['at', 'id'])
  } finally {
    await new Promise((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve())),
    )
  }
})

it('keeps private startup handoffs independent and protected batches out of operator evidence', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'platform-private-delivery-'))
  directories.push(directory)
  const store = await createPlatformLogStore(directory, {
    ...config,
    sources: { app: ['otlp-export', 'restricted-otlp-export'] },
  })

  const signal = {
    environment: 'development',
    service: 'app',
    event: 'otlp.export.completed',
    signal: 'metrics',
    kind: 'probe',
  }
  const failedAt = new Date(now.getTime() - 2_000).toISOString()
  const sharedAt = new Date(now.getTime() - 1_000).toISOString()
  const samples = [
    {
      channel: 'otlp-export',
      route: 'private',
      outcome: 'failed',
      receiver: 'private-otlp-collector',
      ts: failedAt,
    },
    {
      channel: 'otlp-export',
      outcome: 'acknowledged',
      receiver: 'otlp-collector',
      ts: sharedAt,
    },
    {
      channel: 'restricted-otlp-export',
      route: 'private',
      kind: 'batch',
      outcome: 'acknowledged',
      receiver: 'private-otlp-collector',
      ts: now.toISOString(),
    },
  ]
  for (const sample of samples) {
    await store.ingest(
      'app',
      JSON.stringify({ ...signal, ...sample }),
      now,
      sample.ts,
    )
  }
  expect(await store.deliveryHandoffs('app', now)).toEqual({
    metrics: {
      at: sharedAt,
      outcome: 'acknowledged',
      receiver: 'otlp-collector',
    },
    'private-metrics': {
      at: failedAt,
      failedAt,
      outcome: 'failed',
      receiver: 'private-otlp-collector',
    },
  })
  const operator = await store.list('protected-journal', null, now)
  expect(operator.rows.map(row => row.channel)).toEqual([
    'otlp-export',
    'otlp-export',
  ])
  const privateJournal = await store.list('private-journal', null, now)
  expect(privateJournal.rows.map(row => row.channel)).toEqual([
    'restricted-otlp-export',
    'otlp-export',
    'otlp-export',
  ])
})

it('retains independent synthetic receipt keys alongside existing probe records', async () => {
  const store = await openStore()
  const sentAt = new Date().toISOString()
  const shared = {
    environment: 'development',
    service: 'app',
    reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
    sentAt,
    instance: 'd4c0139b-af00-43ca-9b5a-542d87394cb2',
    traceId: 'a'.repeat(32),
    metricValue: 183,
  }
  const privateTarget = {
    instance: 'a1d520b4-c8f1-4f71-8e32-50a957992d10',
    traceId: 'b'.repeat(32),
    metricValue: 184,
  }
  const dual = {
    ...shared,
    reference: 'a6525704-3f55-448c-82eb-482b3881eca8',
    private: { ...privateTarget, unrelated: 'ignored' },
  }
  for (const probe of [shared, dual]) {
    await store.delivery.add({ probe, kind: 'manual' })
    await store.delivery.receive({
      reference: probe.reference,
      receipts: {
        metrics: sentAt,
        'private-metrics': sentAt,
        arbitrary: sentAt,
      },
    })
  }
  expect(store.delivery.list('app')).toEqual([
    { probe: shared, kind: 'manual', receipts: { metrics: sentAt } },
    {
      probe: { ...dual, private: privateTarget },
      kind: 'manual',
      receipts: { metrics: sentAt, 'private-metrics': sentAt },
    },
  ])
})
