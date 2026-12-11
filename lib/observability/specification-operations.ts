import type { AgreementMutationInput } from '@/lib/specifications/agreements'

export const specificationOperations = {
  list: 'specification.list',
  detail: 'specification.detail',
  readItems: 'specification.items_list',
  responsible: 'specification.replace_responsible',
  coAuthors: 'specification.replace_co_authors',
  addItems: 'specification.add_items',
  assignNeedsReference: 'specification.assign_needs_reference',
  removeItems: 'specification.remove_items',
  editItem: 'specification.edit_item',
  createLocal: 'specification.create_local_requirement',
  editLocal: 'specification.edit_local_requirement',
  deleteLocal: 'specification.delete_local_requirement',
  graduateLocal: 'specification.graduate_local_requirement',
  selection: 'specification.replace_selection_answers',
  createNeedsReference: 'specification.create_needs_reference',
  editNeedsReference: 'specification.edit_needs_reference',
  deleteNeedsReference: 'specification.delete_needs_reference',
  agreement: 'specification.mutate_agreement',
  readAgreement: 'specification.agreement_read',
  deviation: 'specification.create_deviation',
  bulkDeviations: 'specification.create_deviations',
} as const

type SpecificationOperation =
  (typeof specificationOperations)[keyof typeof specificationOperations]

export const agreementWriteOperations = {
  close_deviation: 'specification.agreement.close_deviation',
  end: 'specification.agreement.end',
  cancel: 'specification.agreement.cancel',
  discard: 'specification.agreement.discard',
  correct: 'specification.agreement.correct',
  add_library: 'specification.agreement.add_library',
  add_local: 'specification.agreement.add_local',
  undo_requirement: 'specification.agreement.undo_requirement',
  remove_requirement: 'specification.agreement.remove_requirement',
  save_requirement: 'specification.agreement.save_requirement',
  confirm: 'specification.agreement.confirm',
  create_draft: 'specification.agreement.create_draft',
  establish: 'specification.agreement.establish',
  adopt: 'specification.agreement.adopt',
  cancel_deviation: 'specification.agreement.cancel_deviation',
} as const satisfies Record<AgreementMutationInput['operation'], string>

const {
  agreement,
  assignNeedsReference,
  coAuthors,
  addItems,
  createLocal,
  createNeedsReference,
  deleteLocal,
  deleteNeedsReference,
  detail,
  deviation,
  editItem,
  editLocal,
  editNeedsReference,
  graduateLocal,
  list,
  readAgreement,
  readItems,
  removeItems,
  responsible,
  selection,
} = specificationOperations

const restOperations: Readonly<
  Partial<Record<string, SpecificationOperation>>
> = {
  'GET /api/requirements-specifications': list,
  'GET /api/requirements-specifications/[id]': detail,
  'GET /api/requirements-specifications/[id]/items': readItems,
  'PUT /api/requirements-specifications/[id]/responsible': responsible,
  'PUT /api/requirements-specifications/[id]/co-authors': coAuthors,
  'POST /api/requirements-specifications/[id]/items': addItems,
  'PATCH /api/requirements-specifications/[id]/items': assignNeedsReference,
  'DELETE /api/requirements-specifications/[id]/items': removeItems,
  'PATCH /api/requirements-specifications/[id]/items/[itemId]': editItem,
  'POST /api/requirements-specifications/[id]/local-requirements': createLocal,
  'PUT /api/requirements-specifications/[id]/local-requirements/[localRequirementId]':
    editLocal,
  'DELETE /api/requirements-specifications/[id]/local-requirements/[localRequirementId]':
    deleteLocal,
  'POST /api/requirements-specifications/[id]/local-requirements/[localRequirementId]/graduate':
    graduateLocal,
  'PUT /api/requirements-specifications/[id]/requirement-selection-answers/[questionId]':
    selection,
  'POST /api/requirements-specifications/[id]/needs-references':
    createNeedsReference,
  'PATCH /api/requirements-specifications/[id]/needs-references':
    editNeedsReference,
  'DELETE /api/requirements-specifications/[id]/needs-references':
    deleteNeedsReference,
  'POST /api/requirements-specifications/[id]/agreement': agreement,
  'GET /api/requirements-specifications/[id]/agreement': readAgreement,
  'POST /api/specification-item-deviations/[itemId]': deviation,
}

export function getSpecificationRestOperation(
  method: string,
  template: string | null,
): SpecificationOperation | undefined {
  return restOperations[`${method} ${template}`]
}
