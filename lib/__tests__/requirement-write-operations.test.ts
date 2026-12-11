import { describe, expect, it } from 'vitest'
import { getRequirementTransitionOperation } from '@/lib/observability/requirement-write-operations'
import {
  STATUS_DRAFT,
  STATUS_PUBLISHED,
  STATUS_REVIEW,
} from '@/lib/requirements/status-constants.mjs'

describe('getRequirementTransitionOperation', () => {
  it.each([STATUS_REVIEW, STATUS_PUBLISHED])(
    'leaves target %s unclassified until the current state is known',
    target => {
      expect(getRequirementTransitionOperation(target)).toBe(
        'requirement.transition_unclassified',
      )
    },
  )

  it('classifies review intent using the current state', () => {
    expect(
      getRequirementTransitionOperation(STATUS_REVIEW, {
        statusId: STATUS_DRAFT,
      }),
    ).toBe('requirement.submit_for_review')
    expect(
      getRequirementTransitionOperation(STATUS_REVIEW, {
        statusId: STATUS_PUBLISHED,
      }),
    ).toBe('requirement.initiate_archiving')
  })

  it('distinguishes publication from archiving cancellation', () => {
    expect(
      getRequirementTransitionOperation(STATUS_PUBLISHED, {
        statusId: STATUS_REVIEW,
      }),
    ).toBe('requirement.publish')
    expect(
      getRequirementTransitionOperation(STATUS_PUBLISHED, {
        statusId: STATUS_REVIEW,
        archiveInitiatedAt: '2026-01-01T00:00:00.000Z',
      }),
    ).toBe('requirement.cancel_archiving')
  })
})
