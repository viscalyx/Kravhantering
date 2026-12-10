import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getApplicationSettings } from '@/lib/dal/application-settings'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema } from '@/lib/http/validation'
import { importOperations } from '@/lib/observability/import-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { requirementImportBudgetFromSettings } from '@/lib/requirements/import-budget'
import {
  readRequirementImportRequest,
  requirementImportHttpErrorResponse,
} from '@/lib/requirements/import-http'
import {
  buildImportPreviewBodySchema,
  importPreviewBodySchema,
} from '@/lib/requirements/import-schema'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

const paramsSchema = z
  .object({
    id: idParamSchema.shape.id,
  })
  .strict()
const bodySchema = importPreviewBodySchema.omit({ areaId: true })

type Body = z.infer<typeof bodySchema>
type Params = z.infer<typeof paramsSchema>

export const POST = secureMutationRoute<Body, Params>({
  bodyReader: async ({ request }) => {
    const db = await getRequestSqlServerDataSource()
    const budget = requirementImportBudgetFromSettings(
      await getApplicationSettings(db),
    )
    return readRequirementImportRequest(request, {
      budget,
      content: body => (body as { payload?: unknown })?.payload,
      schema: buildImportPreviewBodySchema(budget).omit({ areaId: true }),
    })
  },
  paramsSchema,
  policy: requirementsMutationPolicy<Body, Params>({
    fromParams: params => ({
      kind: 'manage_specification_local_requirement',
      operation: 'create',
      specificationId: params.id,
    }),
  }),
  observe: observeRestWrite(importOperations.specification.preview),
  handler: async ({ body, context, params, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const preview = await service.previewSpecificationLocalImport(context, {
        locale: body.locale,
        payload: body.payload,
        specificationId: params.id,
      })
      attempt?.setStage('response')
      return NextResponse.json(preview)
    } catch (error) {
      return requirementImportHttpErrorResponse(error, context)
    }
  },
})
