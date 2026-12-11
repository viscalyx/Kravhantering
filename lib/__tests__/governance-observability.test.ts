import { describe, expect, it, vi } from 'vitest'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { setAccessOtelRecorder } from '@/lib/observability/access-observation'
import {
  getWriteAttempt,
  setGovernanceWriteRecorder,
  setWriteOtelRecorder,
} from '@/lib/observability/write-attempt'

describe('protected governance observations', () => {
  it('records an authorized request to read a saved review only in its dedicated receiver', async () => {
    const governance = vi.fn()
    const commonWrite = vi.fn()
    const commonAccess = vi.fn()
    const journal = vi.spyOn(console, 'info').mockImplementation(() => {})
    setGovernanceWriteRecorder(governance)
    setWriteOtelRecorder(commonWrite)
    setAccessOtelRecorder(commonAccess)
    try {
      const handler = withRestResponsePolicy(() => {
        getWriteAttempt()?.setStage('read')
        return Response.json({ decision: 'approved' })
      })
      const response = await handler(
        new Request('http://localhost/api/admin/access-reviews/127', {
          headers: {
            traceparent:
              '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01',
          },
        }),
      )
      expect(await response.json()).toEqual({ decision: 'approved' })
      expect(governance).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          channel: 'restricted-governance-observability',
          operation: 'access_review.read',
          response_outcome: 'success',
          write_outcome: 'not_started',
        }),
        expect.any(Array),
      )
      expect(JSON.stringify(governance.mock.calls)).not.toContain('4bf92f')
      expect(JSON.stringify(governance.mock.calls)).not.toContain('approved')
      expect(commonWrite).not.toHaveBeenCalled()
      expect(commonAccess).not.toHaveBeenCalled()
      expect(journal).not.toHaveBeenCalled()
    } finally {
      setGovernanceWriteRecorder(undefined)
      setWriteOtelRecorder(undefined)
      setAccessOtelRecorder(undefined)
      journal.mockRestore()
    }
  })
})
