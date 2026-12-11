import {
  isArchivingCancellationTransition,
  isArchivingInitiationTransition,
  type RequirementLifecycleState,
} from '@/lib/requirements/lifecycle'
import type { ManageRequirementInput } from '@/lib/requirements/service'
import {
  STATUS_ARCHIVED,
  STATUS_DRAFT,
  STATUS_PUBLISHED,
  STATUS_REVIEW,
} from '@/lib/requirements/status-constants.mjs'

const requirementOperationIds = {
  create: 'requirement.create',
  edit: 'requirement.edit',
  submit_for_review: 'requirement.submit_for_review',
  return_to_draft: 'requirement.return_to_draft',
  publish: 'requirement.publish',
  initiate_archiving: 'requirement.initiate_archiving',
  approve_archiving: 'requirement.approve_archiving',
  cancel_archiving: 'requirement.cancel_archiving',
  reactivate: 'requirement.reactivate',
  restore_version: 'requirement.restore_version',
  delete_draft: 'requirement.delete_draft',
  manage_unclassified: 'requirement.manage_unclassified',
  transition_unclassified: 'requirement.transition_unclassified',
} as const

export const requirementWriteOperationNames = Object.values(
  requirementOperationIds,
)
type RequirementWriteOperation = (typeof requirementWriteOperationNames)[number]

export const requirementWriteOperations = {
  approve_archiving: requirementOperationIds.approve_archiving,
  archive: requirementOperationIds.initiate_archiving,
  cancel_archiving: requirementOperationIds.cancel_archiving,
  create: requirementOperationIds.create,
  delete_draft: requirementOperationIds.delete_draft,
  edit: requirementOperationIds.edit,
  reactivate: requirementOperationIds.reactivate,
  restore_version: requirementOperationIds.restore_version,
} as const satisfies Record<
  ManageRequirementInput['operation'],
  RequirementWriteOperation
>

export const unclassifiedManageOperation =
  requirementOperationIds.manage_unclassified
export const unclassifiedTransitionOperation =
  requirementOperationIds.transition_unclassified

export function getRequirementTransitionOperation(
  target: number,
  current?: RequirementLifecycleState,
): RequirementWriteOperation {
  switch (target) {
    case STATUS_DRAFT:
      return requirementOperationIds.return_to_draft
    case STATUS_ARCHIVED:
      return requirementOperationIds.approve_archiving
    case STATUS_REVIEW:
      if (isArchivingInitiationTransition(current?.statusId, target))
        return requirementOperationIds.initiate_archiving
      if (current?.statusId === STATUS_DRAFT)
        return requirementOperationIds.submit_for_review
      break
    case STATUS_PUBLISHED:
      if (current?.statusId != null) {
        return isArchivingCancellationTransition(current, target)
          ? requirementOperationIds.cancel_archiving
          : requirementOperationIds.publish
      }
      break
  }
  return unclassifiedTransitionOperation
}
