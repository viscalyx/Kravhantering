import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLoginRecorder } from '@/lib/observability/interactive-login'
import {
  advanceLoginObservation,
  expireLoginObservations,
} from '@/lib/observability/interactive-login-store'

const query = vi.hoisted(() => vi.fn())
vi.mock('@/lib/db', () => ({
  getSqlServerDataSource: async () => ({ query }),
}))

const startedAt = Date.parse('2026-01-23T14:10:00Z')
const deadline = startedAt + 300_050
const key = {
  id: '00000000-0000-4000-8000-000000009999',
  startedAt,
  statePreparedAt: startedAt + 50,
}

describe('interactive login observation persistence', () => {
  afterEach(() => {
    query.mockReset()
    setLoginRecorder(undefined)
  })

  it('publishes the claimed access decision with both stage timings', async () => {
    const record = vi.fn()
    setLoginRecorder(record)
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        phase: 2,
        sample: JSON.stringify({
          outcome: 'allowed',
          startedAt,
          validatedCallbackAt: startedAt + 90,
          accessMs: 10,
        }),
        redirectedAt: new Date(startedAt + 60),
      },
    ])

    await advanceLoginObservation(key, 'terminal', deadline, {
      outcome: 'allowed',
      startedAt,
      validatedCallbackAt: startedAt + 90,
      accessMs: 10,
    })
    expect(record).not.toHaveBeenCalled()
    await advanceLoginObservation(
      key,
      'redirected',
      deadline,
      { startedAt },
      startedAt + 60,
    )

    expect(query.mock.calls[1]?.[1]).toEqual([
      key.id,
      0,
      '2026-01-23T14:15:00.050Z',
      JSON.stringify({ startedAt }),
      '2026-01-23T14:15:20.050Z',
      '2026-01-23T14:10:00.060Z',
    ])
    expect(record).toHaveBeenCalledExactlyOnceWith({
      outcome: 'allowed',
      accessMs: 10,
      loginMs: 60,
      providerMs: 30,
    })
  })

  it('publishes a swept terminal outcome even without redirect timing', async () => {
    const record = vi.fn()
    setLoginRecorder(record)
    query
      .mockResolvedValueOnce([
        {
          phase: 2,
          sample: JSON.stringify({
            outcome: 'denied',
            startedAt,
            validatedCallbackAt: startedAt + 90,
            accessMs: 12,
          }),
          redirectedAt: null,
        },
      ])
      .mockResolvedValueOnce([])

    await expireLoginObservations(deadline)
    expect(record).toHaveBeenCalledExactlyOnceWith({
      outcome: 'denied',
      accessMs: 12,
    })
  })
})
