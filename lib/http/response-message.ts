import en from '@/messages/sql-failures.en.json'
import sv from '@/messages/sql-failures.sv.json'

function responseLocale(): 'sv' | 'en' {
  return typeof document !== 'undefined' &&
    document.documentElement.lang === 'sv'
    ? 'sv'
    : 'en'
}

function referencedFailureMessage(
  body: object,
  locale: 'sv' | 'en',
  response?: Response,
): string | null {
  const record = body as { code?: unknown; sqlFailure?: unknown }
  const failure =
    record.code === 'sql_failure' || record.code === 'write_failure'
      ? record
      : record.sqlFailure
  if (typeof failure !== 'object' || failure === null) return null
  const { code, correlationId, timestamp } = failure as {
    code?: unknown
    correlationId?: unknown
    timestamp?: unknown
  }
  if (code !== 'sql_failure' && code !== 'write_failure') return null
  const reference =
    correlationId ?? response?.headers?.get?.('x-correlation-id')
  if (
    typeof reference !== 'string' ||
    !/^[A-Za-z0-9._:@/-]{1,128}$/.test(reference) ||
    typeof timestamp !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(timestamp)
  ) {
    return null
  }
  const messages = locale === 'sv' ? sv : en
  const message =
    code === 'sql_failure' ? messages.sqlFailure : messages.writeFailure
  return message
    .replace('{reference}', reference)
    .replace('{timestamp}', timestamp)
}

export async function readSqlFailureMessage(
  response: Response,
  locale = responseLocale(),
): Promise<string | null> {
  if (typeof response.json !== 'function') return null
  const body: unknown = await response.json().catch(() => null)
  return body &&
    typeof body === 'object' &&
    (body as { code?: unknown }).code !== 'write_failure'
    ? referencedFailureMessage(body, locale, response)
    : null
}

/** Returns null when every response succeeded. A failure may have no SQL message. */
export async function readFailedResponseSqlMessages(
  responses: readonly Response[],
  locale = responseLocale(),
): Promise<{ sqlMessage: string | null } | null> {
  const failedResponses = responses.filter(response => !response.ok)
  if (failedResponses.length === 0) return null

  const messages = await Promise.all(
    failedResponses.map(response => readSqlFailureMessage(response, locale)),
  )
  return { sqlMessage: messages.filter(Boolean).join(' ') || null }
}

export function getResponseMessage(
  body: unknown,
  locale = responseLocale(),
  response?: Response,
): string | null {
  if (typeof body === 'string') {
    const trimmed = body.trim()
    return trimmed.length > 0 ? trimmed : null
  }

  if (body && typeof body === 'object') {
    const messageWithReference = referencedFailureMessage(
      body,
      locale,
      response,
    )
    if (messageWithReference) return messageWithReference
    const error = (body as { error?: unknown }).error
    if (typeof error === 'string' && error.trim().length > 0) {
      return error.trim()
    }

    const message = (body as { message?: unknown }).message
    if (typeof message === 'string' && message.trim().length > 0) {
      return message.trim()
    }
  }

  return null
}

export async function readResponseMessage(
  response: Response,
  locale = responseLocale(),
): Promise<string | null> {
  const contentType =
    response.headers?.get?.('content-type')?.toLowerCase() ?? ''

  if (contentType.includes('application/json')) {
    return getResponseMessage(
      await response.json().catch(() => null),
      locale,
      response,
    )
  }

  if (typeof response.text === 'function') {
    const text = (await response.text().catch(() => '')).trim()
    if (text.length > 0) {
      try {
        return getResponseMessage(JSON.parse(text), locale, response) ?? text
      } catch {
        return getResponseMessage(text, locale, response) ?? text
      }
    }
  }

  if (typeof response.json === 'function') {
    return getResponseMessage(
      await response.json().catch(() => null),
      locale,
      response,
    )
  }

  return null
}
