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
    const terminalClaims = await Promise.all([
      advanceLoginObservation(key, 'terminal', expires, {}),
      advanceLoginObservation(key, 'terminal', expires, {}),
    ])
    expect(terminalClaims.filter(Boolean)).toHaveLength(1)
    await expect(
      advanceLoginObservation(key, 'session_saved', expires, {
        sessionSaveMs: 5,
      }),
    ).resolves.toBeUndefined()
    await expect(
      advanceLoginObservation(key, 'redirected', expires - 100, {
        loginMs: 50,
      }),
    ).resolves.toBeUndefined()
  })

  it('lets a verified callback win before initial redirect bookkeeping', async () => {
    const key = login()
    const expires = Date.now() + 300_000
    await expect(
      advanceLoginObservation(key, 'session_saved', expires, {
        sessionSaveMs: 5,
      }),
    ).resolves.toEqual({ redirectedAt: null })
    await expect(
      advanceLoginObservation(key, 'redirected', expires - 100, {
        loginMs: 50,
      }),
    ).resolves.toBeUndefined()
    await expect(
      advanceLoginObservation(key, 'terminal', expires, {}),
    ).resolves.toEqual({ redirectedAt: null })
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
