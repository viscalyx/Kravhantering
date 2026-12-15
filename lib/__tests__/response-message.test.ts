import { describe, expect, it, vi } from 'vitest'
import {
  getResponseMessage,
  readFailedResponseSqlMessages,
  readResponseMessage,
  readSqlFailureMessage,
} from '@/lib/http/response-message'

describe('readResponseMessage', () => {
  it.each(['sv', 'en'] as const)(
    'displays SQL references and safe recovery guidance in %s',
    async locale => {
      const result = await readResponseMessage(
        Response.json({
          code: 'sql_failure',
          correlationId: 'sql-test-reference',
          timestamp: '2026-11-16T12:00:00.000Z',
          error: 'unsafe server detail SELECT secret FROM sessions',
        }),
        locale,
      )
      expect(result).toContain('sql-test-reference')
      expect(result).toContain('sql_failure')
      expect(result).toContain('2026-11-16T12:00:00.000Z')
      expect(result).toContain(
        locale === 'sv' ? 'Kontrollera sparat tillstånd' : 'Check saved state',
      )
      expect(result).toBe(
        locale === 'sv'
          ? 'Databasåtgärden kunde inte bekräftas. Kontrollera sparat tillstånd innan du upprepar åtgärden. Referens: sql-test-reference. Kod: sql_failure. Tidpunkt: 2026-11-16T12:00:00.000Z.'
          : 'The database operation could not be confirmed. Check saved state before repeating the operation. Reference: sql-test-reference. Code: sql_failure. Timestamp: 2026-11-16T12:00:00.000Z.',
      )
      expect(result).not.toMatch(/SELECT|secret/)
    },
  )
  it.each(['sv', 'en'] as const)(
    'displays non-SQL save failure references and UTC time in %s',
    async locale => {
      const result = await readResponseMessage(
        Response.json({
          code: 'write_failure',
          correlationId: 'write-test-reference',
          timestamp: '2026-11-16T12:00:00.000Z',
          error: 'Internal rendering detail',
        }),
        locale,
      )
      expect(result).toContain(
        locale === 'sv' ? 'Kontrollera sparat tillstånd' : 'Check saved state',
      )
      expect(result).toContain('write-test-reference')
      expect(result).toContain('write_failure')
      expect(result).toContain('2026-11-16T12:00:00.000Z')
      expect(result).not.toContain('Internal rendering detail')
    },
  )

  it('formats an already parsed stream or JSON SQL failure using the same contract', () => {
    const result = getResponseMessage(
      {
        code: 'sql_failure',
        correlationId: 'stream-reference',
        timestamp: '2026-11-17T12:00:00.000Z',
        message: 'SELECT private FROM secret',
      },
      'sv',
    )
    expect(result).toContain('stream-reference')
    expect(result).toContain('sql_failure')
    expect(result).toContain('Kontrollera sparat tillstånd')
    expect(result).not.toContain('SELECT')
  })

  it('retains the SQL reference nested in an operation-specific service-unavailable response', async () => {
    const body = {
      code: 'service_unavailable',
      error: 'Service unavailable',
      retryAfterSeconds: 5,
      sqlFailure: {
        code: 'sql_failure',
        correlationId: 'quota-reference',
        timestamp: '2026-11-17T12:00:00.000Z',
        error: 'Internal database text',
      },
    }
    expect(getResponseMessage(body, 'en')).toContain('quota-reference')
    expect(
      await readResponseMessage(
        Response.json(body, { status: 503, headers: { 'Retry-After': '5' } }),
        'en',
      ),
    ).toContain('quota-reference')
    expect(
      getResponseMessage(
        { ...body, sqlFailure: { code: 'sql_failure' } },
        'en',
      ),
    ).toBe('Service unavailable')
  })

  it('reads trimmed API error and message fields from JSON responses', async () => {
    await expect(
      readResponseMessage(
        Response.json({ error: '  Request failed  ', message: 'ignored' }),
      ),
    ).resolves.toBe('Request failed')
    await expect(
      readResponseMessage(Response.json({ message: '  Try again  ' })),
    ).resolves.toBe('Try again')
  })

  it('reads JSON strings and ignores empty or unsupported JSON bodies', async () => {
    await expect(
      readResponseMessage(Response.json('  failed  ')),
    ).resolves.toBe('failed')
    await expect(readResponseMessage(Response.json('   '))).resolves.toBeNull()
    await expect(
      readResponseMessage(Response.json({ error: 400, message: null })),
    ).resolves.toBeNull()
  })

  it('extracts structured messages from text responses before using raw text', async () => {
    await expect(
      readResponseMessage(
        new Response('{"message":"  Text response failed  "}', {
          headers: { 'Content-Type': 'text/plain' },
        }),
      ),
    ).resolves.toBe('Text response failed')
    await expect(
      readResponseMessage(
        new Response('  Gateway unavailable  ', {
          headers: { 'Content-Type': 'text/plain' },
        }),
      ),
    ).resolves.toBe('Gateway unavailable')
  })

  it('returns null for empty or malformed JSON response bodies', async () => {
    await expect(
      readResponseMessage(
        new Response('{', {
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    ).resolves.toBeNull()
    await expect(readResponseMessage(new Response('   '))).resolves.toBeNull()
  })

  it('falls back to a JSON reader when a response has no text reader', async () => {
    const response = {
      headers: new Headers(),
      json: vi.fn().mockResolvedValue({ error: 'Fallback error' }),
    } as unknown as Response

    await expect(readResponseMessage(response)).resolves.toBe('Fallback error')
  })

  it('returns null when response readers reject or are unavailable', async () => {
    const rejectingResponse = {
      headers: new Headers(),
      json: vi.fn().mockRejectedValue(new Error('body unavailable')),
      text: vi.fn().mockRejectedValue(new Error('body unavailable')),
    } as unknown as Response
    const unavailableResponse = {
      headers: new Headers(),
    } as unknown as Response

    await expect(readResponseMessage(rejectingResponse)).resolves.toBeNull()
    await expect(readResponseMessage(unavailableResponse)).resolves.toBeNull()
  })
})

describe('readSqlFailureMessage', () => {
  it('prefers the nested SQL reference and preserves the caller fallback for other errors', async () => {
    const timestamp = '2026-12-10T12:00:00.000Z'
    const message = await readSqlFailureMessage(
      Response.json(
        {
          code: 'service_unavailable',
          sqlFailure: {
            code: 'sql_failure',
            timestamp,
            error: 'private SQL diagnostic',
          },
        },
        {
          status: 503,
          headers: { 'x-correlation-id': 'nested-sql-reference' },
        },
      ),
      'en',
    )
    expect(message).toContain(timestamp)
    expect(message).toContain('nested-sql-reference')
    expect(message).not.toContain('private SQL diagnostic')
    await expect(
      readSqlFailureMessage(Response.json({ error: 'Fallback detail' })),
    ).resolves.toBeNull()
    await expect(
      readSqlFailureMessage(new Response('Non-JSON error')),
    ).resolves.toBeNull()
  })
})

describe('readFailedResponseSqlMessages', () => {
  it('joins localized SQL references in response order and keeps raw errors private', async () => {
    const first = Response.json(
      {
        code: 'sql_failure',
        correlationId: 'first-reference',
        timestamp: '2026-12-10T11:00:00.000Z',
      },
      { status: 500 },
    )
    const raw = new Response('Restricted database detail', { status: 502 })
    const second = Response.json(
      {
        code: 'sql_failure',
        correlationId: 'second-reference',
        timestamp: '2026-12-10T12:00:00.000Z',
      },
      { status: 500 },
    )
    const successful = Response.json({ items: [] })
    const failures = [first, raw, second]
    const jsonReaders = failures.map(response => vi.spyOn(response, 'json'))
    const rawTextReader = vi.spyOn(raw, 'text')

    const failure = await readFailedResponseSqlMessages(
      [first, raw, successful, second],
      'sv',
    )

    const guidance =
      'Databasåtgärden kunde inte bekräftas. Kontrollera sparat tillstånd innan du upprepar åtgärden.'
    expect(failure?.sqlMessage).toBe(
      `${guidance} Referens: first-reference. Kod: sql_failure. Tidpunkt: 2026-12-10T11:00:00.000Z. ` +
        `${guidance} Referens: second-reference. Kod: sql_failure. Tidpunkt: 2026-12-10T12:00:00.000Z.`,
    )
    expect(failure?.sqlMessage).not.toContain('Restricted database detail')
    for (const reader of jsonReaders) expect(reader).toHaveBeenCalledOnce()
    expect(rawTextReader).not.toHaveBeenCalled()
    await expect(successful.json()).resolves.toEqual({ items: [] })
  })

  it('distinguishes successful responses from failures that need a caller fallback', async () => {
    const successful = Response.json([])
    const failed = Response.json({ error: 'Internal detail' }, { status: 500 })

    await expect(
      readFailedResponseSqlMessages([successful]),
    ).resolves.toBeNull()
    await expect(readFailedResponseSqlMessages([failed])).resolves.toEqual({
      sqlMessage: null,
    })
  })
})
