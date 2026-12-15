import { type NextRequest, NextResponse } from 'next/server'
import { recordSecurityEvent } from '@/lib/auth/audit'
import { getAuthConfig } from '@/lib/auth/config'
import { getOidcConfiguration, oidcClient } from '@/lib/auth/oidc'
import { getSession } from '@/lib/auth/session'
import { redactSensitiveText } from '@/lib/http/safe-errors'
import { secureLogoutMutationRoute } from '@/lib/http/secure-mutation-route'
import { recordAccessDiagnostic } from '@/lib/observability/access-observation'

export const dynamic = 'force-dynamic'

function createLocalRedirect(request: NextRequest, target: string) {
  return NextResponse.redirect(new URL(target, request.url), { status: 302 })
}

function createPostLogoutResponse(
  request: Request,
  target: string | URL,
): NextResponse {
  const url = target instanceof URL ? target : new URL(target, request.url)
  const accept = request.headers.get('accept')?.toLowerCase() ?? ''
  if (accept.includes('application/json')) {
    return NextResponse.json(
      { redirectTo: url.toString() },
      {
        status: 200,
      },
    )
  }
  return NextResponse.redirect(url, { status: 302 })
}

/**
 * GET /api/auth/logout — intentionally **non-destructive**.
 *
 * Only POST (which runs `assertSameOriginRequest`) is allowed to terminate
 * the session. A GET-driven logout would be CSRF-triggerable from any
 * cross-site `<a href>`, `<img src>`, or 302 redirect, letting a third
 * party silently sign users out as a denial-of-service. The GET handler
 * therefore just bounces to the post-logout redirect URI and never calls
 * `session.destroy()`.
 *
 * @see POST handler below for the CSRF-protected destructive path.
 */
export async function GET(request: NextRequest) {
  const cfg = getAuthConfig()
  return createLocalRedirect(request, cfg.postLogoutRedirectUri)
}

export const POST = secureLogoutMutationRoute(async (request, attempt) => {
  const cfg = getAuthConfig()

  const session = await getSession()
  const idTokenHint =
    typeof (session as { idToken?: string }).idToken === 'string'
      ? (session as { idToken: string }).idToken
      : undefined
  const sessionSub =
    typeof (session as { sub?: string }).sub === 'string'
      ? (session as { sub: string }).sub
      : undefined
  const sessionHsaId =
    typeof (session as { hsaId?: string }).hsaId === 'string'
      ? (session as { hsaId: string }).hsaId
      : undefined
  session.destroy()
  recordSecurityEvent({
    event: 'auth.logout',
    outcome: 'success',
    actor: sessionSub
      ? { source: 'oidc', sub: sessionSub, hsaId: sessionHsaId }
      : { source: 'anonymous' },
    request,
  })

  try {
    const endSessionUrl = await attempt.during('provider_logout', async () =>
      oidcClient.buildEndSessionUrl(await getOidcConfiguration(), {
        post_logout_redirect_uri: cfg.postLogoutRedirectUri,
        ...(idTokenHint ? { id_token_hint: idTokenHint } : {}),
      }),
    )
    attempt.finish({
      outcome: 'success',
      reason: 'logout_redirect_issued',
      stage: 'provider_logout',
    })
    return createPostLogoutResponse(request, endSessionUrl)
  } catch (error) {
    const result = {
      outcome: 'technical_error',
      reason: 'logout_handoff_failed',
      stage: 'provider_logout',
    } as const
    attempt.finish(result)
    recordAccessDiagnostic(request, 'logout', result)
    console.warn('OIDC end_session_endpoint discovery/build failed', {
      error: redactSensitiveText(
        error instanceof Error ? error.message : String(error),
      ),
      hasIdTokenHint: Boolean(idTokenHint),
      postLogoutRedirectUri: cfg.postLogoutRedirectUri,
    })
    // IdP did not advertise an end_session_endpoint — just bounce home.
    return createPostLogoutResponse(request, cfg.postLogoutRedirectUri)
  }
})
