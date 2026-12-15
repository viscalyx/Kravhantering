import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  idParamSchema,
  parseRouteParams,
  positiveIntegerStringSchema,
} from '@/lib/http/validation'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string; localRequirementId: string }>

const graduationTargetAreasParamSchema = z
  .object({
    id: idParamSchema.shape.id,
    localRequirementId: positiveIntegerStringSchema,
  })
  .strict()

async function getHandler(
  request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(
    params,
    graduationTargetAreasParamSchema,
  )
  if (!parsedParams.ok) {
    return parsedParams.response
  }

  const { id, localRequirementId } = parsedParams.data

  try {
    const { context, service } = await createRequirementsRestRuntime(request)
    const payload = await service.listGraduationTargetAreas(context, {
      localRequirementId,
      responseFormat: 'json',
      specificationId: id,
    })

    return NextResponse.json({
      areas: payload.areas,
      ok: true,
    })
  } catch (error) {
    if (isRequirementsServiceError(error)) {
      const { body, status } = toHttpErrorPayload(error)
      return NextResponse.json(body, { status })
    }

    logSanitizedError(
      'Failed to list graduation target requirement areas',
      error,
    )
    return NextResponse.json(
      reportSqlFailure(error, {
        source: 'rest',
        operation:
          'requirements-specifications/[id]/local-requirements/[localRequirementId]/graduation-target-areas',
      }) ?? { error: 'Failed to list graduation target requirement areas' },
      { status: 500 },
    )
  }
}

export const GET = withRestResponsePolicy(getHandler)
