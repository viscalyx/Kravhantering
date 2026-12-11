import { resolveRestPolicy } from '@/lib/http/route-security-policy'

export const aiAdministrationActionOperations = {
  attest: 'administration.ai_attestation.approve',
  delete_model_revision: 'administration.ai_model_revision.delete',
  discard_attestation_draft: 'administration.ai_attestation.discard_draft',
  end_model_revision: 'administration.ai_model_revision.end',
  save_attestation: 'administration.ai_attestation.save',
  save_model_revision: 'administration.ai_model_revision.save',
  set_lifecycle: 'administration.ai_connection.set_lifecycle',
} as const

const settings = {
  '/api/admin/ai-connections': { POST: 'administration.ai_connection.create' },
  '/api/admin/ai-connections/[connectionId]': {
    PATCH: 'administration.ai_connection.update',
  },
  '/api/admin/ai-run-profiles/[profileKey]': {
    PATCH: 'administration.ai_run_profile.save',
  },
  '/api/admin/ai-run-profiles/[profileKey]/actions': {
    POST: 'administration.ai_run_profile.set_status',
  },
  '/api/admin/ai-safety-rules': {
    POST: 'administration.ai_safety_term.create',
  },
  '/api/admin/ai-safety-rules/[ruleId]/restore-defaults': {
    POST: 'administration.ai_safety_rule.restore_defaults',
  },
  '/api/admin/ai-safety-rules/terms/[id]': {
    DELETE: 'administration.ai_safety_term.delete',
    PATCH: 'administration.ai_safety_term.update',
  },
  '/api/admin/ai-safety-rules/terms/remove': {
    POST: 'administration.ai_safety_term.remove',
  },
  '/api/admin/ai-settings': {
    PATCH: 'administration.ai_settings.save',
    PUT: 'administration.ai_settings.save',
  },
  '/api/admin/application-settings': {
    PATCH: 'administration.application_settings.update',
  },
  '/api/admin/hsa-id-prefixes': { PUT: 'administration.hsa_id_prefix.save' },
  '/api/admin/logging': { PATCH: 'administration.log_retention.update' },
  '/api/admin/requirement-columns': {
    PUT: 'administration.requirement_columns.save',
  },
} as const

const catalogs = {
  '/api/catalog/specification-item-statuses/[id]': {
    PUT: 'administration.specification_item_status.update',
  },
  '/api/priority-levels/[id]': { PUT: 'administration.priority_level.update' },
  '/api/quality-characteristics': {
    POST: 'administration.quality_characteristic.create',
  },
  '/api/quality-characteristics/[id]': {
    DELETE: 'administration.quality_characteristic.delete',
    PUT: 'administration.quality_characteristic.update',
  },
  '/api/requirement-areas': { POST: 'administration.requirement_area.create' },
  '/api/requirement-areas/[id]': {
    DELETE: 'administration.requirement_area.delete',
    PUT: 'administration.requirement_area.update',
  },
  '/api/requirement-statuses/[id]': {
    PUT: 'administration.requirement_status.update',
  },
  '/api/specification-governance-object-types': {
    POST: 'administration.specification_governance_object_type.create',
  },
  '/api/specification-governance-object-types/[id]': {
    DELETE: 'administration.specification_governance_object_type.delete',
    PUT: 'administration.specification_governance_object_type.update',
  },
  '/api/specification-implementation-types': {
    POST: 'administration.specification_implementation_type.create',
  },
  '/api/specification-implementation-types/[id]': {
    DELETE: 'administration.specification_implementation_type.delete',
    PUT: 'administration.specification_implementation_type.update',
  },
  '/api/specification-lifecycle-statuses': {
    POST: 'administration.specification_lifecycle_status.create',
  },
  '/api/specification-lifecycle-statuses/[id]': {
    DELETE: 'administration.specification_lifecycle_status.delete',
    PUT: 'administration.specification_lifecycle_status.update',
  },
} as const

const operations = { ...settings, ...catalogs }
type OperationFor<T> =
  T extends Readonly<Record<string, infer TOperation>> ? TOperation : never
type AdministrationOperation = OperationFor<
  (typeof operations)[keyof typeof operations]
>

const routeOperations: Record<
  string,
  Partial<Record<string, AdministrationOperation>>
> = operations

export const administrationOperationNames = [
  ...Object.values(aiAdministrationActionOperations),
  ...new Set(
    Object.values(operations).flatMap(methods => Object.values(methods)),
  ),
]

export function getAdministrationRestOperation(
  request: Pick<Request, 'method' | 'url'>,
  policy = resolveRestPolicy(request),
): AdministrationOperation | undefined {
  return policy.template
    ? routeOperations[policy.template]?.[request.method]
    : undefined
}
