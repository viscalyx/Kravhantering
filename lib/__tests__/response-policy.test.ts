import { describe, expect, it, vi } from 'vitest'
import {
  applyRestResponsePolicy,
  getRouteHandlerBrand,
  withRestResponsePolicy,
  withSqlFailureResponse,
} from '@/lib/http/response-policy'

// cSpell:ignore PROPFIND

describe('REST response policy', () => {
  it.each([
    ['GET', '/api/auth/me', 'no-store'],
    ['POST', '/api/ai/generate-requirement-import', 'no-cache'],
    ['GET', '/api/requirements', null],
    ['DELETE', '/api/requirements', null],
    ['POST', '/api/does-not-exist', 'no-store'],
    ['PROPFIND', '/api/auth/me', 'no-store'],
  ])('applies %s %s cache policy', (method, path, expected) => {
    const request = new Request(`http://localhost${path}`, { method })
    const response = new Response(null, {
      headers: { 'Cache-Control': 'private, max-age=60' },
    })

    const protectedResponse = applyRestResponsePolicy(request, response)

    expect(protectedResponse).toBe(response)
    expect(protectedResponse.headers.get('Cache-Control')).toBe(
      expected ?? 'private, max-age=60',
    )
  })

  it('maps a SQL read failure to the same reference and UTC time in protected diagnostics', async () => {
    const error = Object.assign(new Error('Private SQL driver detail'), {
      name: 'QueryFailedError',
      number: 208,
    })
    const handler = withSqlFailureResponse(() => {
      throw error
    })
    const request = new Request('https://example.test/api/requirement-types', {
      headers: { 'x-correlation-id': 'catalog-sql-reference' },
    })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const response = await handler(request)
      const body = await response.json()
      expect(response.status).toBe(500)
      expect(body).toMatchObject({
        code: 'sql_failure',
        correlationId: 'catalog-sql-reference',
        timestamp: expect.any(String),
      })
      expect(JSON.stringify(body)).not.toContain('Private SQL driver detail')
      expect(log).toHaveBeenCalledTimes(1)
      expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({
        event: 'sql.operation.failed',
        correlation_id: body.correlationId,
        timestamp: body.timestamp,
        operation: '/api/requirement-types',
        error: {
          sql: { number: 208 },
          message: 'Private SQL driver detail',
        },
      })
    } finally {
      log.mockRestore()
    }
  })

  it('preserves ordinary read responses and unexpected error handling', async () => {
    const request = new Request('https://example.test/api/requirement-types')
    const empty = Response.json({ types: [] })
    await expect(withSqlFailureResponse(() => empty)(request)).resolves.toBe(
      empty,
    )
    const error = new Error('Invalid request parsing state')
    const unexpected = withSqlFailureResponse(() => {
      throw error
    })
    await expect(unexpected(request)).rejects.toBe(error)
  })

  it('brands restrictive response wrappers observably', async () => {
    const handler = withRestResponsePolicy((_request: Request) =>
      Response.json({ authenticated: false }),
    )

    expect(getRouteHandlerBrand(handler)).toBe('response-policy')
    const response = await handler(new Request('http://localhost/api/auth/me'))
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })
})
