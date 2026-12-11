import { resolveRestPolicy } from '@/lib/http/route-security-policy'

const operations = {
  'GET /api/admin/access-reviews': 'access_review.list',
  'GET /api/admin/access-reviews/[id]': 'access_review.read',
  'POST /api/admin/access-reviews': 'access_review.create',
  'PATCH /api/admin/access-reviews/[id]/items/[itemId]': 'access_review.decide',
  'POST /api/admin/access-reviews/[id]/cancel': 'access_review.cancel',
  'POST /api/admin/access-reviews/[id]/complete': 'access_review.complete',
  'POST /api/admin/access-reviews/[id]/export': 'access_review.export',
  'GET /api/admin/archiving/policies': 'archiving.policies',
  'POST /api/admin/archiving/preview': 'archiving.preview',
  'POST /api/admin/archiving/exports': 'archiving.export',
  'POST /api/admin/archiving/runs': 'archiving.execute',
  'POST /api/admin/archiving/exceptions': 'archiving.create_exception',
  'DELETE /api/admin/archiving/exceptions': 'archiving.delete_exception',
  'POST /api/privacy/data-subject-export': 'privacy.subject_export',
  'POST /api/privacy/erasure-preview': 'privacy.erasure_preview',
  'POST /api/privacy/erasure-requests': 'privacy.erasure_execute',
} as const

export const governanceOperations = Object.values(operations)
type GovernanceOperation = (typeof governanceOperations)[number]
const known = new Set<string>(governanceOperations)

export function isGovernanceOperation(
  operation: string | undefined,
): operation is GovernanceOperation {
  return operation !== undefined && known.has(operation)
}

export function getGovernanceOperation(
  request: Pick<Request, 'method' | 'url'>,
  policy = resolveRestPolicy(request),
): GovernanceOperation | undefined {
  const method = request.method === 'HEAD' ? 'GET' : request.method
  const key = `${method} ${policy.template}`
  return Object.hasOwn(operations, key)
    ? operations[key as keyof typeof operations]
    : undefined
}
