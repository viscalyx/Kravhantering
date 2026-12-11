import type { NextRequest } from 'next/server'
import {
  authorizeSpecificationReportRead,
  createReportRuntime,
  observeReportAuthorization,
  type ReportRouteParams,
  reportErrorResponse,
  resolveReportSpecification,
} from '@/app/[locale]/requirements/reports/pdf/route-helpers'
import { renderReportModelPdfResponse } from '@/components/reports/pdf/report-response'
import {
  observeGeneratedOutputRequest,
  observeGeneratedOutputStage,
} from '@/lib/generated-output/observe'
import { parseSearchParams } from '@/lib/http/validation'
import {
  createPdfItemLimitError,
  runSynchronousPdfGeneration,
} from '@/lib/pdf/synchronous-generation'
import { collectSpecificationTraceabilityData } from '@/lib/reports/data/specification-traceability'
import { getReportLabels } from '@/lib/reports/report-labels'
import { buildSpecificationTraceabilityReport } from '@/lib/reports/templates/specification-traceability-template'
import { specificationItemQueryStateSchema } from '@/lib/requirements/specification-item-query'

export const dynamic = 'force-dynamic'

async function getHandler(
  request: NextRequest,
  { params }: { params: ReportRouteParams<{ specificationId: string }> },
) {
  const { locale, specificationId } = await params

  try {
    const queryParams = new URLSearchParams(request.nextUrl.searchParams)
    queryParams.set('locale', locale)
    const parsedQuery = parseSearchParams(
      queryParams,
      specificationItemQueryStateSchema,
    )
    if (!parsedQuery.ok) return parsedQuery.response
    const runtime = await createReportRuntime(request)
    const specification = await observeReportAuthorization(async () => {
      const specification = await resolveReportSpecification(
        runtime.db,
        specificationId,
      )
      await authorizeSpecificationReportRead(
        runtime.authorization,
        runtime.context,
        specification.id,
      )
      return specification
    })

    return await runSynchronousPdfGeneration(
      runtime.db,
      runtime.context,
      'requirements.specification_traceability_pdf',
      request.signal,
      async ({ capacity, itemLimit, signal }) => {
        const data = await observeGeneratedOutputStage('data', async () => {
          return collectSpecificationTraceabilityData(
            runtime.db,
            specification,
            parsedQuery.data,
            {
              createItemLimitError: createPdfItemLimitError,
              maxItems: itemLimit,
              signal,
            },
          )
        })
        const label = getReportLabels(locale).filenames.traceability
        return renderReportModelPdfResponse(
          buildSpecificationTraceabilityReport(data, locale),
          locale,
          `${label} ${data.specification.name} ${data.specification.specificationCode}.pdf`,
          capacity,
        )
      },
    )
  } catch (error) {
    return reportErrorResponse(error, request)
  }
}

export const GET = observeGeneratedOutputRequest(
  'requirements.specification_traceability_pdf',
  getHandler,
)
