import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import { getAdministrationRestOperation } from './administration-operations'
import { getGovernanceOperation } from './governance-operations'
import { importOperations } from './import-operations'
import {
  requirementWriteOperations,
  unclassifiedTransitionOperation,
} from './requirement-write-operations'
import { getReviewRestOperation } from './review-operations'
import { getSpecificationRestOperation } from './specification-operations'
import { getStewardshipRestOperation } from './stewardship-operations'
import {
  createWriteAttempt,
  getWriteAttempt,
  observeWriteAttempt,
  type WriteOperation,
} from './write-attempt'

export const specificationSaveOperation = 'specification.save_metadata'
export const writeIngressStartedAtHeader = 'x-kravhantering-write-started-at'

export function getWriteIngressOperation(
  request: Pick<Request, 'method' | 'url'>,
): WriteOperation | undefined {
  const { method } = request
  if (
    method !== 'HEAD' &&
    method !== 'GET' &&
    method !== 'POST' &&
    method !== 'PUT' &&
    method !== 'PATCH' &&
    method !== 'DELETE'
  )
    return undefined
  if (new URL(request.url).pathname.endsWith('/')) return undefined

  const policy = resolveRestPolicy(request)
  const governance = getGovernanceOperation(request, policy)
  if (governance) return governance
  const reviewOperation = getReviewRestOperation(request, policy)
  if (reviewOperation) return reviewOperation
  const stewardshipOperation = getStewardshipRestOperation(request, policy)
  if (stewardshipOperation) return stewardshipOperation
  const administrationOperation = getAdministrationRestOperation(
    request,
    policy,
  )
  if (administrationOperation) return administrationOperation
  const { template } = policy
  if (method === 'POST' && template === '/api/requirement-transitions/[id]') {
    return unclassifiedTransitionOperation
  }
  if (method === 'POST') {
    switch (template) {
      case '/api/requirements/import/preview':
        return importOperations.library.preview
      case '/api/requirements/import/execute':
        return importOperations.library.execute
      case '/api/specification-local-requirements/import/preview':
      case '/api/requirements-specifications/[id]/local-requirements/import/preview':
        return importOperations.specification.preview
      case '/api/specification-local-requirements/import/execute':
      case '/api/requirements-specifications/[id]/local-requirements/import/execute':
        return importOperations.specification.execute
      case '/api/requirements':
        return requirementWriteOperations.create
      case '/api/requirements/[id]/delete-draft':
        return requirementWriteOperations.delete_draft
      case '/api/requirements/[id]/reactivate':
        return requirementWriteOperations.reactivate
      case '/api/requirements/[id]/restore':
        return requirementWriteOperations.restore_version
    }
  }
  if (template === '/api/requirements/[id]') {
    if (method === 'PUT') return requirementWriteOperations.edit
    if (method === 'DELETE') return requirementWriteOperations.archive
  }
  if (
    (method === 'PUT' || method === 'PATCH') &&
    template === '/api/requirements-specifications/[id]'
  ) {
    return specificationSaveOperation
  }
  return getSpecificationRestOperation(method, template)
}

export function observeRestWrite(
  operation: WriteOperation,
): (request: Request, invoke: () => Promise<Response>) => Promise<Response> {
  return (request: Request, invoke: () => Promise<Response>) =>
    observeWriteAttempt(
      request,
      operation,
      invoke,
      readWriteIngressStart(request),
    )
}

export function readWriteIngressStart(
  request: Pick<Request, 'headers'>,
): number | undefined {
  const startedAt = Number(request.headers.get(writeIngressStartedAtHeader))
  const now = performance.timeOrigin + performance.now()
  return Number.isFinite(startedAt) && startedAt > 0 && startedAt <= now
    ? startedAt
    : undefined
}

export function observeSpecificationRead<
  TRequest extends Request,
  TContext extends unknown[],
>(
  operation: WriteOperation,
  read: (request: TRequest, ...context: TContext) => Promise<Response>,
): (request: TRequest, ...context: TContext) => Promise<Response> {
  return (request: TRequest, ...context: TContext) =>
    observeRestWrite(operation)(request, () => {
      getWriteAttempt()?.setStage('read')
      return read(request, ...context)
    })
}

export async function observeSpecificationPageRead<T>(
  operation: WriteOperation,
  read: () => Promise<T>,
  getStatus: (result: T) => number,
): Promise<T> {
  const attempt = createWriteAttempt('server_page', operation)
  attempt.setStage('read')
  try {
    const result = await read()
    attempt.finish(getStatus(result))
    return result
  } catch (error) {
    attempt.finish(500)
    throw error
  }
}
