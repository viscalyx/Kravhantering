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
import {
  getWriteAttempt,
  observeWriteAttempt,
} from '@/lib/observability/write-attempt'
import {
  readWriteIngressStart,
  unclassifiedTransitionOperation,
} from '@/lib/observability/write-ingress'
import { isRequirementPublishedStatus } from '@/lib/requirements/lifecycle'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { parseRequirementRef } from '../../requirements/parse-requirement-ref'

export const dynamic = 'force-dynamic'

const requirementRefParamsSchema = z
  .object({
    id: refOrPositiveIntegerSegmentSchema,
  })
  .strict()

const transitionBodySchema = z
  .object({
    statusId: positiveIntegerSchema,
  })
  .strict()

export const POST = secureMutationRoute({
  bodySchema: transitionBodySchema,
  errorMessage: 'An internal error occurred',
  observe: (request, invoke) =>
    observeWriteAttempt(
      request,
      unclassifiedTransitionOperation,
      invoke,
      readWriteIngressStart(request),
    ),
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof transitionBodySchema>,
    z.infer<typeof requirementRefParamsSchema>
  >(({ body, params }) => {
    if (!isRequirementPublishedStatus(body.statusId))
      getWriteAttempt()?.exclude()
    return {
      ...parseRequirementRef(params.id),
      kind: 'transition_requirement',
      toStatusId: body.statusId,
    }
  }),
  handler: async ({ body, context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const result = await service.transitionRequirement(context, {
      ...parseRequirementRef(params.id),
      responseFormat: 'json',
      toStatusId: body.statusId,
    })
    getWriteAttempt()?.setStage('response')
    return NextResponse.json({
      id: result.detail.id,
      uniqueId: result.detail.uniqueId,
      version: result.version,
    })
  },
})
