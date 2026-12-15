import { randomUUID } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLoginRecorder } from '@/lib/observability/interactive-login'
import {
  advanceLoginObservation,
  expireLoginObservations,
} from '@/lib/observability/interactive-login-store'
import { useSqlIntegrationDatabase } from './helpers/sql-test-database'

const getDatabase = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', async importOriginal => ({
  ...(await importOriginal<typeof import('@/lib/db')>()),
  getSqlServerDataSource: getDatabase,
}))

function login() {
  const startedAt = Date.now() - 250
  return { id: randomUUID(), startedAt, statePreparedAt: startedAt + 50 }
}

describe('interactive login telemetry across SQL Server connections', () => {
  const database = useSqlIntegrationDatabase()
  beforeEach(() => getDatabase.mockResolvedValue(database()))
  afterEach(() => setLoginRecorder(undefined))

  it('claims the first decision when access finishes before earlier requests write', async () => {
    const key = login()
    const expires = Date.now() + 300_000
    const record = vi.fn()
    setLoginRecorder(record)
    const decision = {
      outcome: 'denied' as const,
      startedAt: key.startedAt,
      validatedCallbackAt: key.startedAt + 100,
      accessMs: 25,
      sessionSaveMs: 5,
    }
    await advanceLoginObservation(key, 'terminal', expires, decision)
    expect(record).not.toHaveBeenCalled()
    await Promise.all([
      advanceLoginObservation(key, 'terminal', expires, { outcome: 'allowed' }),
      advanceLoginObservation(key, 'session_saved', expires, {
        sessionSaveMs: 99,
      }),
      advanceLoginObservation(
        key,
        'redirected',
        expires - 100,
        { startedAt: key.startedAt },
        key.startedAt + 70,
      ),
    ])
    expect(record).toHaveBeenCalledExactlyOnceWith({
      outcome: 'denied',
      loginMs: 70,
      providerMs: 30,
      accessMs: 25,
      sessionSaveMs: 5,
    })
  })

  it('publishes a decision without the missing redirect after the bookkeeping grace', async () => {
    const key = login()
    const expires = Date.now() + 300_000
    const record = vi.fn()
    setLoginRecorder(record)
    await advanceLoginObservation(key, 'terminal', expires, {
      outcome: 'allowed',
      durationMs: 300,
      startedAt: key.startedAt,
      validatedCallbackAt: key.startedAt + 90,
    })
    await expireLoginObservations()
    expect(record).not.toHaveBeenCalled()

    const afterGrace = Date.now() + 21_000
    await Promise.all([
      expireLoginObservations(afterGrace),
      expireLoginObservations(afterGrace),
    ])
    await advanceLoginObservation(
      key,
      'redirected',
      expires - 100,
      { startedAt: key.startedAt },
      key.startedAt + 70,
    )
    expect(record).toHaveBeenCalledExactlyOnceWith({
      outcome: 'allowed',
      durationMs: 300,
    })
  })

  it('lets a verified callback win before initial redirect bookkeeping', async () => {
    const key = login()
    const expires = Date.now() + 300_000
    const record = vi.fn()
    setLoginRecorder(record)
    await advanceLoginObservation(key, 'session_saved', expires, {
      sessionSaveMs: 5,
    })
    await advanceLoginObservation(
      key,
      'redirected',
      expires - 100,
      { startedAt: key.startedAt },
      key.startedAt + 60,
    )
    expect(record).not.toHaveBeenCalled()
    await advanceLoginObservation(key, 'terminal', expires, {
      outcome: 'allowed',
      startedAt: key.startedAt,
      validatedCallbackAt: key.startedAt + 95,
      sessionSaveMs: 5,
    })
    expect(record).toHaveBeenCalledExactlyOnceWith({
      outcome: 'allowed',
      loginMs: 60,
      providerMs: 35,
      sessionSaveMs: 5,
    })
  })

  it('expires an absent callback and a saved session without an access decision once each', async () => {
    const expires = Date.now() + 1000
    const record = vi.fn()
    setLoginRecorder(record)
    await advanceLoginObservation(login(), 'redirected', expires, {
      loginMs: 40,
    })
    await advanceLoginObservation(login(), 'session_saved', expires, {
      sessionSaveMs: 123,
      mfa: 'unknown',
    })

    await Promise.all([
      expireLoginObservations(expires + 22_000),
      expireLoginObservations(expires + 22_000),
    ])

    expect(record.mock.calls.flat()).toEqual(
      expect.arrayContaining([
        { outcome: 'no_callback', loginMs: 40 },
        { outcome: 'no_access_decision', sessionSaveMs: 123, mfa: 'unknown' },
      ]),
    )
    expect(record).toHaveBeenCalledTimes(2)
  })
})
