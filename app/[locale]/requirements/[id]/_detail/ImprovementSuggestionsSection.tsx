'use client'

import { useTranslations } from 'next-intl'
import { useId } from 'react'
import InlineErrorNotice from '@/components/InlineErrorNotice'
import SuggestionFormModal from '@/components/SuggestionFormModal'
import SuggestionPill from '@/components/SuggestionPill'
import SuggestionResolutionModal from '@/components/SuggestionResolutionModal'
import SuggestionStepper from '@/components/SuggestionStepper'

import type { UseSuggestionWorkflowResult } from './use-suggestion-workflow'

interface ImprovementSuggestionsSectionProps {
  currentActorName?: string | null

  workflow: UseSuggestionWorkflowResult
}

export default function ImprovementSuggestionsSection({
  currentActorName,

  workflow,
}: ImprovementSuggestionsSectionProps) {
  const tf = useTranslations('improvementSuggestion')
  const headingId = useId()
  const dialogOpen =
    workflow.showSuggestionForm ||
    workflow.showEditSuggestionForm ||
    workflow.showResolutionForm
  const isEmpty =
    !workflow.suggestionError && workflow.versionSuggestionItems.length === 0

  return (
    <>
      <section
        aria-labelledby={headingId}
        className="bg-white/80 dark:bg-secondary-900/60 backdrop-blur-sm rounded-xl border shadow-sm px-4 py-3 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3
              className="text-sm font-semibold text-secondary-900 dark:text-secondary-100"
              id={headingId}
            >
              {tf('title')}
              {workflow.versionSuggestionItems.length > 0 && (
                <span className="ml-2 text-xs font-normal text-secondary-500 dark:text-secondary-400">
                  ({workflow.versionSuggestionItems.length})
                </span>
              )}
            </h3>
            {isEmpty ? (
              <p className="mt-1 text-sm text-secondary-500 dark:text-secondary-400">
                {tf('noSuggestions')}
              </p>
            ) : null}
          </div>
          <button
            className="btn-primary text-xs px-3 py-1.5 min-h-8 inline-flex items-center"
            disabled={workflow.suggestionSaving}
            onClick={workflow.openCreateDialog}
            type="button"
          >
            + {tf('newSuggestion')}
          </button>
        </div>

        {workflow.suggestionError && !dialogOpen && (
          <InlineErrorNotice className="mt-2 text-red-600 dark:text-red-400">
            {workflow.suggestionError}
          </InlineErrorNotice>
        )}

        {!isEmpty ? (
          <div className="space-y-4">
            {workflow.versionSuggestionItems.map(suggestion => {
              const step = workflow.getSuggestionStep(suggestion)
              const isResolved = suggestion.resolution !== null
              return (
                <div className="space-y-2" key={suggestion.id}>
                  <SuggestionStepper currentStep={step} />
                  <SuggestionPill step={step} suggestion={suggestion} />
                  {suggestion.resolution === 1 &&
                    !suggestion.implementation &&
                    workflow.canAttachImplementation && (
                      <button
                        className="btn-secondary min-h-11 px-3 py-1 text-xs"
                        disabled={workflow.suggestionSaving}
                        onClick={() =>
                          workflow.openImplementationDialog(suggestion)
                        }
                        type="button"
                      >
                        {tf('attachImplementation')}
                      </button>
                    )}
                  {!isResolved && (
                    <div className="flex flex-wrap gap-2">
                      {step === 'draft' && (
                        <>
                          <button
                            className="text-xs btn-secondary px-3 py-1 min-h-11 inline-flex items-center"
                            disabled={workflow.suggestionSaving}
                            onClick={() => workflow.openEditDialog(suggestion)}
                            type="button"
                          >
                            {tf('editSuggestion')}
                          </button>
                          <button
                            className="btn-destructive inline-flex items-center px-3 py-1 text-xs"
                            disabled={workflow.suggestionSaving}
                            onClick={event =>
                              void workflow.handleDeleteSuggestion(
                                suggestion.id,
                                event,
                              )
                            }
                            type="button"
                          >
                            {tf('deleteSuggestion')}
                          </button>
                          <button
                            className="text-xs btn-primary px-3 py-1 min-h-11 inline-flex items-center"
                            disabled={workflow.suggestionSaving}
                            onClick={() =>
                              void workflow.handleSuggestionRequestReview(
                                suggestion.id,
                              )
                            }
                            type="button"
                          >
                            {tf('requestReview')}
                          </button>
                        </>
                      )}
                      {step === 'review_requested' && (
                        <>
                          <button
                            className="text-xs btn-secondary px-3 py-1 min-h-11 inline-flex items-center"
                            disabled={workflow.suggestionSaving}
                            onClick={event =>
                              void workflow.handleSuggestionRevertToDraft(
                                suggestion.id,
                                event,
                              )
                            }
                            type="button"
                          >
                            {tf('revertToDraft')}
                          </button>
                          <button
                            className="text-xs btn-primary px-3 py-1 min-h-11 inline-flex items-center"
                            disabled={workflow.suggestionSaving}
                            onClick={() =>
                              workflow.openResolutionDialog(suggestion)
                            }
                            type="button"
                          >
                            {tf('markResolved')}
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : null}
      </section>

      <SuggestionFormModal
        currentActorName={currentActorName}
        error={workflow.suggestionError}
        loading={workflow.suggestionSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleCreateSuggestion}
        open={workflow.showSuggestionForm}
      />
      <SuggestionFormModal
        currentActorName={currentActorName}
        error={workflow.suggestionError}
        initialContent={workflow.editSuggestionTarget?.content ?? ''}
        initialCreatedBy={workflow.editSuggestionTarget?.createdBy ?? null}
        loading={workflow.suggestionSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleEditSuggestion}
        open={workflow.showEditSuggestionForm}
        title={tf('editSuggestion')}
      />
      <SuggestionResolutionModal
        currentActorName={currentActorName}
        error={workflow.suggestionError}
        implementationOnly={workflow.implementationOnly}
        loading={workflow.suggestionSaving}
        onClose={workflow.closeDialog}
        onSubmit={workflow.handleRecordResolution}
        open={workflow.showResolutionForm}
        versions={workflow.implementingVersions}
      />
    </>
  )
}
