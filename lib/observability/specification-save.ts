import { resolveRestPolicy } from '@/lib/http/route-security-policy'

export const specificationSaveOperation = 'specification.save_metadata'
export const specificationSaveStartedAtHeader =
  'x-kravhantering-specification-save-started-at'

export function getSpecificationSaveIngressStart(
  request: Pick<Request, 'method' | 'url'>,
): number | undefined {
  if (request.method !== 'PUT' && request.method !== 'PATCH') return undefined
  if (
    resolveRestPolicy(request).template !==
      '/api/requirements-specifications/[id]' ||
    new URL(request.url).pathname.endsWith('/')
  ) {
    return undefined
  }

  return performance.timeOrigin + performance.now()
}

export function readSpecificationSaveIngressStart(
  request: Pick<Request, 'headers'>,
): number | undefined {
  const startedAt = Number(
    request.headers.get(specificationSaveStartedAtHeader),
  )
  const now = performance.timeOrigin + performance.now()
  return Number.isFinite(startedAt) && startedAt > 0 && startedAt <= now
    ? startedAt
    : undefined
}
