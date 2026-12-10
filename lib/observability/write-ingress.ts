import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import {
  requirementWriteOperations,
  unclassifiedTransitionOperation,
} from './requirement-write-operations'
import { observeWriteAttempt, type WriteOperation } from './write-attempt'

export const specificationSaveOperation = 'specification.save_metadata'
export const writeIngressStartedAtHeader = 'x-kravhantering-write-started-at'

export function getWriteIngressOperation(
  request: Pick<Request, 'method' | 'url'>,
): WriteOperation | undefined {
  const { method } = request
  if (
    method !== 'POST' &&
    method !== 'PUT' &&
    method !== 'PATCH' &&
    method !== 'DELETE'
  )
    return undefined
  if (new URL(request.url).pathname.endsWith('/')) return undefined

  const { template } = resolveRestPolicy(request)
  if (method === 'POST' && template === '/api/requirement-transitions/[id]') {
    return unclassifiedTransitionOperation
  }
  if (method === 'POST') {
    switch (template) {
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
  return undefined
}

export function observeRestWrite(operation: WriteOperation) {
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
