import { type NextRequest, NextResponse } from 'next/server'
import { createElement } from 'react'
import {
  rfiListExportQuerySchema,
  specificationRfiListParamsSchema,
} from '@/app/api/rfi-questions/_schemas'
import { getSpecificationById } from '@/lib/dal/requirements-specifications'
import { getSpecificationRfiList } from '@/lib/dal/rfi-questions'
import {
  observeGeneratedOutputError,
  observeGeneratedOutputRequest,
  observeGeneratedOutputStage,
  setGeneratedOutputRequestCorrelation,
} from '@/lib/generated-output/observe'
import { runBoundedStructuredOutput } from '@/lib/generated-output/structured-runner'
import { csvContentDisposition } from '@/lib/http/content-disposition'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { parseRouteParams, parseSearchParams } from '@/lib/http/validation'
import { applyResponseCorrelationHeaders } from '@/lib/observability/request-ids'
import { renderPdfResponse } from '@/lib/pdf/server-response'
import {
  createPdfItemLimitError,
  runSynchronousPdfGeneration,
  synchronousPdfErrorResponse,
} from '@/lib/pdf/synchronous-generation'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { authorize } from '@/lib/requirements/service-shared'
import {
  buildSpecificationRfiListCsv,
  default as SpecificationRfiListPdfRenderer,
} from '@/lib/rfi/rfi-list-export'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

function errorResponse(error: unknown) {
  const { body, status } = toHttpErrorPayload(error)
  return NextResponse.json(body, {
    status,
  })
}

async function getHandler(
  request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(
    params,
    specificationRfiListParamsSchema,
  )
  if (!parsedParams.ok) return parsedParams.response
  const parsedQuery = parseSearchParams(
    request.nextUrl.searchParams,
    rfiListExportQuerySchema,
  )
  if (!parsedQuery.ok) return parsedQuery.response

  const { id } = parsedParams.data
  const query = parsedQuery.data
  const runtime = await createRequirementsRestRuntime(request)
  setGeneratedOutputRequestCorrelation(runtime.context)
  try {
    const specification = await getSpecificationById(runtime.db, id)
    if (!specification) {
      return applyResponseCorrelationHeaders(
        NextResponse.json(
          { error: 'Specification not found' },
          { status: 404 },
        ),
        runtime.context,
      )
    }

    await authorize(
      runtime.authorization,
      { kind: 'get_specification_items', specificationId: specification.id },
      runtime.context,
    )

    const exportMeta = {
      name: specification.name,
      specificationCode: specification.specificationCode,
    }
    const label = query.locale === 'sv' ? 'RFI-frågelista' : 'RFI question list'
    const baseFilename = `${label} ${specification.name} ${specification.specificationCode}`

    if (query.format === 'pdf') {
      const response = await runSynchronousPdfGeneration(
        runtime.db,
        runtime.context,
        'requirements.rfi_list_pdf_export',
        request.signal,
        async ({ capacity, itemLimit }) => {
          const list = await observeGeneratedOutputStage('data', async () => {
            return getSpecificationRfiList(runtime.db, specification.id, {
              createItemLimitError: createPdfItemLimitError,
              maxItems: itemLimit,
            })
          })
          return renderPdfResponse(
            createElement(SpecificationRfiListPdfRenderer, {
              list,
              locale: query.locale,
              specification: exportMeta,
            }),
            `${baseFilename}.pdf`,
            { capacity },
          )
        },
      )
      return applyResponseCorrelationHeaders(response, runtime.context)
    }

    const response = await runBoundedStructuredOutput({
      db: runtime.db,
      context: runtime.context,
      operation: 'requirements.rfi_list_csv_export',
      output: 'csv',
      requestSignal: request.signal,
      headers: {
        'Content-Disposition': csvContentDisposition(`${baseFilename}.csv`),
      },
      collect: async ({ maxItems, signal, itemLimitError }) => {
        const list = await getSpecificationRfiList(
          runtime.db,
          specification.id,
          { maxItems, createItemLimitError: itemLimitError },
        )
        signal.throwIfAborted()
        return buildSpecificationRfiListCsv(exportMeta, list, query.locale)
      },
    })
    return applyResponseCorrelationHeaders(response, runtime.context)
  } catch (error) {
    return observeGeneratedOutputError(
      error,
      applyResponseCorrelationHeaders(
        synchronousPdfErrorResponse(error, request) ?? errorResponse(error),
        runtime.context,
      ),
    )
  }
}

export const GET = withRestResponsePolicy(
  (request: NextRequest, args: { params: Params }) => {
    const formats = request.nextUrl.searchParams.getAll('format')
    const format = rfiListExportQuerySchema.shape.format.safeParse(
      formats.length > 1 ? formats : formats[0],
    )
    if (!format.success) return getHandler(request, args)

    return observeGeneratedOutputRequest(
      `requirements.rfi_list_${format.data}_export`,
      getHandler,
    )(request, args)
  },
)
