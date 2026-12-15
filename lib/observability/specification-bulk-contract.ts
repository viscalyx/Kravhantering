import { z } from 'zod'
import { SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT } from '@/lib/specifications/selection-action-limit'

export const bulkRefreshOutcomes = [
  'success',
  'failed',
  'not_attempted',
  'unknown',
] as const
export type BulkRefreshOutcome = (typeof bulkRefreshOutcomes)[number]
export type DeviationRequestOutcome = 'confirmed' | 'rejected' | 'uncertain'

const requestCount = z
  .number()
  .int()
  .min(0)
  .max(SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT)
export const bulkDeviationReportSchema = z
  .object({
    coverage: z.enum(['complete', 'incomplete']),
    sent: requestCount,
    confirmed: requestCount,
    rejected: requestCount,
    uncertain: requestCount,
    refresh: z.enum(bulkRefreshOutcomes),
    durationMs: z.number().int().min(0).max(600_000),
  })
  .strict()
  .superRefine((value, ctx) => {
    const settled = value.confirmed + value.rejected + value.uncertain
    const complete = value.coverage === 'complete'
    if (
      settled > value.sent ||
      (complete && settled !== value.sent) ||
      (complete ? value.refresh === 'unknown' : value.refresh !== 'unknown') ||
      (complete && value.confirmed > 0 !== (value.refresh !== 'not_attempted'))
    ) {
      ctx.addIssue({ code: 'custom', message: 'Inconsistent observation' })
    }
  })

export type BulkDeviationReport = z.infer<typeof bulkDeviationReportSchema>

export interface DeviationBatchObservation {
  finish(refresh: BulkRefreshOutcome): void
  sent(): void
  settle(outcome: DeviationRequestOutcome): void
  traceParent: string
}
