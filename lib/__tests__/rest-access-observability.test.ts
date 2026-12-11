// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { setAccessOtelRecorder } from '@/lib/observability/access-observation'
import { observeRestAuthorization } from '@/lib/observability/rest-access'
import {
  forbiddenError,
  serviceUnavailableError,
} from '@/lib/requirements/errors'

describe('REST access observations', () => {
  const record = vi.fn()
  const request = () => new Request('http://localhost/api/admin/logging/tests')

  beforeEach(() => {
    record.mockClear()
    setAccessOtelRecorder(record)
  })

  afterEach(() => {
    setAccessOtelRecorder(undefined)
  })

  it('counts one permission decision across nested route policies', async () => {
    const handler = withRestResponsePolicy(
      withRestResponsePolicy(async () => {
        await observeRestAuthorization('permission', async () => undefined)
        return Response.json({ data: 'result' })
      }),
    )

    await expect(handler(request())).resolves.toHaveProperty('status', 200)
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        operation: 'rest',
        outcome: 'success',
        reason: 'permission_granted',
      }),
      expect.any(Array),
    )
  })

  it.each([
    {
      error: forbiddenError(),
      outcome: 'rejected',
      reason: 'permission_denied',
    },
    {
      error: serviceUnavailableError(),
      outcome: 'technical_error',
      reason: 'permission_unavailable',
    },
  ])(
    'counts one $outcome permission result before writing a response',
    async ({ error, outcome, reason }) => {
      const handler = withRestResponsePolicy(async () => {
        try {
          await observeRestAuthorization('permission', async () => {
            throw error
          })
        } catch {
          return new Response(null, { status: error.status })
        }
        return new Response(null, { status: 200 })
      })

      await expect(handler(request())).resolves.toHaveProperty(
        'status',
        error.status,
      )
      expect(record).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ operation: 'rest', outcome, reason }),
        expect.any(Array),
      )
    },
  )

  it('records an allowed decision when the access check recovers within the same request', async () => {
    const handler = withRestResponsePolicy(async () => {
      await observeRestAuthorization('permission', async () => {
        throw serviceUnavailableError()
      }).catch(() => undefined)
      await observeRestAuthorization('permission', async () => undefined)
      return new Response(null, { status: 503 })
    })
    await expect(handler(request())).resolves.toHaveProperty('status', 503)
    expect(record).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ operation: 'rest', outcome: 'success' }),
      expect.any(Array),
    )
  })

  it('does not count an unrelated downstream server error as an access failure', async () => {
    const handler = withRestResponsePolicy(
      async () => new Response(null, { status: 503 }),
    )
    await expect(handler(request())).resolves.toHaveProperty('status', 503)
    expect(record).not.toHaveBeenCalled()
  })
})
