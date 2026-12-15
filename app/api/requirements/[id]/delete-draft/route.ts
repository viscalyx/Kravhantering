import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { refOrPositiveIntegerSegmentSchema } from '@/lib/http/validation'
import { requirementWriteOperations } from '@/lib/observability/requirement-write-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import type { DeleteDraftResult } from '@/lib/requirements/types'
import { parseRequirementRef } from '../../parse-requirement-ref'

export const dynamic = 'force-dynamic'

const requirementRefParamsSchema = z
  .object({
    id: refOrPositiveIntegerSegmentSchema,
  })
  .strict()

const deletedDraftRequirementVersionSchema = z
  .object({
    type: z.literal('draftRequirementVersion'),
    requirementUniqueId: z.string(),
    versionNumber: z.number().int().positive(),
  })
  .strict()

const deletedRequirementSchema = z
  .object({
    type: z.literal('requirement'),
    requirementUniqueId: z.string(),
  })
  .strict()

const deleteDraftResultSchema = z
  .object({
    deleted: z
      .array(
        z.discriminatedUnion('type', [
          deletedDraftRequirementVersionSchema,
          deletedRequirementSchema,
        ]),
      )
      .min(1)
      .max(2),
  })
  .strict()

export const POST = secureMutationRoute({
  observe: observeRestWrite(requirementWriteOperations.delete_draft),
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    unknown,
    z.infer<typeof requirementRefParamsSchema>
  >(({ params }) => ({
    ...parseRequirementRef(params.id),
    kind: 'manage_requirement',
    operation: 'delete_draft',
  })),
  handler: async ({ context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const { id } = params
    const ref = parseRequirementRef(id)
    const result = await service.manageRequirement(context, {
      ...ref,
      operation: 'delete_draft',
    })
    const deleteResult: DeleteDraftResult = deleteDraftResultSchema.parse(
      result.result,
    )
    getWriteAttempt()?.setStage('response')
    return NextResponse.json(deleteResult)
  },
})
