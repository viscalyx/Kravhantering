import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type LoginObservation,
  recordLoginObservation,
  setLoginRecorder,
  verifiedMfaChallenge,
} from '@/lib/observability/interactive-login'

describe('interactive login receiver', () => {
  const record = vi.fn<(observation: LoginObservation) => void>()

  beforeEach(() => {
    record.mockReset()
    setLoginRecorder(record)
  })

  it('emits bounded values for both first access outcomes', () => {
    recordLoginObservation({
      outcome: 'allowed',
      durationMs: 23040,
      accessMs: 95,
    })
    recordLoginObservation({
      outcome: 'denied',
      durationMs: 1025,
      accessMs: 17,
    })
    expect(record.mock.calls).toEqual([
      [{ outcome: 'allowed', durationMs: 23040, accessMs: 95 }],
      [{ outcome: 'denied', durationMs: 1025, accessMs: 17 }],
    ])
  })

  it('reports no challenge only for an explicit verified provider assertion', () => {
    expect(verifiedMfaChallenge({ kravhantering_mfa_challenge: 'none' })).toBe(
      'no_challenge',
    )
    expect(verifiedMfaChallenge({ amr: ['pwd'] })).toBe('unknown')
    expect(
      verifiedMfaChallenge({ kravhantering_mfa_challenge: 'passed' }),
    ).toBe('unknown')
  })

  it('allows login processing to continue if the receiver throws', () => {
    record.mockImplementationOnce(() => {
      throw new Error('receiver failure')
    })
    expect(() =>
      recordLoginObservation({ outcome: 'no_callback' }),
    ).not.toThrow()
  })
})
