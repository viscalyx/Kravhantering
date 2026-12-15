import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  SUGGESTION_DISMISSED,
  SUGGESTION_RESOLVED,
} from '@/lib/dal/improvement-suggestions'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { businessTextSchema, idParamSchema } from '@/lib/http/validation'
import { getSuggestionReviewOperation } from '@/lib/observability/review-operations'
import { getReviewAttempt } from '@/lib/observability/write-attempt'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

export const dynamic = 'force-dynamic'

const resolutionBodySchema = z
  .object({
    resolution: z.union([
      z.literal(SUGGESTION_RESOLVED),
      z.literal(SUGGESTION_DISMISSED),
    ]),
    resolutionMotivation: businessTextSchema,
    implementingRequirementVersionId: z.number().int().positive().optional(),
    resolvedBy: businessTextSchema.optional(),
  })
  .strict()

function getSuggestionResolutionOperation(
  resolution: z.infer<typeof resolutionBodySchema>['resolution'],
) {
  return resolution === SUGGESTION_RESOLVED ? 'resolve' : 'dismiss'
}

export const POST = secureMutationRoute({
  errorMessage: 'Failed to record resolution',
  bodySchema: resolutionBodySchema,
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof resolutionBodySchema>,
    { id: number }
  >(({ body, params }) => {
    const operation = getSuggestionResolutionOperation(body.resolution)
    getReviewAttempt()?.setOperation(getSuggestionReviewOperation(operation))
    return {
      kind: 'manage_suggestion',
      operation,
      suggestionId: params.id,
    }
  }),
  handler: async ({ body, context, params, request }) => {
    const operation = getSuggestionResolutionOperation(body.resolution)
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    await service.manageSuggestion(context, {
      operation,
      suggestionId: params.id,
      resolutionMotivation: body.resolutionMotivation,
      implementingRequirementVersionId: body.implementingRequirementVersionId,
      resolvedBy: body.resolvedBy,
      responseFormat: 'json',
    })
    return NextResponse.json({ ok: true })
  },
})
