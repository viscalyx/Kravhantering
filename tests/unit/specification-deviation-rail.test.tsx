import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SpecificationDeviationRail from '@/app/[locale]/requirements/[id]/_detail/SpecificationDeviationRail'
import type { UseDeviationWorkflowResult } from '@/app/[locale]/requirements/[id]/_detail/use-deviation-workflow'

vi.mock('next-intl', () => ({
  useTranslations: (namespace: string) => (key: string) =>
    `${namespace}.${key}`,
}))

vi.mock(
  '@/app/[locale]/requirements/[id]/_detail/RequirementReportMenu',
  () => ({ default: () => null }),
)
vi.mock('@/hooks/useDiscardChangesConfirmation', () => ({
  useDiscardChangesConfirmation: () => vi.fn(async () => true),
}))

function workflow(deviationSaving: boolean): UseDeviationWorkflowResult {
  return {
    closeDialog: vi.fn(),
    deviationError: null,
    deviationHistory: [],
    deviationSaving,
    deviationStep: null,
    handleCreateDeviation: vi.fn(),
    handleDeleteDeviation: vi.fn(),
    handleEditDeviation: vi.fn(),
    handleRecordDecision: vi.fn(),
    handleRequestReview: vi.fn(),
    handleRevertToDraft: vi.fn(),
    latestDeviation: null,
    openCreateDialog: vi.fn(),
    openDecisionDialog: vi.fn(),
    openEditDialog: vi.fn(),
    showDecisionForm: false,
    showDeviationForm: false,
    showEditDeviationForm: false,
  }
}

describe('SpecificationDeviationRail', () => {
  it('disables unlink while a deviation mutation is pending', () => {
    const onRemoveFromSpecification = vi.fn()
    const { rerender } = render(
      <SpecificationDeviationRail
        canManageDeviationDrafts={false}
        canReviewDeviationDecisions={false}
        locale="en"
        onRemoveFromSpecification={onRemoveFromSpecification}
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={workflow(false)}
      />,
    )

    expect(
      screen.getByRole('button', {
        name: 'specification.unlinkLibraryRequirementAction',
      }),
    ).toBeEnabled()

    rerender(
      <SpecificationDeviationRail
        canManageDeviationDrafts={false}
        canReviewDeviationDecisions={false}
        locale="en"
        onRemoveFromSpecification={onRemoveFromSpecification}
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={workflow(true)}
      />,
    )

    expect(
      screen.getByRole('button', {
        name: 'specification.unlinkLibraryRequirementAction',
      }),
    ).toBeDisabled()
  })

  it('shows workflow errors and opens the create dialog for eligible authors', async () => {
    const current = workflow(false)
    current.deviationError =
      'Deviation failed. Reference: deviation-test-reference'

    render(
      <SpecificationDeviationRail
        canManageDeviationDrafts
        canReviewDeviationDecisions={false}
        locale="en"
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={current}
      />,
    )

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(current.deviationError)
    expect(alert.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    await userEvent.click(
      screen.getByRole('button', { name: 'deviation.requestDeviation' }),
    )
    expect(current.openCreateDialog).toHaveBeenCalled()
  })

  it.each([
    ['showDeviationForm', 'deviation.requestDeviation'],
    ['showEditDeviationForm', 'deviation.editDeviation'],
    ['showDecisionForm', 'deviation.recordDecision'],
  ] as const)(
    'announces the error only in the active %s dialog',
    (flag, name) => {
      const error = 'Deviation failed. Reference: deviation-test-reference'
      render(
        <SpecificationDeviationRail
          canManageDeviationDrafts
          canReviewDeviationDecisions
          locale="en"
          priorityLevel={null}
          requirementId={7}
          specificationId={5}
          specificationItemId={31}
          workflow={{ ...workflow(false), deviationError: error, [flag]: true }}
        />,
      )

      const dialogAlert = within(
        screen.getByRole('dialog', { name }),
      ).getByRole('alert')
      expect(screen.getByRole('alert')).toBe(dialogAlert)
      expect(dialogAlert).toHaveTextContent(error)
    },
  )

  it('offers edit, cancellation navigation, and review actions for a draft deviation', async () => {
    const current = workflow(false)
    current.deviationStep = 'draft'

    render(
      <SpecificationDeviationRail
        canManageDeviationDrafts
        canReviewDeviationDecisions={false}
        locale="en"
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={current}
      />,
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'deviation.editDeviation' }),
    )
    expect(
      screen.getByRole('link', { name: 'deviation.manageCancellation' }),
    ).toHaveAttribute('href', '/en/specifications/5#agreement-history')
    await userEvent.click(
      screen.getByRole('button', { name: 'deviation.requestReview' }),
    )

    expect(current.openEditDialog).toHaveBeenCalled()
    expect(current.handleDeleteDeviation).not.toHaveBeenCalled()
    expect(current.handleRequestReview).toHaveBeenCalled()
  })

  it('offers author and reviewer actions while a deviation awaits review', async () => {
    const current = workflow(false)
    current.deviationStep = 'review_requested'

    render(
      <SpecificationDeviationRail
        canManageDeviationDrafts
        canReviewDeviationDecisions
        locale="en"
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={current}
      />,
    )

    await userEvent.click(
      screen.getByRole('button', { name: 'deviation.revertToDraft' }),
    )
    await userEvent.click(
      screen.getByRole('button', { name: 'deviation.markDecided' }),
    )

    expect(current.handleRevertToDraft).toHaveBeenCalledOnce()
    expect(current.openDecisionDialog).toHaveBeenCalled()
  })

  it('passes the unlink button as the confirmation anchor', async () => {
    const onRemoveFromSpecification = vi.fn()
    render(
      <SpecificationDeviationRail
        canManageDeviationDrafts={false}
        canReviewDeviationDecisions={false}
        locale="en"
        onRemoveFromSpecification={onRemoveFromSpecification}
        priorityLevel={null}
        requirementId={7}
        specificationId={5}
        specificationItemId={31}
        workflow={workflow(false)}
      />,
    )

    const button = screen.getByRole('button', {
      name: 'specification.unlinkLibraryRequirementAction',
    })
    await userEvent.click(button)

    expect(onRemoveFromSpecification).toHaveBeenCalledWith(button)
  })
  it.each(['decided', 'review_requested'] as const)(
    'routes %s cases with existing approval to shared management',
    deviationStep => {
      const current = workflow(false)
      const approval = {
        id: 7,
        decision: 1,
        decisionMotivation: 'Approved',
        motivation: 'Original permission',
        createdAt: '2025-01-01',
        decidedAt: '2025-01-02',
        createdBy: 'Author',
        decidedBy: 'Reviewer',
        isReviewRequested: 1,
      }
      current.deviationStep = deviationStep
      current.latestDeviation =
        deviationStep === 'decided'
          ? approval
          : { ...approval, id: 8, decision: null }
      current.deviationHistory = deviationStep === 'decided' ? [] : [approval]
      render(
        <SpecificationDeviationRail
          canManageDeviationDrafts
          canReviewDeviationDecisions
          locale="en"
          priorityLevel={null}
          requirementId={7}
          specificationId={5}
          specificationItemId={31}
          workflow={current}
        />,
      )
      expect(
        screen.getByRole('link', { name: 'deviation.manageApproval' }),
      ).toHaveAttribute('href', '/en/specifications/5#agreement-history')
      expect(
        screen.queryByRole('button', { name: 'deviation.requestDeviation' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'deviation.markDecided' }),
      ).not.toBeInTheDocument()
    },
  )
})
