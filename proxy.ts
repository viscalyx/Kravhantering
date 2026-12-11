import { type NextRequest, NextResponse } from 'next/server'
import createMiddleware from 'next-intl/middleware'
import { routing } from '@/i18n/routing'
import { recordSecurityEvent } from '@/lib/auth/audit'
import { assertSameOriginRequest, CsrfError } from '@/lib/auth/csrf'
import { observeLoginPageIngress } from '@/lib/auth/interactive-login-observation'
import { isReviewedProxyBypassPath } from '@/lib/auth/proxy-public-paths'
import {
  getSessionFromRequestWithDiagnostics,
  isSignedIn,
} from '@/lib/auth/session'
import {
  generatedOutputIngressStartedAtHeader,
  pageGeneratedOutputIngress,
  recordGeneratedOutputAdmissionFailure,
  restGeneratedOutputIngress,
} from '@/lib/generated-output/ingress'
import { applyRestResponsePolicy } from '@/lib/http/response-policy'
import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import {
  AccessAttempt,
  accessIngressStartedAtHeader,
  finishSessionCheck,
  originDenied,
  recordAccessDiagnostic,
  requiredSession,
  unavailableSession,
} from '@/lib/observability/access-observation'
import { isGovernanceOperation } from '@/lib/observability/governance-operations'
import { libraryReadSourceHeader } from '@/lib/observability/library-contract'
import {
  libraryServerRead,
  recordLibraryServerOutcome,
} from '@/lib/observability/library-observation'
import {
  applyRequestCorrelationHeaders,
  applyResponseCorrelationHeaders,
  type RequestCorrelationIds,
  resolveRequestCorrelationIds,
} from '@/lib/observability/request-ids'
import { createWriteAttempt } from '@/lib/observability/write-attempt'
import {
  getWriteIngressOperation,
  writeIngressStartedAtHeader,
} from '@/lib/observability/write-ingress'
import { USE_DEV_CSP, USE_INSECURE_COOKIE } from '@/lib/runtime/build-target'

const intlMiddleware = createMiddleware(routing)

// Locales are duplicated from `@/i18n/routing` so the locale-aware redirect
// below can run in the Edge runtime without pulling next-intl's React-flavoured
// navigation helpers (which fail to resolve under the Vitest Node runtime).
// Keep the two lists in sync.
const LOCALES = ['sv', 'en'] as const
const DEFAULT_LOCALE: (typeof LOCALES)[number] = 'sv'
const API_DOCS_SWAGGER_ROOT = '/api-docs/hsa-person-lookup/'

// The proxy owns identity and admission timing headers passed to handlers.
const STRIPPED_REQUEST_HEADERS = [
  'x-user-id',
  'x-user-roles',
  generatedOutputIngressStartedAtHeader,
]

function prepareProxyRequestHeaders(
  request: NextRequest,
  outputStartedAt?: number,
): Headers {
  const headers = new Headers(request.headers)
  for (const name of STRIPPED_REQUEST_HEADERS) {
    headers.delete(name)
  }
  if (outputStartedAt !== undefined) {
    headers.set(generatedOutputIngressStartedAtHeader, String(outputStartedAt))
  }
  return headers
}

// ZAP rule 10044 (Big Redirect Detected) flags 3xx responses with bodies
// larger than 1024 bytes. next-intl's middleware injects an HTML
// "redirecting…" stub for legacy clients that ignore the Location header.
// This app targets modern browsers, which always honor 3xx Location, so
// the body is unnecessary. Strip it while preserving every original
// header (Set-Cookie, Vary, x-middleware-*, etc.). Issue #110.
function stripRedirectBody(response: NextResponse): NextResponse {
  if (response.status < 300 || response.status >= 400) return response
  if (response.headers.get('location') === null) return response
  const stripped = new NextResponse(null, { status: response.status })
  // Copy every header from the original next-intl response so Set-Cookie,
  // Vary, x-middleware-* etc. survive the body strip. Skip Content-Type
  // (and Content-Length) because they describe the discarded body;
  // ensureRedirectContentType will set the canonical Content-Type.
  stripped.headers.delete('content-type')
  stripped.headers.delete('content-length')
  for (const [key, value] of response.headers) {
    const lower = key.toLowerCase()
    if (lower === 'content-type' || lower === 'content-length') continue
    // Set-Cookie may legitimately appear multiple times. The Headers
    // iterator yields each Set-Cookie value as a separate entry, so use
    // append to preserve every cookie instead of overwriting.
    if (lower === 'set-cookie') {
      stripped.headers.append(key, value)
      continue
    }
    stripped.headers.set(key, value)
  }
  return stripped
}

// ZAP rule 10019 (Content-Type Header Missing) flags 3xx responses that
// omit Content-Type. RFC 7231 allows empty redirect bodies, but strict
// scanners do not differentiate. Set a benign Content-Type on 3xx
// responses unless something else has already set one. Issue #111.
function ensureRedirectContentType(response: NextResponse): NextResponse {
  if (response.status < 300 || response.status >= 400) return response
  if (response.headers.get('content-type') !== null) return response
  response.headers.set('content-type', 'text/plain; charset=utf-8')
  return response
}

// ZAP rule 10010 (Cookie No HttpOnly Flag) flags the NEXT_LOCALE cookie
// emitted by next-intl, which omits HttpOnly by default and exposes no
// option to add it (`localeCookie` accepts only a Pick<> that excludes
// httpOnly). Re-set the cookie with HttpOnly so client JS cannot read it.
// The cookie is only consumed by next-intl's server-side locale detection.
// Issue #113.
function hardenLocaleCookie(response: NextResponse): NextResponse {
  const existing = response.cookies.get('NEXT_LOCALE')
  if (!existing) return response
  response.cookies.set({
    name: 'NEXT_LOCALE',
    value: existing.value,
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    secure: !USE_INSECURE_COOKIE,
  })
  return response
}

function ensureLocalePath(pathname: string): string {
  if (pathname.startsWith('/api/')) return pathname
  const first = pathname.split('/')[1]
  if (first && (LOCALES as readonly string[]).includes(first)) {
    return pathname
  }
  if (pathname === '/') return `/${DEFAULT_LOCALE}`
  return `/${DEFAULT_LOCALE}${pathname}`
}

function swedishRequirementRouteTargetPathname(
  pathname: string,
): string | null {
  // `/krav/...` is a supported Swedish production route for requirement and
  // requirement-version links. Page files live under `/requirements`, so map
  // the Swedish route to that implementation path while preserving subpaths.
  if (pathname === '/krav' || pathname.startsWith('/krav/')) {
    return pathname.replace(/^\/krav(?=\/|$)/, '/requirements')
  }

  const [, locale, resource] = pathname.split('/')
  if (
    typeof locale === 'string' &&
    resource === 'krav' &&
    (LOCALES as readonly string[]).includes(locale)
  ) {
    return pathname.replace(
      new RegExp(`^/${locale}/krav(?=/|$)`),
      `/${locale}/requirements`,
    )
  }

  return null
}

function redirectSwedishRequirementRouteToRequirements(
  request: NextRequest,
): NextResponse | null {
  const { pathname, search } = request.nextUrl
  const targetPathname = swedishRequirementRouteTargetPathname(pathname)
  if (targetPathname === null) return null

  const target = new URL(`${targetPathname}${search ?? ''}`, request.url)
  return ensureRedirectContentType(
    stripRedirectBody(NextResponse.redirect(target, { status: 307 })),
  )
}

function handleTrailingSlash(request: NextRequest): NextResponse | null {
  const { pathname } = request.nextUrl
  if (!pathname.endsWith('/') || pathname === '/') return null

  // Let the route handler create this redirect after next.config.ts headers
  // have been selected. Next.js's automatic redirect runs too early to retain
  // either the static security baseline or the API-documentation CSP.
  if (pathname === API_DOCS_SWAGGER_ROOT) {
    return NextResponse.next()
  }

  // skipTrailingSlashRedirect is global, so explicitly preserve Next.js's
  // default no-trailing-slash behavior for every other application path.
  const target = new URL(request.url)
  target.pathname = pathname.slice(0, -1)
  const response = NextResponse.redirect(target, { status: 308 })
  response.headers.set('Refresh', `0;url=${target.pathname}${target.search}`)
  return response
}

// Production CSP with per-request nonce for inline scripts.
//
// CSP is set here instead of next.config.ts headers() because the nonce must
// vary per request. Static headers would require 'unsafe-inline' which
// permits any injected script and disables CSP protection.
// See: https://nextjs.org/docs/app/building-your-application/configuring/content-security-policy
//
// style-src-attr requires 'unsafe-inline' due to Framer Motion runtime
// inline style attributes. style-src-elem is locked to 'self'.
function buildCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src-elem 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    'report-to csp',
  ].join('; ')
}

function buildDevCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'unsafe-eval'`,
    "style-src-elem 'self' 'unsafe-inline'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self' ws://localhost:* ws://0.0.0.0:* ws://127.0.0.1:* wss://localhost:* wss://0.0.0.0:* wss://127.0.0.1:*",
    "object-src 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
  ].join('; ')
}

function applyRequestHeaderOverrides(response: NextResponse, headers: Headers) {
  const overrideResponse = NextResponse.next({
    request: {
      headers,
    },
  })

  for (const [key, value] of overrideResponse.headers) {
    if (
      key === 'x-middleware-override-headers' ||
      key.startsWith('x-middleware-request-')
    ) {
      response.headers.set(key, value)
    }
  }
}

function isAllowedWithoutAuth(request: NextRequest): boolean {
  const pathname = request.nextUrl.pathname
  if (isReviewedProxyBypassPath(pathname)) return true
  if (pathname === '/auth/error') return true
  return isApiPath(pathname) && resolveRestPolicy(request).auth === 'public'
}

function wantsJsonResponse(request: NextRequest): boolean {
  const accept = request.headers.get('accept') ?? ''
  if (accept.includes('application/json')) return true
  return request.method !== 'GET' && request.method !== 'HEAD'
}

function isMcpPath(pathname: string): boolean {
  return pathname === '/api/mcp' || pathname.startsWith('/api/mcp/')
}

function isApiPath(pathname: string): boolean {
  return pathname === '/api' || pathname.startsWith('/api/')
}

const SUPPORTED_API_METHODS = new Set([
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
])
const SUPPORTED_API_METHOD_ALLOW = Array.from(SUPPORTED_API_METHODS).join(', ')

function rejectUnsupportedApiMethod(request: NextRequest): NextResponse | null {
  if (!isApiPath(request.nextUrl.pathname)) return null

  const method = request.method.toUpperCase()
  if (SUPPORTED_API_METHODS.has(method)) return null

  return NextResponse.json(
    {
      error: 'Method Not Allowed',
      detail: `HTTP method ${method} is not allowed for API routes.`,
    },
    { status: 405, headers: { Allow: SUPPORTED_API_METHOD_ALLOW } },
  )
}

function isMutatingMethod(method: string): boolean {
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase())
}

function enforceRestCsrf(request: NextRequest): NextResponse | null {
  const pathname = request.nextUrl.pathname
  if (!isApiPath(pathname) || isMcpPath(pathname)) return null
  if (resolveRestPolicy(request).csrf !== 'same-origin') return null

  try {
    assertSameOriginRequest(request)
    return null
  } catch (error) {
    if (error instanceof CsrfError) {
      return NextResponse.json(
        { error: 'Forbidden', detail: error.message },
        { status: error.status },
      )
    }
    throw error
  }
}

// Locale roots (`/sv`, `/en`) only exist to redirect to `/<locale>/requirements`.
// The original implementation lived in `app/[locale]/page.tsx` as a Server
// Component `redirect('/requirements')`, but Server-Component redirects emit a
// ~83 KB `__next_error__` HTML scaffold AFTER proxy runs, which trips ZAP
// rule 10044 (Big Redirect, body > 1024 bytes) on /sv and /en. Doing the
// redirect here keeps it inside the proxy response pipeline, so
// `stripRedirectBody` and `ensureRedirectContentType` can sanitize it. Issue
// #110.
function isLocaleRootPath(pathname: string): boolean {
  const trimmed =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname
  if (!trimmed.startsWith('/')) return false
  const segment = trimmed.slice(1)
  return (LOCALES as readonly string[]).includes(segment)
}

function redirectLocaleRootToRequirements(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl
  const locale = pathname.replace(/\/+$/, '').slice(1)
  const target = new URL(`/${locale}/requirements${search ?? ''}`, request.url)
  return ensureRedirectContentType(
    stripRedirectBody(NextResponse.redirect(target, { status: 307 })),
  )
}

async function enforceAuth(
  request: NextRequest,
  ids: RequestCorrelationIds,
  startedAt: number,
  governance: boolean,
): Promise<NextResponse | null> {
  const { pathname, search } = request.nextUrl

  // /api/mcp/* owns its optional enablement and Bearer validation at the
  // route boundary, before database acquisition.
  if (isMcpPath(pathname)) {
    return null
  }

  if (isAllowedWithoutAuth(request)) return null

  // Cookie-based session check for everything else.
  const attempt = new AccessAttempt('session', startedAt, !governance)
  const { session, rejected, reason } = await attempt
    .during('session_validation', () =>
      getSessionFromRequestWithDiagnostics(request, new Response()),
    )
    .catch(error => {
      attempt.finish(unavailableSession)
      recordAccessDiagnostic(request, 'session', unavailableSession, ids)
      throw error
    })
  if (isSignedIn(session)) {
    finishSessionCheck(attempt, 'valid')
    return null
  }

  finishSessionCheck(
    attempt,
    reason === 'access_token_expired'
      ? 'expired'
      : rejected
        ? 'invalid'
        : 'absent',
  )
  if (rejected) {
    const sessionExpired = reason === 'access_token_expired'
    recordSecurityEvent({
      event: sessionExpired ? 'auth.session.expired' : 'auth.session.rejected',
      outcome: 'failure',
      actor:
        sessionExpired && typeof session.sub === 'string'
          ? {
              source: 'oidc',
              sub: session.sub,
              ...(typeof session.hsaId === 'string'
                ? { hsaId: session.hsaId }
                : {}),
            }
          : { source: 'anonymous' },
      request,
      detail:
        sessionExpired && typeof session.accessTokenExpiresAt === 'number'
          ? { expiredAt: session.accessTokenExpiresAt }
          : { reason: reason ?? 'invalid_session_cookie' },
    })
  }

  if (isApiPath(pathname) || wantsJsonResponse(request)) {
    return NextResponse.json(
      { error: 'Unauthorized', detail: 'Sign in required.' },
      { status: 401 },
    )
  }

  const loginUrl = new URL('/api/auth/login', request.url)
  loginUrl.searchParams.set(
    'returnTo',
    `${ensureLocalePath(pathname)}${search ?? ''}`,
  )
  return ensureRedirectContentType(
    stripRedirectBody(NextResponse.redirect(loginUrl, { status: 302 })),
  )
}

function finalizeResponse(
  request: NextRequest,
  response: NextResponse,
  ids: RequestCorrelationIds,
): NextResponse {
  if (
    isApiPath(request.nextUrl.pathname) &&
    !isMcpPath(request.nextUrl.pathname)
  ) {
    applyRestResponsePolicy(request, response)
  }
  applyResponseCorrelationHeaders(response, ids)
  return response
}

async function applyPageHeaders(
  request: NextRequest,
  ids: RequestCorrelationIds,
  receivedAt: number,
  outputStartedAt?: number,
): Promise<NextResponse> {
  // The unlocalized root page (`app/page.tsx`) renders a client-side
  // <RootLocaleRedirect> that picks the locale from localStorage. Skip
  // next-intl's middleware here so it does not 307 `/` to `/<defaultLocale>`
  // before the root page can run.
  const response =
    request.nextUrl.pathname === '/' ||
    request.nextUrl.pathname === '/auth/error'
      ? NextResponse.next()
      : intlMiddleware(request)

  const nonceBytes = new Uint8Array(16)
  crypto.getRandomValues(nonceBytes)
  const nonce = btoa(String.fromCharCode(...nonceBytes)).replace(/=+$/, '')
  const csp = USE_DEV_CSP ? buildDevCsp(nonce) : buildCsp(nonce)
  const requestHeaders = prepareProxyRequestHeaders(request, outputStartedAt)
  await observeLoginPageIngress(
    request,
    requestHeaders,
    receivedAt,
    outputStartedAt !== undefined,
  )

  applyRequestCorrelationHeaders(requestHeaders, ids)
  requestHeaders.set('x-nonce', nonce)
  requestHeaders.set('content-security-policy', csp)
  applyRequestHeaderOverrides(response, requestHeaders)
  response.headers.set('Content-Security-Policy', csp)
  if (!USE_DEV_CSP)
    response.headers.set(
      'Reporting-Endpoints',
      'csp="/api/security/csp-reports"',
    )

  return ensureRedirectContentType(
    stripRedirectBody(hardenLocaleCookie(response)),
  )
}

function getLibraryReadOperation(request: NextRequest) {
  if (request.method !== 'GET' || !isApiPath(request.nextUrl.pathname)) return
  switch (resolveRestPolicy(request).template) {
    case '/api/requirements':
      return 'list' as const
    case '/api/requirements/[id]':
      return 'detail' as const
    case '/api/requirement-statuses':
      return request.headers.has(libraryReadSourceHeader)
        ? ('workflow' as const)
        : undefined
  }
}

export default async function proxy(request: NextRequest) {
  const receivedAt = performance.now()
  const startedAt = performance.timeOrigin + receivedAt
  const writeOperation = getWriteIngressOperation(request)
  const libraryRead = getLibraryReadOperation(request)
  const ids = resolveRequestCorrelationIds(request.headers)
  const deferTrailingSlashUntilAfterSecurity =
    isApiPath(request.nextUrl.pathname) && isMutatingMethod(request.method)

  if (!deferTrailingSlashUntilAfterSecurity) {
    const trailingSlashResponse = handleTrailingSlash(request)
    if (trailingSlashResponse) {
      return finalizeResponse(request, trailingSlashResponse, ids)
    }
  }

  const methodResponse = rejectUnsupportedApiMethod(request)
  if (methodResponse) return finalizeResponse(request, methodResponse, ids)

  const swedishRequirementRouteResponse =
    redirectSwedishRequirementRouteToRequirements(request)
  if (swedishRequirementRouteResponse) {
    return finalizeResponse(request, swedishRequirementRouteResponse, ids)
  }

  const policy =
    isApiPath(request.nextUrl.pathname) && !isMcpPath(request.nextUrl.pathname)
      ? resolveRestPolicy(request)
      : undefined
  const generatedOutput = policy
    ? restGeneratedOutputIngress(policy, request.nextUrl.searchParams)
    : pageGeneratedOutputIngress(
        request.method,
        ensureLocalePath(request.nextUrl.pathname).replace(/^\/[^/]+/, ''),
      )
  const knownOutput = generatedOutput === 'body' ? undefined : generatedOutput
  const outputStartedAt = generatedOutput ? startedAt : undefined
  const governance = isGovernanceOperation(writeOperation)
  const restAccess =
    !governance && policy?.auth === 'session' && policy.registered
  const logout =
    policy?.template === '/api/auth/logout' && request.method === 'POST'
  try {
    const signInRequired = await enforceAuth(
      request,
      ids,
      startedAt,
      governance,
    )
    const denied = signInRequired ?? enforceRestCsrf(request)
    if (denied && (restAccess || logout)) {
      new AccessAttempt(logout ? 'logout' : 'rest', startedAt).finish(
        signInRequired ? requiredSession : originDenied,
      )
    }
    if (denied) {
      const response = finalizeResponse(request, denied, ids)
      if (knownOutput)
        recordGeneratedOutputAdmissionFailure(
          knownOutput,
          ids,
          startedAt,
          response.status,
        )
      if (libraryRead) {
        recordLibraryServerOutcome(
          libraryServerRead(request, libraryRead),
          receivedAt,
          'rejected',
        )
      }

      if (writeOperation) {
        const attempt = createWriteAttempt(
          'rest',
          writeOperation,
          request,
          startedAt,
        )
        attempt.finish(response.status)
      }
      return response
    }
  } catch (error) {
    if (knownOutput)
      recordGeneratedOutputAdmissionFailure(knownOutput, ids, startedAt, 500)
    if (restAccess)
      new AccessAttempt('rest', startedAt).finish({
        ...unavailableSession,
        blocking: false,
      })
    if (libraryRead) {
      recordLibraryServerOutcome(
        libraryServerRead(request, libraryRead),
        receivedAt,
        'technical_error',
      )
    }
    if (!writeOperation) throw error
    const attempt = createWriteAttempt(
      'rest',
      writeOperation,
      request,
      startedAt,
    )
    const reference = attempt.reference(error, ids)
    const response = finalizeResponse(
      request,
      NextResponse.json(reference, { status: 500 }),
      ids,
    )
    attempt.finish(response.status)
    return response
  }

  if (deferTrailingSlashUntilAfterSecurity) {
    const trailingSlashResponse = handleTrailingSlash(request)
    if (trailingSlashResponse) {
      return finalizeResponse(request, trailingSlashResponse, ids)
    }
  }

  if (isLocaleRootPath(request.nextUrl.pathname)) {
    if (request.method === 'GET') {
      recordLibraryServerOutcome(
        {
          operation: 'navigation',
          source: request.headers.has('next-router-prefetch')
            ? 'prefetch'
            : 'requested',
          view: 'home',
        },
        receivedAt,
        'success',
      )
    }
    return finalizeResponse(
      request,
      redirectLocaleRootToRequirements(request),
      ids,
    )
  }

  if (isApiPath(request.nextUrl.pathname)) {
    const cleaned = prepareProxyRequestHeaders(request, outputStartedAt)
    cleaned.delete(accessIngressStartedAtHeader)
    if (restAccess || logout)
      cleaned.set(accessIngressStartedAtHeader, String(startedAt))
    cleaned.delete(writeIngressStartedAtHeader)
    cleaned.delete('x-kravhantering-library-started-at')
    if (libraryRead)
      cleaned.set('x-kravhantering-library-started-at', String(startedAt))
    if (writeOperation) {
      cleaned.set(writeIngressStartedAtHeader, String(startedAt))
    }
    applyRequestCorrelationHeaders(cleaned, ids)
    return finalizeResponse(
      request,
      NextResponse.next({ request: { headers: cleaned } }),
      ids,
    )
  }

  return finalizeResponse(
    request,
    await applyPageHeaders(request, ids, startedAt, outputStartedAt),
    ids,
  )
}

export const config = {
  // Keep matcher values literal so Next.js can statically analyze them.
  // Keep reviewed bypass paths aligned with `lib/auth/proxy-public-paths.ts`.
  matcher: [
    '/((?:.*)/)',
    '/api/:path*',
    '/((?!_next/static(?:/|$)|_next/image$|_next/webpack-hmr$|api-docs/hsa-person-lookup(?:/(?:favicon-16x16\\.png|favicon-32x32\\.png|hsa-person-lookup\\.yaml|index\\.html|swagger-initializer\\.js|swagger-ui-bundle\\.js|swagger-ui-override\\.css|swagger-ui\\.css))?$|build\\.json$|favicon\\.ico$|logo-small\\.png$|robots\\.txt$|sitemap\\.xml$|api(?:/|$)).*)',
  ],
}
