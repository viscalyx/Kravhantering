import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

import { getSpecificationById } from '@/lib/dal/requirements-specifications'
import {
  createCsvItemLimitError,
  runBoundedCsvOutput,
} from '@/lib/generated-output/csv-runner'
import {
  observeGeneratedOutputError,
  observeGeneratedOutputRequest,
  setGeneratedOutputRequestCorrelation,
} from '@/lib/generated-output/observe'
import { csvContentDisposition } from '@/lib/http/content-disposition'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  idParamSchema,
  localeSchema,
  parseRouteParams,
  parseSearchParams,
  positiveIntegerStringSchema,
} from '@/lib/http/validation'
import { applyResponseCorrelationHeaders } from '@/lib/observability/request-ids'
import { ReportDataError } from '@/lib/reports/data/server'
import { visitSpecificationOutputPages } from '@/lib/reports/data/specification-output'
import { getReportLabels } from '@/lib/reports/report-labels'
import { createSpecificationCsvFormatter } from '@/lib/reports/specification-csv'
import {
  canExportProcurementCsvForLifecycleStatus,
  parseSpecificationCsvProfile,
} from '@/lib/reports/specification-profiles'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { authorize } from '@/lib/requirements/service-shared'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

const specificationParamSchema = idParamSchema

const exportQuerySchema = z
  .object({
    agreementId: positiveIntegerStringSchema.optional(),
    locale: localeSchema.optional().default('en'),
    profile: z.enum(['procurement', 'full']),
  })
  .strict()

function errorResponse(error: unknown) {
  if (error instanceof ReportDataError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }

  const { body, status } = toHttpErrorPayload(error)
  return NextResponse.json(body, {
    status,
  })
}

async function getHandler(
  request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(params, specificationParamSchema)
  if (!parsedParams.ok) {
    return parsedParams.response
  }
  const parsedQuery = parseSearchParams(
    request.nextUrl.searchParams,
    exportQuerySchema,
  )
  if (!parsedQuery.ok) {
    return parsedQuery.response
  }

  const { id } = parsedParams.data
  const profile = parseSpecificationCsvProfile(parsedQuery.data.profile)
  if (!profile) {
    return NextResponse.json(
      { error: 'Invalid export profile' },
      { status: 400 },
    )
  }

  const query = parsedQuery.data
  const runtime = await createRequirementsRestRuntime(request)
  setGeneratedOutputRequestCorrelation(runtime.context)
  try {
    const specification = await getSpecificationById(runtime.db, id)
    if (!specification) {
      throw new ReportDataError(`Specification not found: ${id}`, 404)
    }

    await authorize(
      runtime.authorization,
      { kind: 'get_specification_items', specificationId: specification.id },
      runtime.context,
    )

    if (
      profile === 'procurement' &&
      !canExportProcurementCsvForLifecycleStatus(
        specification.specificationLifecycleStatusId,
      )
    ) {
      throw new ReportDataError(
        'Tender CSV is only available for procurement specifications',
        409,
      )
    }

    const labels = getReportLabels(query.locale).columns
    const title =
      profile === 'procurement'
        ? labels.procurementCsvTitle
        : labels.fullCsvExportTitle
    const formatter = createSpecificationCsvFormatter(profile, query.locale)
    const response = await runBoundedCsvOutput({
      context: runtime.context,
      db: runtime.db,
      generateRows: async ({ maxItems, signal, writeRow }) => {
        await visitSpecificationOutputPages(
          runtime.db,
          specification.id,
          async pageItems => {
            for (const item of pageItems) {
              await writeRow(() => formatter.serializeRow(item))
            }
          },
          {
            createItemLimitError: createCsvItemLimitError,
            agreementId: query.agreementId,
            maxItems,
            signal,
          },
        )
      },
      headers: formatter.headers,
      operation: 'requirements.specification_csv_export',
      requestSignal: request.signal,
      responseHeaders: {
        'Content-Disposition': csvContentDisposition(
          `${title} ${specification.name} ${specification.specificationCode}.csv`,
        ),
        'Content-Type': 'text/csv; charset=utf-8',
      },
    })
    return applyResponseCorrelationHeaders(response, runtime.context)
  } catch (error) {
    return observeGeneratedOutputError(
      error,
      applyResponseCorrelationHeaders(errorResponse(error), runtime.context),
    )
  }
}

export const GET = withRestResponsePolicy(
  observeGeneratedOutputRequest(
    'requirements.specification_csv_export',
    getHandler,
  ),
)
