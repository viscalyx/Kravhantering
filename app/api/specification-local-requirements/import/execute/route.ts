import { NextResponse } from 'next/server'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { importOperations } from '@/lib/observability/import-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import {
  createRequirementImportBodyReader,
  requirementImportHttpErrorResponse,
} from '@/lib/requirements/import-http'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import {
  type SpecificationImportExecuteBody as Body,
  buildSpecificationImportExecuteBodySchema,
} from '../_shared'

export const POST = secureMutationRoute<Body>({
  bodyReader: createRequirementImportBodyReader({
    content: body => ({ rows: (body as { rows?: unknown })?.rows }),
    schema: buildSpecificationImportExecuteBodySchema,
  }),
  policy: requirementsMutationPolicy<Body>(({ body }) => ({
    kind: 'manage_specification_local_requirement',
    operation: 'create',
    specificationId: body.specificationId,
  })),
  observe: observeRestWrite(importOperations.specification.execute),
  handler: async ({ body, context, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const result = await service.executeSpecificationLocalImport(context, {
        locale: body.locale,
        previewToken: body.previewToken,
        rows: body.rows,
        specificationId: body.specificationId,
        ...(body.agreementId === undefined
          ? {}
          : { agreementId: body.agreementId }),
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
