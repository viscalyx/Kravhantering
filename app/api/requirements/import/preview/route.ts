import { NextResponse } from 'next/server'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { importOperations } from '@/lib/observability/import-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { validationError } from '@/lib/requirements/errors'
import {
  createRequirementImportBodyReader,
  requirementImportHttpErrorResponse,
} from '@/lib/requirements/import-http'
import {
  buildImportPreviewBodySchema,
  type ImportPreviewBody,
} from '@/lib/requirements/import-schema'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

export const POST = secureMutationRoute<ImportPreviewBody>({
  bodyReader: createRequirementImportBodyReader({
    content: body => (body as { payload?: unknown })?.payload,
    schema: buildImportPreviewBodySchema,
  }),
  policy: requirementsMutationPolicy<ImportPreviewBody>(({ body }) => ({
    areaId: body.areaId,
    kind: 'manage_requirement',
    operation: 'create',
  })),
  observe: observeRestWrite(importOperations.library.preview),
  handler: async ({ body, context, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      if (!body.areaId) {
        throw validationError('areaId is required for library import preview')
      }
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const preview = await service.previewLibraryImport(context, {
        areaId: body.areaId,
        locale: body.locale,
        payload: body.payload,
      })
      attempt?.setStage('response')
      return NextResponse.json(preview)
    } catch (error) {
      return requirementImportHttpErrorResponse(error, context)
    }
  },
})
