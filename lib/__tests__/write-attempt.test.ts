import { afterEach, describe, expect, it, vi } from 'vitest'
import { createWriteAttempt } from '@/lib/observability/write-attempt'

afterEach(() => vi.restoreAllMocks())

describe('write attempt evidence', () => {
  it('records a failed response and committed write once, without shared target identifiers', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const attempt = createWriteAttempt('rest', 'requirement.publish')
    attempt.setTarget({ id: 78, uniqueId: 'REQ-private', versionNumber: 2 })
    attempt.setWriteOutcome('committed')
    attempt.setStage('readback')

    const reference = attempt.reference(new Error('private content'))
    attempt.finish(404)
    attempt.finish(404)

    expect(info).toHaveBeenCalledTimes(1)
    expect(JSON.parse(info.mock.calls[0][0])).toMatchObject({
      channel: 'write-observability',
      event: 'write.attempt.completed',
      operation: 'requirement.publish',
      response_outcome: 'technical_error',
      reason: 'response_after_write',
      stage: 'readback',
      write_outcome: 'committed',
    })
    expect(info.mock.calls[0][0]).not.toContain('REQ-private')
    expect(info.mock.calls[0][0]).not.toContain(reference.correlationId)
    expect(JSON.parse(error.mock.calls[0][0])).toMatchObject({
      channel: 'write-attempt-diagnostics',
      event: 'write.attempt.failed',
      correlation_id: reference.correlationId,
      timestamp: reference.timestamp,
      target: { id: 78, uniqueId: 'REQ-private', versionNumber: 2 },
    })
    expect(error.mock.calls[0][0]).not.toContain('private content')
  })
})
