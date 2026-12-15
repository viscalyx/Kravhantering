import { resolveRestPolicy } from '@/lib/http/route-security-policy'

const deviationOperations = {
  library: {
    approve: 'deviation.library.approve',
    decision: 'deviation.library.decision_unclassified',
    delete: 'deviation.library.delete',
    edit: 'deviation.library.edit',
    reject: 'deviation.library.reject',
    request_review: 'deviation.library.request_review',
    revert_to_draft: 'deviation.library.revert_to_draft',
  },
  local: {
    approve: 'deviation.local.approve',
    decision: 'deviation.local.decision_unclassified',
    delete: 'deviation.local.delete',
    edit: 'deviation.local.edit',
    reject: 'deviation.local.reject',
    request_review: 'deviation.local.request_review',
    revert_to_draft: 'deviation.local.revert_to_draft',
  },
} as const

const suggestionOperations = {
  attach_implementation: 'improvement_suggestion.attach_implementation',
  create: 'improvement_suggestion.create',
  delete: 'improvement_suggestion.delete',
  dismiss: 'improvement_suggestion.dismiss',
  edit: 'improvement_suggestion.edit',
  request_review: 'improvement_suggestion.request_review',
  resolve: 'improvement_suggestion.resolve',
  revert_to_draft: 'improvement_suggestion.revert_to_draft',
  resolution: 'improvement_suggestion.resolution_unclassified',
  unknown: 'improvement_suggestion.manage_unclassified',
} as const

const restOperations = {
  'POST /api/deviations/[id]/decision': deviationOperations.library.decision,
  'POST /api/deviations/[id]/request-review':
    deviationOperations.library.request_review,
  'POST /api/deviations/[id]/revert-to-draft':
    deviationOperations.library.revert_to_draft,
  'PUT /api/deviations/[id]': deviationOperations.library.edit,
  'DELETE /api/deviations/[id]': deviationOperations.library.delete,
  'POST /api/specification-local-deviations/[id]/decision':
    deviationOperations.local.decision,
  'POST /api/specification-local-deviations/[id]/request-review':
    deviationOperations.local.request_review,
  'POST /api/specification-local-deviations/[id]/revert-to-draft':
    deviationOperations.local.revert_to_draft,
  'PUT /api/specification-local-deviations/[id]':
    deviationOperations.local.edit,
  'DELETE /api/specification-local-deviations/[id]':
    deviationOperations.local.delete,
  'POST /api/requirement-suggestions/[id]': suggestionOperations.create,
  'POST /api/improvement-suggestions/[id]/implementation':
    suggestionOperations.attach_implementation,
  'POST /api/improvement-suggestions/[id]/request-review':
    suggestionOperations.request_review,
  'POST /api/improvement-suggestions/[id]/revert-to-draft':
    suggestionOperations.revert_to_draft,
  'POST /api/improvement-suggestions/[id]/resolution':
    suggestionOperations.resolution,
  'PUT /api/improvement-suggestions/[id]': suggestionOperations.edit,
  'DELETE /api/improvement-suggestions/[id]': suggestionOperations.delete,
} as const

export const reviewOperationNames = [
  ...Object.values(deviationOperations.library),
  ...Object.values(deviationOperations.local),
  ...Object.values(suggestionOperations),
]

const knownOperations = new Set<string>(reviewOperationNames)

type ReviewRestOperation = (typeof restOperations)[keyof typeof restOperations]
type DeviationOperations = typeof deviationOperations
type DeviationDecisionOperation =
  DeviationOperations[keyof DeviationOperations]['approve' | 'reject']
type SuggestionReviewOperation =
  (typeof suggestionOperations)[keyof typeof suggestionOperations]

export function isReviewOperation(operation: string): boolean {
  return knownOperations.has(operation)
}

export function getReviewRestOperation(
  request: Pick<Request, 'method' | 'url'>,
  policy = resolveRestPolicy(request),
): ReviewRestOperation | undefined {
  const key = `${request.method} ${policy.template}`
  return Object.hasOwn(restOperations, key)
    ? restOperations[key as keyof typeof restOperations]
    : undefined
}

export function getDeviationDecisionOperation(
  kind: keyof typeof deviationOperations,
  approved: boolean,
): DeviationDecisionOperation {
  return deviationOperations[kind][approved ? 'approve' : 'reject']
}

export function getSuggestionReviewOperation(
  operation: unknown,
): SuggestionReviewOperation {
  return typeof operation === 'string' &&
    Object.hasOwn(suggestionOperations, operation)
    ? suggestionOperations[operation as keyof typeof suggestionOperations]
    : suggestionOperations.unknown
}
