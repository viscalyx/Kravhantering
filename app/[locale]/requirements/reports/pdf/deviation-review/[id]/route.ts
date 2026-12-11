import type { NextRequest } from 'next/server'
import { renderReportModelPdfResponse } from '@/components/reports/pdf/report-response'
import { getSpecificationItemById } from '@/lib/dal/requirements-specifications'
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
  collectDeviationForReport,
  parseLibrarySpecificationItemId,
  ReportDataError,
} from '@/lib/reports/data/server'
import { getReportLabels } from '@/lib/reports/report-labels'
import { buildDeviationReviewReport } from '@/lib/reports/templates/deviation-review-template'
import {
  authorizeSpecificationReportRead,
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
  const item = request.nextUrl.searchParams.get('item')

  try {
    if (!item) {
      throw new ReportDataError('Missing item ID in URL', 400)
    }

    const runtime = await createReportRuntime(request)
    const specificationItemId = parseLibrarySpecificationItemId(item)
    await observeReportAuthorization(async () => {
      const specificationItem = await getSpecificationItemById(
        runtime.db,
        specificationItemId,
      )
      if (!specificationItem) {
        throw new ReportDataError(`Item not found: ${item}`, 404)
      }
      await authorizeSpecificationReportRead(
        runtime.authorization,
        runtime.context,
        specificationItem.specificationId,
      )
    })
    return await runSynchronousPdfGeneration(
      runtime.db,
      runtime.context,
      'requirements.deviation_review_pdf_report',
      request.signal,
      async ({ capacity, itemLimit }) => {
        const data = await observeGeneratedOutputStage('data', async () => {
          await assertRequirementReportItemLimit(runtime.db, id, {
            collection: 'versions',
            createItemLimitError: createPdfItemLimitError,
            maxItems: itemLimit,
          })
          return collectDeviationForReport(runtime.db, id, item, locale)
        })
        const label = getReportLabels(locale).filenames.deviationReview
        return renderReportModelPdfResponse(
          buildDeviationReviewReport(data, locale),
          locale,
          `${label} ${data.requirementUniqueId}.pdf`,
          capacity,
        )
      },
    )
  } catch (error) {
    return reportErrorResponse(error, request)
  }
}

export const GET = observeGeneratedOutputRequest(
  'requirements.deviation_review_pdf_report',
  getHandler,
)
