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
import { parseRequirementRef } from '../../parse-requirement-ref'

export const dynamic = 'force-dynamic'

const requirementRefParamsSchema = z
  .object({
    id: refOrPositiveIntegerSegmentSchema,
  })
  .strict()

export const POST = secureMutationRoute({
  observe: observeRestWrite(requirementWriteOperations.reactivate),
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    unknown,
    z.infer<typeof requirementRefParamsSchema>
  >(({ params }) => ({
    ...parseRequirementRef(params.id),
    kind: 'manage_requirement',
    operation: 'reactivate',
  })),
  handler: async ({ context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const { id } = params
    const ref = parseRequirementRef(id)
    await service.manageRequirement(context, {
      ...ref,
      operation: 'reactivate',
    })
    getWriteAttempt()?.setStage('response')
    return NextResponse.json({ ok: true })
  },
})
