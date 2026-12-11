import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDeliveryBook } from '../../scripts/platform-logging/delivery.mjs'

const sentAt = '2026-12-10T18:00:00.000Z'
const sharedTarget = {
  instance: 'd4c0139b-af00-43ca-9b5a-542d87394cb2',
  traceId: 'a'.repeat(32),
  metricValue: 183,
}
const privateTarget = {
  instance: 'a1d520b4-c8f1-4f71-8e32-50a957992d10',
  traceId: 'b'.repeat(32),
  metricValue: 184,
}
const probe = {
  ...sharedTarget,
  reference: '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb',
  sentAt,
  environment: 'development',
  service: 'app',
  private: privateTarget,
}
let directory
let path

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(sentAt))
  directory = await mkdtemp(join(tmpdir(), 'platform-logging-delivery-'))
  path = join(directory, 'delivery-probes.json')
})

afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
  vi.useRealTimers()
})

const openBook = () => createDeliveryBook(directory, 'development', writeFile)

describe('platform telemetry delivery book', () => {
  it.each([
    ['missing probe', undefined, 'manual'],
    ['invalid reference', { ...probe, reference: undefined }, 'manual'],
    [
      'different environment',
      { ...probe, environment: 'production' },
      'manual',
    ],
    ['missing service', { ...probe, service: undefined }, 'manual'],
    ['invalid timestamp', { ...probe, sentAt: 'invalid' }, 'manual'],
    [
      'stale timestamp',
      { ...probe, sentAt: '2026-12-10T17:58:59.999Z' },
      'manual',
    ],
    ['unknown kind', probe, 'scheduled'],
  ])('rejects a delivery probe with %s', async (_reason, candidate, kind) => {
    const book = await openBook()
    expect(() => book.add({ probe: candidate, kind })).toThrow(
      'Invalid delivery evidence request',
    )
    expect(book.list('app')).toEqual([])
  })

  it.each([
    { instance: 1 },
    { instance: 'not-an-instance' },
    { traceId: 1 },
    { traceId: 'not-a-trace' },
    { metricValue: 1.5 },
    { metricValue: 0 },
    { metricValue: 2 ** 48 },
  ])(
    'rejects an invalid correlation target %j on either receipt route',
    async override => {
      const book = await openBook()
      for (const candidate of [
        { ...probe, ...override },
        { ...probe, private: { ...privateTarget, ...override } },
      ]) {
        expect(() => book.add({ probe: candidate, kind: 'manual' })).toThrow(
          'Invalid delivery evidence request',
        )
      }
    },
  )

  it('validates receipt requests and rejects evidence for an unregistered reference', async () => {
    const book = await openBook()
    for (const request of [
      { receipts: {} },
      { reference: probe.reference, receipts: null },
      { reference: probe.reference, receipts: sentAt },
    ]) {
      expect(() => book.receive(request)).toThrow(
        'Invalid delivery evidence request',
      )
    }
    await expect(
      book.receive({ reference: probe.reference, receipts: {} }),
    ).rejects.toMatchObject({ status: 404 })
    expect(() => book.list(undefined)).toThrow(
      'Invalid delivery evidence request',
    )
    expect(() => book.list('not a service')).toThrow(
      'Invalid delivery evidence request',
    )
  })

  it('keeps the first eligible receipt and updates only scopes backed by eligible read evidence', async () => {
    const book = await openBook()
    await book.add({ probe, kind: 'manual' })
    const seenAt = '2026-12-10T18:00:01.000Z'
    const sharedScope = 'a'.repeat(64)
    const privateScope = 'b'.repeat(64)
    const newScope = 'c'.repeat(64)
    await book.receive({
      reference: probe.reference,
      receipts: {
        metrics: '2027-02-30T12:00:00Z',
        logs: '2026-12-10T17:59:59.999Z',
        traces: sentAt,
        'private-metrics': seenAt,
        'security-log': seenAt,
        unrelated: seenAt,
      },
      receiverScopes: {
        metrics: sharedScope,
        logs: sharedScope,
        traces: 'malformed',
        'private-metrics': privateScope,
        'security-log': sharedScope,
      },
    })
    expect(book.list('app')).toEqual([
      {
        probe,
        kind: 'manual',
        receipts: {
          traces: sentAt,
          'private-metrics': seenAt,
          'security-log': seenAt,
        },
        receiverScopes: { 'private-metrics': privateScope },
      },
    ])

    await book.receive({
      reference: probe.reference,
      receipts: { traces: seenAt, 'private-metrics': seenAt },
      receiverScopes: { traces: sharedScope, 'private-metrics': newScope },
    })
    await book.receive({
      reference: probe.reference,
      receipts: { logs: sentAt, traces: sentAt },
      receiverScopes: null,
    })
    expect((await openBook()).list('app')).toEqual([
      {
        probe,
        kind: 'manual',
        receipts: {
          traces: sentAt,
          logs: sentAt,
          'private-metrics': seenAt,
          'security-log': seenAt,
        },
        receiverScopes: { traces: sharedScope, 'private-metrics': newScope },
      },
    ])
  })

  it('keeps legacy receipts without assigning scopes to a probe without correlation targets', async () => {
    const book = await openBook()
    const { reference, sentAt, environment, service } = probe
    const metadata = { reference, sentAt, environment, service }
    await book.add({ probe: metadata, kind: 'manual' })
    await book.receive({
      reference,
      receipts: { metrics: sentAt, 'private-metrics': sentAt },
      receiverScopes: {
        metrics: 'a'.repeat(64),
        'private-metrics': 'b'.repeat(64),
      },
    })
    expect(book.list('app')).toEqual([
      {
        probe: metadata,
        kind: 'manual',
        receipts: { metrics: sentAt },
      },
    ])
    expect(book.list('other')).toEqual([])
  })

  it('retains evidence through the age boundary and prunes expired probes from disk', async () => {
    const book = await openBook()
    await book.add({ probe, kind: 'manual' })
    vi.setSystemTime(new Date('2026-12-11T18:00:00.000Z'))
    await book.prune()
    expect(book.list('app')).toHaveLength(1)

    vi.setSystemTime(new Date('2026-12-11T18:00:00.001Z'))
    expect(book.list('app')).toEqual([])
    await book.prune()
    vi.setSystemTime(new Date(sentAt))
    expect((await openBook()).list('app')).toEqual([])
  })

  it('allows retry after a disk write fails and reports unreadable persisted evidence', async () => {
    const book = await openBook()
    await mkdir(path)
    await expect(book.add({ probe, kind: 'manual' })).rejects.toMatchObject({
      code: 'EISDIR',
    })
    expect(book.list('app')).toEqual([])
    await rm(path, { recursive: true })
    await book.add({ probe, kind: 'manual' })
    expect((await openBook()).list('app')).toHaveLength(1)
    await writeFile(path, 'malformed')
    await expect(openBook()).rejects.toBeInstanceOf(SyntaxError)
  })

  it('retains concurrent outages only for the affected receiver and within the receipt window', async () => {
    const book = await openBook()
    await book.add({ probe, kind: 'manual' })
    const check = {
      reference: probe.reference,
      route: 'shared',
      readerIdentity: 'a'.repeat(64),
      unavailable: [],
    }
    const [, , outages] = await Promise.all([
      book.checkReceivers({ ...check, unavailable: ['metrics'] }),
      book.checkReceivers({ ...check, unavailable: ['logs'] }),
      book.checkReceivers(check),
    ])
    expect(outages).toEqual({ metrics: sentAt, logs: sentAt })

    const reopened = await openBook()
    expect(await reopened.checkReceivers(check)).toEqual(outages)
    expect(
      await reopened.checkReceivers({ ...check, route: 'private' }),
    ).toEqual({})
    expect(
      await reopened.checkReceivers({
        ...check,
        readerIdentity: 'b'.repeat(64),
      }),
    ).toEqual({})

    vi.setSystemTime(new Date(Date.parse(sentAt) + 180_000))
    expect(await reopened.checkReceivers(check)).toEqual(outages)
    vi.setSystemTime(new Date(Date.parse(sentAt) + 180_001))
    await reopened.prune()
    expect(await (await openBook()).checkReceivers(check)).toEqual({})
    vi.setSystemTime(new Date(sentAt))
    expect(await (await openBook()).checkReceivers(check)).toEqual({})
  })
})
