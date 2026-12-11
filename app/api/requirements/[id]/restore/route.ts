import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  positiveIntegerSchema,
  refOrPositiveIntegerSegmentSchema,
} from '@/lib/http/validation'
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

const restoreBodySchema = z
  .object({
    versionNumber: positiveIntegerSchema,
  })
  .strict()

export const POST = secureMutationRoute({
  observe: observeRestWrite(requirementWriteOperations.restore_version),
  bodySchema: restoreBodySchema,
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof restoreBodySchema>,
    z.infer<typeof requirementRefParamsSchema>
  >({
    fromParams: params => ({
      ...parseRequirementRef(params.id),
      kind: 'manage_requirement',
      operation: 'restore_version',
    }),
  }),
  handler: async ({ body, context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const { id } = params
    const { versionNumber } = body
    const ref = parseRequirementRef(id)
    const result = await service.manageRequirement(context, {
      ...ref,
      operation: 'restore_version',
      versionNumber,
    })
    getWriteAttempt()?.setStage('response')
    return NextResponse.json({ ok: true, version: result.result })
  },
})
