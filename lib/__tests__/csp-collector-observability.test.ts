import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createCspCollectorRecorder,
  recordCspCollectorAttempt,
  setCspCollectorRecorder,
  startCspConfigurationWatch,
} from '@/lib/observability/csp-collector'

afterEach(() => {
  setCspCollectorRecorder(undefined)
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

describe('CSP collector operations metrics', () => {
  it('uses fixed application outcomes and samples the saved setting while idle', async () => {
    vi.useFakeTimers()
    vi.stubEnv('KRAVHANTERING_DEPLOYMENT_ENVIRONMENT', 'development')
    const add = vi.fn()
    const gauges = new Map<string, ReturnType<typeof vi.fn>>()
    setCspCollectorRecorder(
      createCspCollectorRecorder({
        createCounter: () => ({ add }),
        createGauge: name => {
          const record = vi.fn()
          gauges.set(name, record)
          return { record }
        },
      }),
    )
    const read = vi
      .fn<() => Promise<boolean>>()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('private failure'))
    const timer = startCspConfigurationWatch(read)
    try {
      await vi.advanceTimersByTimeAsync(0)
      recordCspCollectorAttempt(204)
      recordCspCollectorAttempt(429)
      recordCspCollectorAttempt(503)
      expect(add.mock.calls).toEqual(
        [0, 1].flatMap(value =>
          ['no_content', 'rejected', 'technical_error'].map(outcome => [
            value,
            { environment: 'development', outcome },
          ]),
        ),
      )
      await vi.advanceTimersByTimeAsync(120_000)
      expect(
        gauges.get('kravhantering.csp.collector.configuration')?.mock.calls,
      ).toEqual(
        [1, 0, -1].map(value => [value, { environment: 'development' }]),
      )
      expect(
        gauges.get('kravhantering.csp.collector.last_attempt_timestamp'),
      ).toHaveBeenCalledTimes(3)
    } finally {
      clearInterval(timer)
    }
  })

  it('keeps the request path independent of telemetry failure', () => {
    setCspCollectorRecorder(() => {
      throw new Error('receiver unavailable')
    })
    expect(() => recordCspCollectorAttempt(204)).not.toThrow()
  })
})
