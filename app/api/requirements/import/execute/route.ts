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
import {
  buildImportExecuteBodySchema,
  type ImportExecuteBody,
} from '@/lib/requirements/import-schema'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

export const POST = secureMutationRoute<ImportExecuteBody>({
  bodyReader: createRequirementImportBodyReader({
    content: body => ({ rows: (body as { rows?: unknown })?.rows }),
    schema: buildImportExecuteBodySchema,
  }),
  policy: requirementsMutationPolicy<ImportExecuteBody>(({ body }) => ({
    areaId: body.areaId,
    kind: 'manage_requirement',
    operation: 'create',
  })),
  observe: observeRestWrite(importOperations.library.execute),
  handler: async ({ body, context, request }) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('validation')
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      const result = await service.executeLibraryImport(context, {
        ...body,
        areaId: body.areaId,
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
