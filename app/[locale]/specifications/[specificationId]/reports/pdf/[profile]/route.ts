import type { NextRequest } from 'next/server'
import { z } from 'zod'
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
import {
  parseSearchParams,
  positiveIntegerStringSchema,
} from '@/lib/http/validation'
import { observeCapacity } from '@/lib/observability/capacity'
import {
  createPdfItemLimitError,
  runSynchronousPdfGeneration,
} from '@/lib/pdf/synchronous-generation'
import { ReportDataError } from '@/lib/reports/data/server'
import { collectCompleteSpecificationOutputData } from '@/lib/reports/data/specification-output'
import { getReportLabels } from '@/lib/reports/report-labels'
import {
  getSpecificationReportProfileForLifecycleStatus,
  parseSpecificationReportProfile,
} from '@/lib/reports/specification-profiles'
import { buildSpecificationProfileReport } from '@/lib/reports/templates/specification-profile-template'

export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: ReportRouteParams<{ profile: string; specificationId: string }>
  },
) {
  const { locale, profile: rawProfile, specificationId } = await params
  const profile = parseSpecificationReportProfile(rawProfile)
  if (!profile) {
    return reportErrorResponse(
      new ReportDataError('Invalid report profile', 400),
      request,
    )
  }

  return observeGeneratedOutputRequest(
    `requirements.specification_${profile}_pdf`,
    generateProfilePdf,
  )(request, locale, profile, specificationId)
}

async function generateProfilePdf(
  request: NextRequest,
  locale: string,
  profile: NonNullable<ReturnType<typeof parseSpecificationReportProfile>>,
  specificationId: string,
) {
  try {
    const queryParams = new URLSearchParams(request.nextUrl.searchParams)
    const parsedQuery = parseSearchParams(
      queryParams,
      z
        .object({ agreementId: positiveIntegerStringSchema.optional() })
        .strict(),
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

    if (
      getSpecificationReportProfileForLifecycleStatus(
        specification.specificationLifecycleStatusId,
      ) !== profile
    ) {
      throw new ReportDataError(
        'Report profile is not available for this specification lifecycle status',
        409,
      )
    }

    return await runSynchronousPdfGeneration(
      runtime.db,
      runtime.context,
      `requirements.specification_${profile}_pdf`,
      request.signal,
      async ({ capacity, itemLimit, signal }) => {
        const data = await observeGeneratedOutputStage('data', async () => {
          return collectCompleteSpecificationOutputData(
            runtime.db,
            specification.id,
            {
              createItemLimitError: createPdfItemLimitError,
              agreementId: parsedQuery.data.agreementId,
              maxItems: itemLimit,
              signal,
            },
          )
        })
        const labels = getReportLabels(locale).columns
        const title =
          profile === 'procurement'
            ? labels.procurementReportTitle
            : profile === 'management'
              ? labels.managementReportTitle
              : labels.progressReportTitle

        return observeCapacity(
          {
            request,
            correlationId: runtime.context.correlationId,
            requestId: runtime.context.requestId,
            operation: 'reports.specification_pdf_render',
            source: 'rest',
            metrics: { item_count: data.items.length },
          },
          () =>
            renderReportModelPdfResponse(
              buildSpecificationProfileReport(data, profile, locale),
              locale,
              `${title} ${data.specification.name} ${data.specification.specificationCode}.pdf`,
              capacity,
            ),
        )
      },
    )
  } catch (error) {
    return reportErrorResponse(error, request)
  }
}
