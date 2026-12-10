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
  type SpecificationImportPreviewBody as Body,
  buildSpecificationImportPreviewBodySchema,
} from '../_shared'

export const POST = secureMutationRoute<Body>({
  bodyReader: createRequirementImportBodyReader({
    content: body => (body as { payload?: unknown })?.payload,
    schema: buildSpecificationImportPreviewBodySchema,
  }),
  policy: requirementsMutationPolicy<Body>(({ body }) => ({
    kind: 'manage_specification_local_requirement',
    operation: 'create',
    specificationId: body.specificationId,
  })),
  observe: observeRestWrite(importOperations.specification.preview),
  handler: async ({ body, context, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const preview = await service.previewSpecificationLocalImport(context, {
        locale: body.locale,
        payload: body.payload,
        specificationId: body.specificationId,
      })
      attempt?.setStage('response')
      return NextResponse.json(preview)
    } catch (error) {
      return requirementImportHttpErrorResponse(error, context)
    }
  },
})
