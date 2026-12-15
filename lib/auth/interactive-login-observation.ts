import { createHash, randomUUID, timingSafeEqual } from 'node:crypto'
import { sealData, unsealData } from 'iron-session'
import { headers } from 'next/headers'
import { after, type NextRequest, type NextResponse } from 'next/server'
import { getAuthConfig } from '@/lib/auth/config'
import { LOGIN_STATE_TTL_SECONDS } from '@/lib/auth/login-state'
import {
  hasLoginRecorder,
  type LoginOutcome,
  markLoginObservationLoss,
  recordLoginObservation,
} from '@/lib/observability/interactive-login'
import {
  advanceLoginObservation,
  type LoginObservationKey,
  type PendingLoginSample,
} from '@/lib/observability/interactive-login-store'
import type { RequirementDetailResponse } from '@/lib/requirements/types'
import { USE_INSECURE_COOKIE } from '@/lib/runtime/build-target'

type FirstAccessOutcome = 'allowed' | 'denied' | 'technical_error'
type DecideFirstAccess = (outcome: FirstAccessOutcome) => void

interface AccessMarker {
  expiresAt: number
  key: LoginObservationKey
  sample: PendingLoginSample
  target: string
  targetQuery?: string
}

const validityMs = LOGIN_STATE_TTL_SECONDS * 1000
const markerHeader = 'x-kravhantering-login-access'
const pathHeader = 'x-kravhantering-login-access-path'
const ingressHeader = 'x-kravhantering-login-access-start'

const runtime = globalThis as typeof globalThis & {
  kravLoginTasks?: number
}

const sessionOnlyPages = new Set([
  '/requirements',
  '/requirements/new',
  '/requirements/stewardship',
  '/requirements/stewardship/workspaces/norms',
  '/requirements/stewardship/workspaces/packages',
  '/requirements/stewardship/workspaces/questions',
  '/requirements/stewardship/workspaces/information-requests',
  '/specifications',
  '/specifications/implementation-types',
  '/specifications/lifecycle-statuses',
  '/specifications/governance-object-types',
  '/privacy',
  '/priority-levels',
  '/quality-characteristics',
  '/requirement-areas',
  '/requirement-categories',
  '/requirement-statuses',
  '/requirement-types',
  '/specification-item-statuses',
])

function enqueue(work: () => Promise<void>): void {
  if ((runtime.kravLoginTasks ?? 0) >= 16) {
    markLoginObservationLoss()
    return
  }
  runtime.kravLoginTasks = (runtime.kravLoginTasks ?? 0) + 1
  try {
    after(async () => {
      try {
        await work()
      } catch {
        markLoginObservationLoss()
      } finally {
        runtime.kravLoginTasks = (runtime.kravLoginTasks ?? 1) - 1
      }
    })
  } catch {
    runtime.kravLoginTasks = (runtime.kravLoginTasks ?? 1) - 1
    markLoginObservationLoss()
  }
}

export function beginLoginObservation(
  startedAt: number,
): (LoginObservationKey & { id: ReturnType<typeof randomUUID> }) | undefined {
  if (!hasLoginRecorder()) return undefined
  try {
    return { id: randomUUID(), startedAt, statePreparedAt: Date.now() }
  } catch {
    markLoginObservationLoss()
    return undefined
  }
}

export function observeLoginRedirect(
  key: LoginObservationKey | undefined,
): void {
  if (!key) return
  const redirectedAt = Date.now()
  enqueue(async () => {
    await advanceLoginObservation(
      key,
      'redirected',
      key.statePreparedAt + validityMs,
      { startedAt: key.startedAt },
      redirectedAt,
    )
  })
}

export function recordLoginRequestFailure(startedAt: number): void {
  recordLoginObservation({
    outcome: 'technical_error',
    loginMs: Date.now() - startedAt,
  })
}

export function isBoundLoginCallback(
  key: LoginObservationKey | undefined,
  expectedState: string,
  receivedState: string | undefined,
  expectedIssuer: string,
  receivedIssuer: string | undefined,
  callbackAt: number,
): key is LoginObservationKey {
  if (
    !hasLoginRecorder() ||
    !key ||
    !receivedState ||
    (receivedIssuer !== undefined && receivedIssuer !== expectedIssuer) ||
    callbackAt < key.statePreparedAt ||
    callbackAt > key.statePreparedAt + validityMs
  ) {
    return false
  }
  const expected = Buffer.from(expectedState)
  const received = Buffer.from(receivedState)
  return (
    expected.byteLength === received.byteLength &&
    timingSafeEqual(expected, received)
  )
}

export function loginCallbackSample(
  key: LoginObservationKey,
  callbackAt: number,
  exchangeMs?: number,
): PendingLoginSample {
  return {
    startedAt: key.startedAt,
    validatedCallbackAt: callbackAt,
    callbackMs: Date.now() - callbackAt,
    exchangeMs,
  }
}

function finish(
  key: LoginObservationKey,
  expiresAt: number,
  outcome: LoginOutcome,
  sample: PendingLoginSample,
) {
  enqueue(async () => {
    await advanceLoginObservation(key, 'terminal', expiresAt, {
      ...sample,
      outcome,
    })
  })
}

export function observeUnvalidatedLoginCallbackFailure(
  key: LoginObservationKey | undefined,
  callbackAt: number,
  outcome: 'provider_rejected' | 'technical_error',
  exchangeMs?: number,
): void {
  if (!key) return
  // The transport duration requires the validated authorization response.
  const { validatedCallbackAt: _, ...sample } = loginCallbackSample(
    key,
    callbackAt,
    exchangeMs,
  )
  finish(key, key.statePreparedAt + validityMs, outcome, sample)
}

export function observeValidatedLoginCallbackFailure(
  key: LoginObservationKey | undefined,
  callbackAt: number,
  exchangeMs: number,
): void {
  if (!key) return
  finish(
    key,
    key.statePreparedAt + validityMs,
    'technical_error',
    loginCallbackSample(key, callbackAt, exchangeMs),
  )
}

function markerCookie() {
  const config = getAuthConfig()
  return {
    name: `${config.cookieName}_login_access`,
    password: config.cookiePassword,
  }
}

export async function observeLoginSessionSaved(
  response: NextResponse,
  key: LoginObservationKey | undefined,
  target: string,
  sample: PendingLoginSample,
): Promise<void> {
  if (!key) return
  const expiresAt = Date.now() + validityMs
  enqueue(async () => {
    await advanceLoginObservation(key, 'session_saved', expiresAt, sample)
  })
  try {
    const cookie = markerCookie()
    const marker: AccessMarker = {
      key,
      expiresAt,
      sample,
      target: targetPath(target),
      targetQuery: queryFingerprint(new URL(target, 'http://localhost').search),
    }
    const value = await sealData(marker, {
      password: cookie.password,
      ttl: LOGIN_STATE_TTL_SECONDS,
    })
    response.cookies.set(cookie.name, value, {
      httpOnly: true,
      maxAge: LOGIN_STATE_TTL_SECONDS,
      path: '/',
      sameSite: 'lax',
      secure: !USE_INSECURE_COOKIE,
    })
  } catch {
    markLoginObservationLoss()
  }
}

function targetPath(path: string): string {
  const pathname = new URL(path, 'http://localhost').pathname
    .replace(/\/$/, '')
    .replace(/^\/(sv|en)\/krav(?=\/|$)/, '/$1/requirements')
  if (pathname === '') return '/'
  if (/^\/(sv|en)$/.test(pathname)) return `${pathname}/requirements`
  return pathname
    .replace(/\/norm-references$/, '/requirements/stewardship')
    .replace(/\/requirement-packages$/, '/requirements/stewardship')
}

function isMarkerTarget(marker: AccessMarker, path: string): boolean {
  return (
    marker.target === path ||
    (marker.target === '/' && /^\/(sv|en)\/requirements$/.test(path))
  )
}

function queryFingerprint(search: string): string | undefined {
  return search
    ? createHash('sha256').update(search).digest('base64url')
    : undefined
}

type SpecificationAccessTarget =
  | { kind: 'bound' }
  | { kind: 'code'; code: string }

type LoginSpecificationAccess = SpecificationAccessTarget & {
  decide: DecideFirstAccess
}

function specificationAccessTarget(
  marker: AccessMarker,
  path: string,
): SpecificationAccessTarget | undefined {
  if (isMarkerTarget(marker, path)) return { kind: 'bound' }

  const canonical = path.match(/^\/(sv|en)\/specifications\/([1-9]\d*)$/)
  const target = marker.target.match(/^\/(sv|en)\/specifications\/([^/]+)$/)
  if (!canonical || !target || target[1] !== canonical[1]) return undefined

  try {
    const alias = decodeURIComponent(target[2])
    if (sessionOnlyPages.has(`/specifications/${alias}`)) return undefined
    if (/^\d+$/.test(alias)) {
      return alias.replace(/^0+/, '') === canonical[2]
        ? { kind: 'bound' }
        : undefined
    }
    return { kind: 'code', code: alias }
  } catch {
    return undefined
  }
}

async function readMarker(
  value: string | undefined,
): Promise<AccessMarker | undefined> {
  if (!value || !hasLoginRecorder()) return undefined
  try {
    const marker = await unsealData<AccessMarker>(value, {
      password: markerCookie().password,
      ttl: LOGIN_STATE_TTL_SECONDS,
    })
    if (!marker.key || marker.expiresAt < Date.now()) {
      return undefined
    }
    return marker
  } catch {
    return undefined
  }
}

function completeAccess(
  marker: AccessMarker | undefined,
  outcome: FirstAccessOutcome,
  receivedAt: number,
) {
  if (!marker) return
  const now = Date.now()
  finish(marker.key, marker.expiresAt, outcome, {
    ...marker.sample,
    accessMs: Math.max(0, now - receivedAt),
    ...(outcome === 'technical_error'
      ? {}
      : { durationMs: now - marker.key.startedAt }),
  })
}

export async function observeLoginPageIngress(
  request: NextRequest,
  forwarded: Headers,
  receivedAt: number,
  report = false,
): Promise<void> {
  forwarded.delete(markerHeader)
  forwarded.delete(pathHeader)
  forwarded.delete(ingressHeader)
  if (
    !hasLoginRecorder() ||
    request.method !== 'GET' ||
    request.headers.has('next-router-prefetch') ||
    request.headers.has('rsc') ||
    request.headers.get('purpose') === 'prefetch'
  ) {
    return
  }
  try {
    const value = request.cookies.get(markerCookie().name)?.value
    const actualPath = request.nextUrl.pathname.replace(/\/$/, '')
    const marker = await readMarker(value)
    if (!marker || !value) return
    const page = actualPath.replace(/^\/(sv|en)/, '')
    const bound = isMarkerTarget(marker, actualPath)
    if (report) {
      if (
        !bound ||
        marker.targetQuery !== queryFingerprint(request.nextUrl.search)
      )
        return
    } else if (bound && sessionOnlyPages.has(page)) {
      completeAccess(marker, 'allowed', receivedAt)
      return
    } else if (
      !(bound && (page === '/admin' || page.startsWith('/admin/'))) &&
      !(
        page.startsWith('/specifications/') &&
        specificationAccessTarget(marker, actualPath)
      )
    ) {
      return
    }
    forwarded.set(markerHeader, value)
    forwarded.set(pathHeader, actualPath)
    forwarded.set(ingressHeader, String(receivedAt))
  } catch {
    // These headers annotate only a successfully authenticated navigation.
  }
}

async function readForwardedPageAccess() {
  if (!hasLoginRecorder()) return undefined
  try {
    const request = await headers()
    const path = request.get(pathHeader)
    if (!path) return undefined
    const marker = await readMarker(request.get(markerHeader) ?? undefined)
    if (!marker) return undefined
    const receivedAt = Number(request.get(ingressHeader))
    return {
      path,
      marker,
      decide: (outcome: FirstAccessOutcome) =>
        completeAccess(marker, outcome, receivedAt),
    }
  } catch {
    return undefined
  }
}

export async function readLoginPageDecision(): Promise<
  DecideFirstAccess | undefined
> {
  const access = await readForwardedPageAccess()
  if (access && isMarkerTarget(access.marker, access.path)) return access.decide
}

export async function readLoginSpecificationAccess(): Promise<
  LoginSpecificationAccess | undefined
> {
  const access = await readForwardedPageAccess()
  if (!access) return undefined
  const target = specificationAccessTarget(access.marker, access.path)
  if (target) return { ...target, decide: access.decide }
}

export async function observeLoginRequirementDecision(
  request: NextRequest,
  response: Response,
  receivedAt: number,
): Promise<void> {
  if (!hasLoginRecorder()) return
  try {
    const referer = new URL(request.headers.get('referer') ?? '')
    if (referer.origin !== new URL(getAuthConfig().redirectUri).origin) return
    const path = targetPath(referer.pathname)
    const match = path.match(/^\/(sv|en)\/requirements\/([^/]+)(?:\/([^/]+))?$/)
    if (!match || match[2] === 'new' || match[2] === 'stewardship') return
    const [, , requirement, detail] = match
    if (request.nextUrl.pathname !== `/api/requirements/${requirement}`) return
    const marker = await readMarker(
      request.cookies.get(markerCookie().name)?.value,
    )
    if (!marker || !isMarkerTarget(marker, path)) return
    if (response.ok) {
      if (!detail) {
        completeAccess(marker, 'allowed', receivedAt)
        return
      }
      const snapshot = (await response
        .clone()
        .json()) as RequirementDetailResponse
      if (detail === 'edit') {
        completeAccess(
          marker,
          snapshot.permissions.canEdit ? 'allowed' : 'denied',
          receivedAt,
        )
        return
      }
      const expectedVersionId = referer.searchParams.get('versionId')
      if (
        snapshot.versions.some(
          version =>
            version.versionNumber === Number(detail) &&
            (expectedVersionId === null ||
              version.id === Number(expectedVersionId)),
        )
      ) {
        completeAccess(marker, 'allowed', receivedAt)
      } else if (!snapshot.permissions.canViewHistory) {
        completeAccess(marker, 'denied', receivedAt)
      }
    } else if (response.status === 401 || response.status === 403) {
      completeAccess(marker, 'denied', receivedAt)
    } else if (response.status >= 500) {
      completeAccess(marker, 'technical_error', receivedAt)
    }
  } catch {
    // Missing browser context leaves the attempt without a confirmed decision.
  }
}
