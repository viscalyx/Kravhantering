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
import type { WriteOperation } from './write-attempt'

export const requirementWriteOperations = {
  approve_archiving: 'requirement.approve_archiving',
  archive: 'requirement.initiate_archiving',
  cancel_archiving: 'requirement.cancel_archiving',
  create: 'requirement.create',
  delete_draft: 'requirement.delete_draft',
  edit: 'requirement.edit',
  reactivate: 'requirement.reactivate',
  restore_version: 'requirement.restore_version',
} as const satisfies Record<ManageRequirementInput['operation'], WriteOperation>

export const unclassifiedTransitionOperation =
  'requirement.transition_unclassified'

export function getRequirementTransitionOperation(
  target: number,
  current?: RequirementLifecycleState,
): WriteOperation {
  switch (target) {
    case STATUS_DRAFT:
      return 'requirement.return_to_draft'
    case STATUS_ARCHIVED:
      return 'requirement.approve_archiving'
    case STATUS_REVIEW:
      if (isArchivingInitiationTransition(current?.statusId, target))
        return 'requirement.initiate_archiving'
      if (current?.statusId === STATUS_DRAFT)
        return 'requirement.submit_for_review'
      break
    case STATUS_PUBLISHED:
      if (current?.statusId != null) {
        return isArchivingCancellationTransition(current, target)
          ? 'requirement.cancel_archiving'
          : 'requirement.publish'
      }
      break
  }
  return unclassifiedTransitionOperation
}
