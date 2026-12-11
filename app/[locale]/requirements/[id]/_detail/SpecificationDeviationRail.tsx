'use client'

import { AlertTriangle, Edit, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import DeviationDecisionModal from '@/components/DeviationDecisionModal'
import DeviationFormModal, {
  type DeviationPriorityLevel,
} from '@/components/DeviationFormModal'
import InlineErrorNotice from '@/components/InlineErrorNotice'

import RequirementReportMenu from './RequirementReportMenu'
import type { UseDeviationWorkflowResult } from './use-deviation-workflow'

interface SpecificationDeviationRailProps {
  canManageDeviationDrafts: boolean
  canReviewDeviationDecisions: boolean

  locale: string
  onRemoveFromSpecification?: (anchorEl: HTMLElement) => void | Promise<void>
  priorityLevel: DeviationPriorityLevel | null
  removeFromSpecificationDisabled?: boolean
  requirementId: number | string
  specificationId: number
  specificationItemId: number
  workflow: UseDeviationWorkflowResult
}

export default function SpecificationDeviationRail({
  canManageDeviationDrafts,
  canReviewDeviationDecisions,

  locale,
  onRemoveFromSpecification,
  removeFromSpecificationDisabled,
  specificationItemId,
  specificationId,
  requirementId,
  priorityLevel,
  workflow,
}: SpecificationDeviationRailProps) {
  const td = useTranslations('deviation')
  const ts = useTranslations('specification')
  const dialogOpen =
    workflow.showDeviationForm ||
    workflow.showEditDeviationForm ||
    workflow.showDecisionForm
  const hasApproval = [
    workflow.latestDeviation,
    ...workflow.deviationHistory,
  ].some(deviation => deviation?.decision === 1)
  const manageHere = canManageDeviationDrafts && !hasApproval
  const reviewHere = canReviewDeviationDecisions && !hasApproval

  return (
    <div className="flex flex-col gap-2 shrink-0 sm:w-56">
      <RequirementReportMenu
        currentStatusId={0}
        deviationStep={workflow.deviationStep}
        locale={locale}
        requirementId={requirementId}
        specificationId={specificationId}
        specificationItemId={specificationItemId}
        variant="specification"
      />
      {workflow.deviationError && !dialogOpen && (
        <InlineErrorNotice>{workflow.deviationError}</InlineErrorNotice>
      )}
      {hasApproval && (
        <a
          className="btn-secondary"
          href={`/${locale}/specifications/${specificationId}#agreement-history`}
        >
          {td('manageApproval')}
        </a>
      )}
      {(workflow.deviationStep === null ||
        workflow.deviationStep === 'decided') &&
      manageHere ? (
        <button
          className="w-full text-center rounded-xl border border-amber-500 bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 hover:border-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 min-h-11 min-w-11"
          disabled={workflow.deviationSaving}
          onClick={workflow.openCreateDialog}
          type="button"
        >
          <AlertTriangle
            aria-hidden="true"
            className="mr-1.5 inline-block h-4 w-4 align-middle"
          />
          {td('requestDeviation')}
        </button>
      ) : workflow.deviationStep === 'draft' && manageHere ? (
        <>
          <button
            className="w-full text-center rounded-xl border border-amber-500 bg-amber-500 px-3 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 hover:border-amber-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 disabled:opacity-50 min-h-11 min-w-11"
            disabled={workflow.deviationSaving}
            onClick={workflow.openEditDialog}
            type="button"
          >
            <Edit
              aria-hidden="true"
              className="mr-1.5 inline-block h-4 w-4 align-middle"
            />
            {td('editDeviation')}
          </button>

          <button
            className="btn-primary px-3 w-full text-center"
            disabled={workflow.deviationSaving}
            onClick={() => void workflow.handleRequestReview()}
            type="button"
          >
            {td('requestReview')}
          </button>
        </>
      ) : workflow.deviationStep === 'review_requested' ? (
        <>
          {manageHere ? (
            <button
              className="btn-secondary px-3 w-full text-center"
              disabled={workflow.deviationSaving}
              onClick={event => void workflow.handleRevertToDraft(event)}
              type="button"
            >
              {td('revertToDraft')}
            </button>
          ) : null}
          {reviewHere ? (
            <button
              className="btn-primary px-3 w-full text-center"
              disabled={workflow.deviationSaving}
              onClick={workflow.openDecisionDialog}
              type="button"
            >
              {td('markDecided')}
            </button>
          ) : null}
        </>
      ) : null}
      {canManageDeviationDrafts &&
        ['draft', 'review_requested'].includes(
          workflow.deviationStep ?? '',
        ) && (
          <a
            className="btn-secondary"
            href={`/${locale}/specifications/${specificationId}#agreement-history`}
          >
            {td('manageCancellation')}
          </a>
        )}
      {onRemoveFromSpecification ? (
        <button
          className="btn-destructive px-3 w-full text-center"
          disabled={removeFromSpecificationDisabled || workflow.deviationSaving}
          onClick={event => void onRemoveFromSpecification(event.currentTarget)}
          type="button"
        >
          <Trash2
            aria-hidden="true"
            className="mr-1.5 inline-block h-4 w-4 align-middle"
          />
          {ts('unlinkLibraryRequirementAction')}
        </button>
      ) : null}
      <DeviationFormModal
        error={workflow.deviationError}
        loading={workflow.deviationSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleCreateDeviation}
        open={workflow.showDeviationForm}
        priorityLevel={priorityLevel}
      />
      <DeviationFormModal
        error={workflow.deviationError}
        initialMotivation={workflow.latestDeviation?.motivation ?? ''}
        loading={workflow.deviationSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleEditDeviation}
        open={workflow.showEditDeviationForm}
        priorityLevel={priorityLevel}
        title={td('editDeviation')}
      />
      <DeviationDecisionModal
        error={workflow.deviationError}
        loading={workflow.deviationSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleRecordDecision}
        open={workflow.showDecisionForm}
      />
    </div>
  )
}
