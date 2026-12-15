import { NextResponse } from 'next/server'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema } from '@/lib/http/validation'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

export const dynamic = 'force-dynamic'

export const POST = secureMutationRoute({
  errorMessage: 'Failed to revert to draft',
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<unknown, { id: number }>(({ params }) => ({
    kind: 'manage_suggestion',
    operation: 'revert_to_draft',
    suggestionId: params.id,
  })),
  handler: async ({ context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    await service.manageSuggestion(context, {
      operation: 'revert_to_draft',
      suggestionId: params.id,
      responseFormat: 'json',
    })
    return NextResponse.json({ ok: true })
  },
})
