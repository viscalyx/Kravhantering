import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getSuggestion } from '@/lib/dal/improvement-suggestions'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  businessTextSchema,
  idParamSchema,
  parseRouteParams,
} from '@/lib/http/validation'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { authorize } from '@/lib/requirements/service-shared'
import { readSuggestionImplementation } from '@/lib/requirements/suggestion-implementation'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

const suggestionUpdateSchema = z
  .object({
    content: businessTextSchema,
  })
  .strict()

async function getHandler(
  request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(params, idParamSchema)
  if (!parsedParams.ok) return parsedParams.response
  const { id } = parsedParams.data
  const runtime = await createRequirementsRestRuntime(request)

  try {
    await authorize(
      runtime.authorization,
      { kind: 'get_improvement_suggestion', suggestionId: id },
      runtime.context,
    )
    const item = await getSuggestion(runtime.db, id)
    const {
      implementationRecordedAt: _recordedAt,
      implementingRequirementVersionId: _versionId,
      implementingVersionNumber: _versionNumber,
      implementingVersionStatusId: _statusId,
      implementingVersionStatusNameEn: _statusNameEn,
      implementingVersionStatusNameSv: _statusNameSv,
      ...suggestion
    } = item
    return NextResponse.json({
      ...suggestion,
      implementation: await readSuggestionImplementation(
        runtime.authorization,
        runtime.context,
        item,
      ),
    })
  } catch (error) {
    if (isRequirementsServiceError(error)) {
      const { body, status } = toHttpErrorPayload(error)
      return NextResponse.json(body, { status })
    }
    throw error
  }
}

export const GET = withRestResponsePolicy(getHandler)

export const PUT = secureMutationRoute({
  bodySchema: suggestionUpdateSchema,
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof suggestionUpdateSchema>,
    { id: number }
  >({
    fromParams: params => ({
      kind: 'manage_suggestion',
      operation: 'edit',
      suggestionId: params.id,
    }),
  }),
  handler: async ({ body, context, params, request }) => {
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      await service.manageSuggestion(context, {
        operation: 'edit',
        suggestionId: params.id,
        content: body.content,
        responseFormat: 'json',
      })
      return NextResponse.json({ ok: true })
    } catch (error) {
      if (isRequirementsServiceError(error)) {
        const { body, status } = toHttpErrorPayload(error)
        return NextResponse.json(body, { status })
      }
      logSanitizedError('Failed to update improvement suggestion', error)
      return NextResponse.json(
        reportSqlFailure(error, {
          source: 'rest',
          operation: 'improvement-suggestions/[id]',
        }) ?? { error: 'Failed to update improvement suggestion' },
        { status: 500 },
      )
    }
  },
})

export const DELETE = secureMutationRoute({
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<unknown, { id: number }>(({ params }) => ({
    kind: 'manage_suggestion',
    operation: 'delete',
    suggestionId: params.id,
  })),
  handler: async ({ context, params, request }) => {
    try {
      const { service } = await createRequirementsRestRuntime(request, {
        context,
      })
      await service.manageSuggestion(context, {
        operation: 'delete',
        suggestionId: params.id,
        responseFormat: 'json',
      })
      return NextResponse.json({ ok: true })
    } catch (error) {
      if (isRequirementsServiceError(error)) {
        const { body, status } = toHttpErrorPayload(error)
        return NextResponse.json(body, { status })
      }
      logSanitizedError('Failed to delete improvement suggestion', error)
      return NextResponse.json(
        reportSqlFailure(error, {
          source: 'rest',
          operation: 'improvement-suggestions/[id]',
        }) ?? { error: 'Failed to delete improvement suggestion' },
        { status: 500 },
      )
    }
  },
})
