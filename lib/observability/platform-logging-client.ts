import { URL } from 'node:url'

export async function requestPlatformLogging(
  path: string,
  method = 'GET',
  body?: unknown,
  token = process.env.PLATFORM_LOG_OPERATOR_TOKEN,
  expectedNotFoundError?: string,
): Promise<{ data: unknown; status: number }> {
  try {
    const configured = process.env.PLATFORM_LOG_URL
    if (!token || !configured)
      return { data: { error: 'logging_unavailable' }, status: 503 }
    const base = new URL(configured)
    if (
      base.username ||
      base.password ||
      (base.protocol !== 'https:' &&
        !(
          base.protocol === 'http:' &&
          ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)
        ))
    ) {
      return { data: { error: 'logging_unavailable' }, status: 503 }
    }
    const response = await fetch(new URL(path, base), {
      method,
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return { data: await response.json(), status: 200 }
    if (response.status === 404 && expectedNotFoundError) {
      const problem: unknown = await response.json()
      if (
        !problem ||
        typeof problem !== 'object' ||
        !('error' in problem) ||
        problem.error !== expectedNotFoundError
      )
        return { data: { error: 'logging_unavailable' }, status: 503 }
    }
    if ([400, 403, 404, 409].includes(response.status)) {
      return {
        data: { error: 'logging_request_rejected' },
        status: response.status,
      }
    }
  } catch {
    // Platform transport diagnostics may include protected configuration.
  }
  return { data: { error: 'logging_unavailable' }, status: 503 }
}
