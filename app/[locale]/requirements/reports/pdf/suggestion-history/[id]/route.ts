import type { NextRequest } from 'next/server'
import { renderReportModelPdfResponse } from '@/components/reports/pdf/report-response'
import {
  observeGeneratedOutputRequest,
  observeGeneratedOutputStage,
} from '@/lib/generated-output/observe'
import {
  createPdfItemLimitError,
  runSynchronousPdfGeneration,
} from '@/lib/pdf/synchronous-generation'
import {
  assertRequirementReportItemLimit,
  collectRequirementForReport,
  collectSuggestionsForReport,
} from '@/lib/reports/data/server'
import { getReportLabels } from '@/lib/reports/report-labels'
import { buildSuggestionHistoryReport } from '@/lib/reports/templates/suggestion-history-template'
import {
  authorizeRequirementReportRead,
  createReportRuntime,
  observeReportAuthorization,
  type ReportRouteParams,
  reportErrorResponse,
} from '../../route-helpers'

export const dynamic = 'force-dynamic'

async function getHandler(
  request: NextRequest,
  { params }: { params: ReportRouteParams<{ id: string }> },
) {
  const { id, locale } = await params

  try {
    const runtime = await createReportRuntime(request)
    await observeReportAuthorization(() =>
      authorizeRequirementReportRead(
        runtime.authorization,
        runtime.context,
        id,
        'history',
      ),
    )
    return await runSynchronousPdfGeneration(
      runtime.db,
      runtime.context,
      'requirements.suggestion_history_pdf_report',
      request.signal,
      async ({ capacity, itemLimit }) => {
        const [requirement, suggestions] = await observeGeneratedOutputStage(
          'data',
          async () => {
            await assertRequirementReportItemLimit(runtime.db, id, {
              collection: 'versions-and-suggestions',
              createItemLimitError: createPdfItemLimitError,
              maxItems: itemLimit,
            })
            return Promise.all([
              collectRequirementForReport(runtime.db, id),
              collectSuggestionsForReport(runtime.db, id),
            ])
          },
        )
        const label = getReportLabels(locale).filenames.suggestionHistory
        return renderReportModelPdfResponse(
          buildSuggestionHistoryReport(requirement, suggestions, locale),
          locale,
          `${label} ${requirement.uniqueId}.pdf`,
          capacity,
        )
      },
    )
  } catch (error) {
    return reportErrorResponse(error, request)
  }
}

export const GET = observeGeneratedOutputRequest(
  'requirements.suggestion_history_pdf_report',
  getHandler,
)
