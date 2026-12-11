import { NextResponse } from 'next/server'
import type { z } from 'zod'
import { getApplicationSettings } from '@/lib/dal/application-settings'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema, positiveIntegerSchema } from '@/lib/http/validation'
import { importOperations } from '@/lib/observability/import-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { requirementImportBudgetFromSettings } from '@/lib/requirements/import-budget'
import {
  readRequirementImportRequest,
  requirementImportHttpErrorResponse,
} from '@/lib/requirements/import-http'
import {
  buildImportExecuteBodySchema,
  importExecuteBodySchema,
} from '@/lib/requirements/import-schema'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

const paramsSchema = idParamSchema
const bodySchema = importExecuteBodySchema
  .omit({ areaId: true })
  .extend({ agreementId: positiveIntegerSchema.optional() })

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
      content: body => ({ rows: (body as { rows?: unknown })?.rows }),
      schema: buildImportExecuteBodySchema(budget)
        .omit({ areaId: true })
        .extend({ agreementId: positiveIntegerSchema.optional() }),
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
  observe: observeRestWrite(importOperations.specification.execute),
  handler: async ({ body, context, params, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const result = await service.executeSpecificationLocalImport(context, {
        ...body,
        specificationId: params.id,
      })
      attempt?.setStage('response')
      return NextResponse.json(result, {
        status: 201,
      })
    } catch (error) {
      return requirementImportHttpErrorResponse(error, context)
    }
  },
})
