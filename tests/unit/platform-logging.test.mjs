import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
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
  },
}
const directories = []
const now = new Date('2026-12-10T18:00:00Z')

async function openStore() {
  const directory = await mkdtemp(join(tmpdir(), 'platform-logging-test-'))
  directories.push(directory)
  return createPlatformLogStore(directory, config)
}

afterEach(async () => {
  await Promise.all(
    directories
      .splice(0)
      .map(path => rm(path, { recursive: true, force: true })),
  )
})

describe('platform log collection', () => {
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
})
