import { createElement } from 'react'
import { z } from 'zod'
import AccessReviewExportPdfRenderer from '@/components/access-review/AccessReviewExportPdfRenderer'
import { accessReviewExportFilename } from '@/lib/access-review/export-filenames'
import {
  accessReviewAuditActor,
  accessReviewServiceActor,
  recordAccessReviewAuthorizationDenied,
} from '@/lib/access-review/route-audit'
import {
  accessReviewErrorResponse,
  checkAccessReviewMutationRole,
} from '@/lib/access-review/route-helpers'
import { buildAccessReviewExport } from '@/lib/access-review/service'
import { recordSecurityEvent } from '@/lib/auth/audit'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { requestedReportDelivery } from '@/lib/generated-output/observation-contract'
import {
  observeGeneratedOutputError,
  observeGeneratedOutputStage,
} from '@/lib/generated-output/observe'
import { throwIfGenerationAborted } from '@/lib/generated-output/operation'
import { runBoundedStructuredOutput } from '@/lib/generated-output/structured-runner'
import {
  authenticatedMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema, localeSchema } from '@/lib/http/validation'
import { renderPdfResponse } from '@/lib/pdf/server-response'
import {
  createPdfItemLimitError,
  runSynchronousPdfGeneration,
  synchronousPdfErrorResponse,
} from '@/lib/pdf/synchronous-generation'

export const dynamic = 'force-dynamic'

const exportSchema = z
  .object({
    delivery: z.union([z.literal('json'), z.literal('pdf')]),
    locale: localeSchema.optional().default('sv'),
  })
  .strict()

export const POST = secureMutationRoute({
  bodySchema: exportSchema,
  generatedOutput: body => {
    const delivery = requestedReportDelivery(body)
    return delivery ? `admin.access_review_${delivery}_export` : undefined
  },
  paramsSchema: idParamSchema,
  policy: authenticatedMutationPolicy('access_review.export'),
  preParse: args =>
    checkAccessReviewMutationRole(args, {
      actionKind: 'access_review.export',
      reviewId: args.params.id,
    }),
  handler: async ({ body, context, params, request }) => {
    try {
      const actor = accessReviewServiceActor(context)
      const db = await getRequestSqlServerDataSource()
      if (body.delivery === 'pdf') {
        return await runSynchronousPdfGeneration(
          db,
          context,
          'admin.access_review_pdf_export',
          request.signal,
          async ({ capacity, itemLimit, signal }) => {
            const exportPayload = await observeGeneratedOutputStage(
              'data',
              async () => {
                return buildAccessReviewExport(
                  db,
                  params.id,
                  actor,
                  new Date(),
                  {
                    createItemLimitError: createPdfItemLimitError,
                    maxItems: itemLimit,
                  },
                )
              },
            )
            const response = await renderPdfResponse(
              createElement(AccessReviewExportPdfRenderer, {
                exportData: exportPayload,
                locale: body.locale,
              }),
              accessReviewExportFilename(exportPayload, 'pdf', body.locale),
              { capacity },
            )
            throwIfGenerationAborted(signal)
            recordExportSecurityEvent(
              body.delivery,
              exportPayload,
              params.id,
              context,
              request,
            )
            return response
          },
        )
      }
      return await runBoundedStructuredOutput({
        db,
        context,
        operation: 'admin.access_review_json_export',
        output: 'json',
        requestSignal: request.signal,
        collect: async ({ maxItems, itemLimitError }) => {
          const exportPayload = await buildAccessReviewExport(
            db,
            params.id,
            actor,
            new Date(),
            { maxItems, createItemLimitError: itemLimitError },
          )
          recordExportSecurityEvent(
            body.delivery,
            exportPayload,
            params.id,
            context,
            request,
          )
          return exportPayload
        },
      })
    } catch (error) {
      await recordAccessReviewAuthorizationDenied(
        context,
        request,
        {
          actionKind: 'access_review.export',
          delivery: body.delivery,
          reviewId: params.id,
        },
        error,
      )
      return observeGeneratedOutputError(
        error,
        synchronousPdfErrorResponse(error, request) ??
          accessReviewErrorResponse('Failed to export access review', error),
      )
    }
  },
})

function recordExportSecurityEvent(
  delivery: 'json' | 'pdf',
  exportPayload: Awaited<ReturnType<typeof buildAccessReviewExport>>,
  reviewId: number,
  context: Parameters<typeof accessReviewAuditActor>[0],
  request: Request,
): void {
  recordSecurityEvent({
    actor: accessReviewAuditActor(context),
    detail: {
      delivery,
      itemCount: exportPayload.run.summary.itemCount,
      reviewId,
      status: exportPayload.run.status,
    },
    event: 'access_review.exported',
    outcome: 'success',
    request: context.request ?? request,
  })
}
