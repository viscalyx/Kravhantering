import { resolveRestPolicy } from '@/lib/http/route-security-policy'
import type { WriteOperation } from './write-attempt'

export const specificationSaveOperation = 'specification.save_metadata'
export const unclassifiedTransitionOperation =
  'requirement.transition_unclassified'
export const writeIngressStartedAtHeader = 'x-kravhantering-write-started-at'

export function getWriteIngressOperation(
  request: Pick<Request, 'method' | 'url'>,
): WriteOperation | undefined {
  const { method } = request
  if (method !== 'POST' && method !== 'PUT' && method !== 'PATCH')
    return undefined
  if (new URL(request.url).pathname.endsWith('/')) return undefined

  const { template } = resolveRestPolicy(request)
  if (method === 'POST' && template === '/api/requirement-transitions/[id]') {
    return unclassifiedTransitionOperation
  }
  if (
    (method === 'PUT' || method === 'PATCH') &&
    template === '/api/requirements-specifications/[id]'
  ) {
    return specificationSaveOperation
  }
  return undefined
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
