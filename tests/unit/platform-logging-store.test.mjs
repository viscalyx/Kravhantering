import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPlatformLogStore } from '../../scripts/platform-logging/store.mjs'

const config = {
  environment: 'development',
  sources: {
    app: ['security-audit', 'otlp-export'],
    edge: ['csp-edge'],
    auxiliary: [],
  },
}
const now = new Date('2026-12-10T18:00:00.000Z')
const security = 'app~security-audit'
const edge = 'edge~csp-edge'
let directory

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'platform-logging-store-'))
})

afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
})

describe('platform log store', () => {
  it('uses receipt time for impossible event dates when ordering and applying retention', async () => {
    const store = await createPlatformLogStore(directory, config)
    const { confirmation } = store.previewRetention(security, 1, now)
    await store.changeRetention(security, 1, confirmation, now)
    const records = [
      { ts: '2026-11-30T18:00:00.000Z' },
      { ts: '2026-11-31T17:00:00Z' },
      { timestamp: '2026-02-30T18:00:00.000+02:00' },
      { ts: '2026-12-09T19:00:00.123456789-01:00' },
    ]
    for (const [index, record] of records.entries()) {
      await store.ingest(
        'app',
        JSON.stringify({ channel: 'security-audit', ...record }),
        new Date(now.getTime() + index),
        `calendar-${index}`,
      )
    }

    const { rows } = await store.list('protected-journal', null, now)
    expect(rows.map(({ time, timeSource }) => [time, timeSource])).toEqual([
      ['2026-12-10T18:00:00.002Z', 'received'],
      ['2026-12-10T18:00:00.001Z', 'received'],
      ['2026-12-09T20:00:00.123Z', 'event'],
    ])
  })

  it.each([
    [
      'leap day crossing into March in UTC',
      {
        ts: '2024-02-30T12:00:00Z',
        timestamp: '2024-02-29T23:30:00-02:00',
      },
      '2024-03-01T01:30:00.000Z',
      'event',
    ],
    [
      'invalid UTC offset',
      { ts: '2024-02-29T23:30:00+24:00' },
      '2024-03-01T03:00:00.000Z',
      'received',
    ],
    [
      'offset crossing outside the four-digit UTC year range',
      { ts: '9999-12-31T23:30:00-02:00' },
      '2024-03-01T03:00:00.000Z',
      'received',
    ],
    [
      'day out of range',
      { ts: '2024-02-00T23:30:00Z' },
      '2024-03-01T03:00:00.000Z',
      'received',
    ],
  ])(
    'assigns the right time source for %s',
    async (_, record, time, timeSource) => {
      const received = new Date('2024-03-01T03:00:00.000Z')
      const store = await createPlatformLogStore(directory, config)
      await store.ingest(
        'app',
        JSON.stringify({ channel: 'security-audit', ...record }),
        received,
        'calendar-boundary',
      )
      const { rows } = await store.list('protected-journal', null, received)
      expect(rows).toEqual([expect.objectContaining({ time, timeSource })])
    },
  )

  it('loads only known retention policies with valid whole-day periods on startup', async () => {
    const policy = join(directory, 'retention.json')
    await writeFile(
      policy,
      JSON.stringify({
        [security]: 4,
        [edge]: 0,
        'app~otlp-export': 3651,
        'auxiliary~unclassified': 2.5,
        'removed~security-audit': 9,
      }),
    )
    const store = await createPlatformLogStore(directory, config)
    expect(
      Object.fromEntries(
        store.settings().rules.map(rule => [rule.id, rule.retentionDays]),
      ),
    ).toMatchObject({
      [security]: 4,
      [edge]: 30,
      'app~otlp-export': 30,
      'auxiliary~unclassified': 30,
    })
    expect(
      store.settings().rules.some(rule => rule.id.startsWith('removed~')),
    ).toBe(false)
    await writeFile(policy, 'malformed')
    await expect(
      createPlatformLogStore(directory, config),
    ).rejects.toBeInstanceOf(SyntaxError)
  })

  it('rejects out-of-range retention, expired previews and confirmations for a different rule or policy', async () => {
    const store = await createPlatformLogStore(directory, config)
    for (const days of [0, 3651, 1.5]) {
      expect(() => store.previewRetention(security, days, now)).toThrow(
        'Invalid retention period',
      )
    }
    const { confirmation } = store.previewRetention(security, 7, now)
    await expect(
      store.changeRetention(edge, 7, confirmation, now),
    ).rejects.toMatchObject({ status: 409 })
    const expiredAt = new Date(now.getTime() + 300_001)
    await expect(
      store.changeRetention(security, 7, confirmation, expiredAt),
    ).rejects.toMatchObject({ status: 409 })
    const unchanged = await createPlatformLogStore(directory, config)
    expect(
      unchanged.settings().rules.find(rule => rule.id === security),
    ).toMatchObject({
      retentionDays: 30,
    })

    const replacement = store.previewRetention(security, 7, expiredAt)
    await store.changeRetention(security, 31, undefined, expiredAt)
    await expect(
      store.changeRetention(security, 7, replacement.confirmation, expiredAt),
    ).rejects.toMatchObject({ status: 409 })
    const current = store.previewRetention(security, 7, expiredAt)
    const settings = await store.changeRetention(
      security,
      7,
      current.confirmation,
      expiredAt,
    )
    expect(settings.rules.find(rule => rule.id === security)).toMatchObject({
      retentionDays: 7,
    })
  })

  it('rejects simultaneous confirmations when another preview changes the same stream first', async () => {
    const store = await createPlatformLogStore(directory, config)
    const first = store.previewRetention(security, 7, now)
    const second = store.previewRetention(security, 7, now)
    const changed = store.changeRetention(security, 7, first.confirmation, now)
    const superseded = store.changeRetention(
      security,
      7,
      second.confirmation,
      now,
    )
    await Promise.all([
      expect(changed).resolves.toMatchObject({
        rules: expect.arrayContaining([
          expect.objectContaining({ id: security, retentionDays: 7 }),
        ]),
      }),
      expect(superseded).rejects.toMatchObject({ status: 409 }),
    ])
  })

  it('allows fresh retention previews after outstanding previews expire', async () => {
    const store = await createPlatformLogStore(directory, config)
    for (let count = 0; count < 1000; count++)
      store.previewRetention(security, 5, now)
    expect(() => store.previewRetention(security, 5, now)).toThrow(
      'Retention previews temporarily unavailable',
    )
    const later = new Date(now.getTime() + 300_001)
    const preview = store.previewRetention(security, 5, later)
    expect(preview.cutoff).toBe('2026-12-05T18:05:00.001Z')
  })

  it('uses the confirmed cutoff for the first cleanup after a delay and restart, then resumes rolling retention', async () => {
    const store = await createPlatformLogStore(directory, config)
    const beforeCutoff = '2026-12-09T17:59:59.999Z'
    const atCutoff = '2026-12-09T18:00:00.000Z'
    const afterCutoff = '2026-12-09T18:03:00.000Z'
    const recent = '2026-12-10T17:00:00.000Z'
    async function ingest(target, time, receivedAt) {
      await target.ingest(
        'app',
        JSON.stringify({ channel: 'security-audit', ts: time }),
        receivedAt,
        time,
      )
    }
    for (const time of [beforeCutoff, atCutoff, recent])
      await ingest(store, time, now)
    const preview = store.previewRetention(security, 1, now)
    expect(preview.cutoff).toBe(atCutoff)

    const confirmedAt = new Date('2026-12-10T18:04:00.000Z')
    await store.changeRetention(security, 1, preview.confirmation, confirmedAt)
    await store.changeRetention(security, 1, undefined, confirmedAt)
    const cleanupAt = new Date('2026-12-10T18:06:00.000Z')
    const reopened = await createPlatformLogStore(directory, config)
    await ingest(reopened, afterCutoff, cleanupAt)
    const { rows } = await reopened.list('security-log', null, cleanupAt)
    expect(rows.map(row => row.time)).toEqual([recent, afterCutoff, atCutoff])
    expect(
      await reopened.read('security-log', rows[2].id, cleanupAt),
    ).toMatchObject({
      time: atCutoff,
    })

    await reopened.prune(cleanupAt)
    const afterCleanup = await createPlatformLogStore(directory, config)
    const started = await afterCleanup.list('security-log', null, now)
    expect(started.rows.map(row => row.time)).toEqual([
      recent,
      afterCutoff,
      atCutoff,
    ])
    const rolling = await afterCleanup.list('security-log', null, cleanupAt)
    expect(rolling.rows.map(row => row.time)).toEqual([recent])
    await afterCleanup.prune(cleanupAt)
    await afterCleanup.changeRetention(security, 30, undefined, cleanupAt)
    const stored = await afterCleanup.list('security-log', null, cleanupAt)
    expect(stored.rows.map(row => row.time)).toEqual([recent])
  })

  it('prunes only records older than the exact cutoff, including a wholly expired cutoff-day file', async () => {
    const store = await createPlatformLogStore(directory, config)
    const series = [
      [
        'app',
        'security-audit',
        '2026-12-08T19:00:00.000Z',
        'before-cutoff-day',
      ],
      ['app', 'security-audit', '2026-12-09T17:59:59.999Z', 'before-cutoff'],
      ['app', 'security-audit', '2026-12-09T18:00:00.000Z', 'exact-cutoff'],
      ['app', 'security-audit', '2026-12-10T18:00:00.000Z', 'after-cutoff-day'],
      ['edge', 'csp-edge', '2026-12-09T17:59:59.999Z', 'only-expired'],
      ['app', 'otlp-export', '2026-12-09T18:15:00.000Z', 'only-retained'],
    ]
    for (const [source, channel, ts, cursor] of series)
      await store.ingest(source, JSON.stringify({ channel, ts }), now, cursor)

    for (const id of [security, edge, 'app~otlp-export']) {
      const { confirmation } = store.previewRetention(id, 1, now)
      await store.changeRetention(id, 1, confirmation, now)
    }
    await store.prune(now)
    const reopened = await createPlatformLogStore(directory, config)
    for (const id of [security, edge, 'app~otlp-export'])
      await reopened.changeRetention(id, 30, undefined, now)

    expect(
      (await reopened.list('security-log', null, now)).rows.map(
        row => row.time,
      ),
    ).toEqual(['2026-12-10T18:00:00.000Z', '2026-12-09T18:00:00.000Z'])
    expect((await reopened.list('operations', null, now)).rows).toEqual([])
    expect(
      (await reopened.list('protected-journal', null, now)).rows,
    ).toContainEqual(
      expect.objectContaining({
        channel: 'otlp-export',
        time: '2026-12-09T18:15:00.000Z',
      }),
    )
  })

  it('advances the journal cursor past expired records and deduplicates a replayed retained record', async () => {
    const store = await createPlatformLogStore(directory, config)
    expect(await store.cursor()).toBeNull()
    await expect(
      store.ingest('missing', 'unknown fixture', now, 'unknown'),
    ).rejects.toMatchObject({ status: 400 })
    expect(await store.cursor()).toBeNull()

    const { confirmation } = store.previewRetention(security, 1, now)
    await store.changeRetention(security, 1, confirmation, now)
    const message = JSON.stringify({
      channel: 'security-audit',
      timestamp: '2026-12-09T17:59:59.999Z',
    })
    await store.ingest('app', message, now, 'expired')
    expect(await store.cursor()).toBe('expired')
    await store.changeRetention(security, 30, undefined, now)
    expect(await store.list('security-log', null, now)).toEqual({
      rows: [],
      next: null,
    })

    await store.ingest('app', '{"channel":"security-audit"}', now, 'retained')
    await store.ingest('app', '{"channel":"security-audit"}', now, 'retained')
    expect((await store.list('security-log', null, now)).rows).toEqual([
      expect.objectContaining({
        time: now.toISOString(),
        timeSource: 'received',
      }),
    ])
    expect(await store.read('security-log', 'bad-id', now)).toBeNull()
    expect(
      await store.lookupSecurityProbe('security-log', 'bad-reference', now),
    ).toBeNull()
  })

  it('keeps handoff recovery and failure boundaries when journal records arrive out of order', async () => {
    const store = await createPlatformLogStore(directory, config)
    const delivery = {
      channel: 'otlp-export',
      event: 'otlp.export.completed',
      environment: 'development',
      service: 'app',
      signal: 'metrics',
      outcome: 'acknowledged',
      receiver: 'otlp-collector',
    }
    const samples = [
      { ts: '2026-12-10T18:00:00.000Z' },
      { ts: '2026-12-10T17:59:58.000Z', notice: 'recovered' },
      { ts: '2026-12-10T17:59:56.000Z', outcome: 'failed' },
      { ts: '2026-12-09T17:59:58.000Z', signal: 'logs' },
      { signal: 'invalid' },
      { route: 'invalid' },
      { signal: 'traces', route: 'private', kind: 'batch' },
      { signal: 'traces', outcome: 'invalid' },
      { signal: 'traces', receiver: null },
      { signal: 'traces', service: 'other' },
      { signal: 'traces', environment: 'other' },
      { signal: 'traces', event: 'unrelated' },
    ]
    for (const [index, sample] of samples.entries())
      await store.ingest(
        'app',
        JSON.stringify({ ...delivery, ...sample }),
        now,
        `handoff-${index}`,
      )

    await store.ingest(
      'auxiliary',
      JSON.stringify({ ...delivery, signal: 'logs' }),
      now,
      'raw-handoff',
    )
    expect(await store.deliveryHandoffs('app', now)).toEqual({
      metrics: {
        at: '2026-12-10T18:00:00.000Z',
        failedAt: '2026-12-10T17:59:56.000Z',
        recoveredAt: '2026-12-10T17:59:58.000Z',
        outcome: 'acknowledged',
        receiver: 'otlp-collector',
      },
      logs: {
        at: '2026-12-10T18:00:00.000Z',
        outcome: 'acknowledged',
        receiver: 'otlp-collector',
      },
    })
  })

  it('omits future entries from the current CSP observation window', async () => {
    const store = await createPlatformLogStore(directory, config)
    await store.ingest(
      'edge',
      JSON.stringify({
        channel: 'csp-edge',
        ts: '2026-12-10T18:00:01.000Z',
        status: '204',
        forwarded: true,
      }),
      now,
      'future-edge',
    )
    expect(await store.cspObservations('edge', now)).toBe('')
    expect(
      await store.cspObservations('edge', new Date(now.getTime() + 1000)),
    ).toContain('outcome="no_content"} 1')
  })
})
