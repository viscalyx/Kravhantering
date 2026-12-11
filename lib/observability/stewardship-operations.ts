import { resolveRestPolicy } from '@/lib/http/route-security-policy'

const restOperations = {
  '/api/norm-references': {
    GET: 'norm_reference.list',
    POST: 'norm_reference.create',
  },
  '/api/norm-references/[id]': {
    DELETE: 'norm_reference.delete',
    GET: 'norm_reference.detail',
    PUT: 'norm_reference.edit',
  },
  '/api/norm-reference-actions/[id]/archive': {
    POST: 'norm_reference.archive',
  },
  '/api/norm-references/[id]/reactivate': {
    POST: 'norm_reference.reactivate',
  },
  '/api/requirement-packages': {
    GET: 'requirement_package.list',
    POST: 'requirement_package.create',
  },
  '/api/requirement-packages/[id]': {
    DELETE: 'requirement_package.delete',
    GET: 'requirement_package.detail',
    PUT: 'requirement_package.edit',
  },
  '/api/requirement-packages/[id]/archive': {
    POST: 'requirement_package.archive',
  },
  '/api/requirement-packages/[id]/reactivate': {
    POST: 'requirement_package.reactivate',
  },
  '/api/requirement-packages/[id]/co-authors': {
    GET: 'requirement_package.list_co_authors',
    PUT: 'requirement_package.replace_co_authors',
  },
  '/api/requirement-selection-questions': {
    GET: 'selection_question.list',
    POST: 'selection_question.create',
  },
  '/api/requirement-selection-questions/matched-requirements': {
    GET: 'selection_question.match_requirements',
  },
  '/api/requirement-selection-questions/[id]': {
    DELETE: 'selection_question.delete',
    GET: 'selection_question.detail',
    PUT: 'selection_question.edit',
  },
  '/api/requirement-selection-questions/[id]/activate': {
    POST: 'selection_question.activate',
  },
  '/api/requirement-selection-questions/[id]/archive': {
    POST: 'selection_question.archive',
  },
  '/api/requirement-selection-questions/[id]/deactivate': {
    POST: 'selection_question.deactivate',
  },
  '/api/requirement-selection-questions/[id]/duplicate': {
    POST: 'selection_question.duplicate',
  },
  '/api/requirement-selection-questions/[id]/reactivate': {
    POST: 'selection_question.reactivate',
  },
  '/api/requirement-selection-questions/[id]/visibility': {
    PUT: 'selection_question.edit_visibility',
  },
  '/api/requirement-selection-questions/[id]/answers': {
    POST: 'selection_answer.create',
  },
  '/api/requirement-selection-questions/[id]/answers/[answerId]': {
    DELETE: 'selection_answer.delete',
    PUT: 'selection_answer.edit',
  },
  '/api/requirement-selection-questions/[id]/answers/[answerId]/activate': {
    POST: 'selection_answer.activate',
  },
  '/api/requirement-selection-questions/[id]/answers/[answerId]/archive': {
    POST: 'selection_answer.archive',
  },
  '/api/requirement-selection-questions/[id]/answers/[answerId]/deactivate': {
    POST: 'selection_answer.deactivate',
  },
  '/api/requirement-selection-questions/[id]/answers/[answerId]/reactivate': {
    POST: 'selection_answer.reactivate',
  },
  '/api/rfi-questions': {
    GET: 'rfi_question.list',
    POST: 'rfi_question.create',
  },
  '/api/rfi-questions/[id]': {
    DELETE: 'rfi_question.archive',
    GET: 'rfi_question.detail',
    PUT: 'rfi_question.edit',
  },
  '/api/rfi-questions/[id]/reactivate': {
    POST: 'rfi_question.reactivate',
  },
  '/api/rfi-question-suggestions': {
    GET: 'rfi_suggestion.list',
    POST: 'rfi_suggestion.create',
  },
  '/api/rfi-question-suggestions/[id]': {
    DELETE: 'rfi_suggestion.delete',
  },
  '/api/rfi-question-suggestions/[id]/request-review': {
    POST: 'rfi_suggestion.request_review',
  },
  '/api/rfi-question-suggestions/[id]/resolution': {
    POST: 'rfi_suggestion.resolve',
  },
  '/api/requirements-specifications/[id]/rfi-list': {
    GET: 'rfi_list.detail',
  },
  '/api/requirements-specifications/[id]/rfi-list/areas/[areaId]': {
    PATCH: 'rfi_list.edit_area_scope',
  },
  '/api/requirements-specifications/[id]/rfi-list/items/[questionId]': {
    PATCH: 'rfi_list.edit_item',
  },
  '/api/requirements-specifications/[id]/rfi-list/lock': {
    POST: 'rfi_list.lock',
  },
  '/api/requirements-specifications/[id]/rfi-list/unlock': {
    POST: 'rfi_list.unlock',
  },
} as const

const mcpOperations = {
  create: 'norm_reference.create',
  get: 'norm_reference.detail',
  list: 'norm_reference.list',
  list_connected_requirement_ids: 'norm_reference.list_connected_requirements',
  search: 'norm_reference.search',
} as const

type Value<T> = T extends object ? T[keyof T] : never
type StewardshipOperation =
  | Value<Value<typeof restOperations>>
  | Value<typeof mcpOperations>
  | 'norm_reference.unclassified'

export const stewardshipOperationNames: readonly StewardshipOperation[] = [
  ...new Set(
    Object.values(restOperations).flatMap(methods => Object.values(methods)),
  ),
  mcpOperations.list_connected_requirement_ids,
  mcpOperations.search,
  'norm_reference.unclassified',
]

const operations = new Set<string>(stewardshipOperationNames)

export function isStewardshipOperation(operation: string): boolean {
  return operations.has(operation)
}

export function getStewardshipRestOperation(
  request: Pick<Request, 'method' | 'url'>,
  { method, template, registered } = resolveRestPolicy(request),
): StewardshipOperation | undefined {
  if (!registered || !template || new URL(request.url).pathname.endsWith('/'))
    return undefined
  const path = restOperations[template as keyof typeof restOperations]
  return (path as Partial<Record<string, StewardshipOperation>> | undefined)?.[
    method
  ]
}

export function getNormReferenceMcpOperation(
  operation: unknown,
): StewardshipOperation {
  return typeof operation === 'string' &&
    Object.hasOwn(mcpOperations, operation)
    ? mcpOperations[operation as keyof typeof mcpOperations]
    : 'norm_reference.unclassified'
}
