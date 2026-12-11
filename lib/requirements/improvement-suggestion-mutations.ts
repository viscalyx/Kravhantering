import {
  attachSuggestionImplementation,
  deleteSuggestion,
  type ImprovementSuggestionMutationTarget,
  recordResolution,
  requestReview,
  revertToDraft,
  type SqlExecutor,
  SUGGESTION_RESOLVED,
  updateSuggestion,
} from '@/lib/dal/improvement-suggestions'
import { reviewWriteTransaction } from '@/lib/dal/observed-review-write'
import type { SqlServerDatabase } from '@/lib/db'
import { getReviewAttempt } from '@/lib/observability/write-attempt'
import type { RequestContext } from '@/lib/requirements/auth'
import {
  recordSensitiveMutationActionAuditEvent,
  recordSensitiveMutationSecurityEvent,
  type SensitiveMutationAuditDetail,
} from '@/lib/requirements/security-audit'

type ImprovementSuggestionResolutionData = Parameters<
  typeof recordResolution
>[2]

async function runAuditedLifecycleMutation(
  db: SqlServerDatabase,
  context: RequestContext,
  suggestionId: number,
  mutation: (
    manager: SqlExecutor,
    markWriteStarted: () => void,
  ) => Promise<ImprovementSuggestionMutationTarget>,
  actionAuditDetail: SensitiveMutationAuditDetail,
  securityEventDetail: SensitiveMutationAuditDetail,
): Promise<ImprovementSuggestionMutationTarget> {
  const target = await reviewWriteTransaction(
    db,
    suggestionId,
    async (manager, markWriteStarted) => {
      const mutated = await mutation(manager, markWriteStarted)
      getReviewAttempt()?.setStage('audit')
      await recordSensitiveMutationActionAuditEvent(
        manager,
        context,
        actionAuditDetail,
      )
      return mutated
    },
  )

  recordSensitiveMutationSecurityEvent(context, securityEventDetail)
  return target
}

export function updateImprovementSuggestion(
  db: SqlServerDatabase,
  suggestionId: number,
  data: { content?: string },
): Promise<ImprovementSuggestionMutationTarget> {
  return reviewWriteTransaction(db, suggestionId, (manager, markWriteStarted) =>
    updateSuggestion(manager, suggestionId, data, markWriteStarted),
  )
}

export function requestImprovementSuggestionReview(
  db: SqlServerDatabase,
  suggestionId: number,
): Promise<ImprovementSuggestionMutationTarget> {
  return reviewWriteTransaction(db, suggestionId, (manager, markWriteStarted) =>
    requestReview(manager, suggestionId, markWriteStarted),
  )
}

export function revertImprovementSuggestionToDraft(
  db: SqlServerDatabase,
  suggestionId: number,
): Promise<ImprovementSuggestionMutationTarget> {
  return reviewWriteTransaction(db, suggestionId, (manager, markWriteStarted) =>
    revertToDraft(manager, suggestionId, markWriteStarted),
  )
}

export async function resolveImprovementSuggestionWithAudit(
  db: SqlServerDatabase,
  suggestionId: number,
  data: ImprovementSuggestionResolutionData,
  context: RequestContext,
): Promise<ImprovementSuggestionMutationTarget> {
  const detail: SensitiveMutationAuditDetail = {
    action: 'suggestion.resolution.recorded',
    operation: data.resolution === SUGGESTION_RESOLVED ? 'resolve' : 'dismiss',
    resolution: data.resolution,
    implementingRequirementVersionId: data.implementingRequirementVersionId,
    suggestionId,
  }

  return runAuditedLifecycleMutation(
    db,
    context,
    suggestionId,
    (manager, markWriteStarted) =>
      recordResolution(manager, suggestionId, data, markWriteStarted),
    detail,
    detail,
  )
}

export async function deleteImprovementSuggestionWithAudit(
  db: SqlServerDatabase,
  suggestionId: number,
  context: RequestContext,
): Promise<ImprovementSuggestionMutationTarget> {
  const detail: SensitiveMutationAuditDetail = {
    action: 'suggestion.deleted',
    operation: 'delete',
    suggestionId,
  }

  return runAuditedLifecycleMutation(
    db,
    context,
    suggestionId,
    (manager, markWriteStarted) =>
      deleteSuggestion(manager, suggestionId, markWriteStarted),
    detail,
    detail,
  )
}

export function attachImprovementSuggestionImplementationWithAudit(
  db: SqlServerDatabase,
  suggestionId: number,
  implementingRequirementVersionId: number,
  context: RequestContext,
): Promise<ImprovementSuggestionMutationTarget> {
  const detail: SensitiveMutationAuditDetail = {
    action: 'suggestion.implementation.attached',
    operation: 'attach_implementation',
    suggestionId,
    implementingRequirementVersionId,
  }
  return runAuditedLifecycleMutation(
    db,
    context,
    suggestionId,
    (manager, markWriteStarted) =>
      attachSuggestionImplementation(
        manager,
        suggestionId,
        implementingRequirementVersionId,
        markWriteStarted,
      ),
    detail,
    detail,
  )
}
