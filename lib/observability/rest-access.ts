import { AsyncLocalStorage } from 'node:async_hooks'
import { CsrfError } from '@/lib/auth/csrf'
import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import {
  AccessAttempt,
  type AccessResult,
  originDenied,
  readAccessIngressStart,
  recordAccessDiagnostic,
  requiredSession,
  unavailableSession,
} from './access-observation'
import { getGovernanceOperation } from './governance-operations'

const runtime = globalThis as typeof globalThis & {
  kravRestAccess?: AsyncLocalStorage<RestAccessAttempt>
}
runtime.kravRestAccess ??= new AsyncLocalStorage()
const restAccess = runtime.kravRestAccess

const permissionGranted = {
  outcome: 'success',
  reason: 'permission_granted',
  stage: 'permission',
} as const
const permissionDenied = {
  outcome: 'rejected',
  reason: 'permission_denied',
  stage: 'permission',
} as const
const unavailablePermission = {
  blocking: true,
  outcome: 'technical_error',
  reason: 'permission_unavailable',
  stage: 'permission',
} as const

type RestAccessAttempt = {
  attempt: AccessAttempt
  allowed: boolean
  result?: AccessResult
}

export async function observeRestAuthorization<T>(
  stage: 'permission' | 'session_validation',
  run: () => Promise<T>,
): Promise<T> {
  const current = restAccess.getStore()
  if (!current) return run()
  try {
    const value = await current.attempt.during(stage, run)
    if (current.result?.stage === stage) current.result = undefined
    if (stage === 'permission') current.allowed = true
    return value
  } catch (error) {
    if (error instanceof CsrfError) {
      current.result = originDenied
    } else if (isRequirementsServiceError(error) && error.status < 500) {
      if (error.status === 401) current.result = requiredSession
      if (error.status === 403) current.result = permissionDenied
    } else {
      current.result =
        stage === 'session_validation'
          ? unavailableSession
          : unavailablePermission
    }
    throw error
  }
}

export async function observeRestAccess(
  request: Request,
  run: () => Promise<Response>,
): Promise<Response> {
  const policy = resolveRestPolicy(request)
  if (policy.auth !== 'session' || !policy.registered || restAccess.getStore())
    return run()

  const current: RestAccessAttempt = {
    allowed: false,
    attempt: new AccessAttempt(
      'rest',
      readAccessIngressStart(request),
      !getGovernanceOperation(request, policy),
    ),
  }
  function finish(result: AccessResult | undefined) {
    if (!result) return
    current.attempt.finish(result)
    if (result === permissionDenied || result.blocking) {
      recordAccessDiagnostic(request, 'rest', result)
    }
  }

  try {
    const response = await restAccess.run(current, run)
    if (response.status === 401) {
      finish(requiredSession)
    } else if (response.status === 403) {
      finish(current.result === originDenied ? originDenied : permissionDenied)
    } else if (response.status >= 500 && current.result?.blocking) {
      finish(current.result)
    } else if (current.allowed || response.ok) {
      finish(permissionGranted)
    }
    return response
  } catch (error) {
    finish(current.result)
    throw error
  }
}
