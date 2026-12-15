import { NextResponse } from 'next/server'
import {
  getSessionFromRequestWithDiagnostics,
  isSignedIn,
} from '@/lib/auth/session'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  AccessAttempt,
  finishSessionCheck,
  recordAccessDiagnostic,
  unavailableSession,
} from '@/lib/observability/access-observation'

export const dynamic = 'force-dynamic'

/**
 * Returns the current signed-in user's identity for the UI to render.
 *
 *   { authenticated: false }
 *   { authenticated: true, sub, hsaId, givenName, familyName, name, email?,
 *     roles, expiresAt }
 *
 * `email` is omitted when the IdP did not assert `email_verified === true`.
 * Never returns the raw id/access tokens.
 */
async function getHandler(request: Request) {
  const attempt = new AccessAttempt('session')
  const { session, reason, rejected } = await attempt
    .during('session_validation', () =>
      getSessionFromRequestWithDiagnostics(request, new Response()),
    )
    .catch(error => {
      attempt.finish(unavailableSession)
      recordAccessDiagnostic(request, 'session', unavailableSession)
      throw error
    })
  if (!isSignedIn(session)) {
    finishSessionCheck(
      attempt,
      reason === 'access_token_expired'
        ? 'expired'
        : rejected
          ? 'invalid'
          : 'absent',
    )
    return NextResponse.json({ authenticated: false }, { status: 200 })
  }

  finishSessionCheck(attempt, 'valid')
  return NextResponse.json(
    {
      authenticated: true,
      sub: session.sub,
      hsaId: session.hsaId,
      givenName: session.givenName,
      familyName: session.familyName,
      name: session.name,
      email: session.email,
      roles: session.roles ?? [],
      expiresAt: session.accessTokenExpiresAt,
    },
    {
      status: 200,
    },
  )
}

export const GET = withRestResponsePolicy(getHandler)
