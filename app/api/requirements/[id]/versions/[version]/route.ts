import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  parseRouteParams,
  positiveIntegerStringSchema,
  refOrPositiveIntegerSegmentSchema,
} from '@/lib/http/validation'
import { internalError } from '@/lib/requirements/errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { toHttpErrorPayload } from '@/lib/requirements/service'
import type { RequirementVersionResponse } from '@/lib/requirements/types'
import { parseRequirementRef } from '../../../parse-requirement-ref'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string; version: string }>

const versionParamsSchema = z
  .object({
    id: refOrPositiveIntegerSegmentSchema,
    version: positiveIntegerStringSchema,
  })
  .strict()

async function getHandler(
  _request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(params, versionParamsSchema)
  if (!parsedParams.ok) return parsedParams.response
  const { id, version } = parsedParams.data

  try {
    const { context, service } = await createRequirementsRestRuntime(_request)
    const ref = parseRequirementRef(id)
    const result = await service.getRequirement(context, {
      ...ref,
      versionNumber: Number(version),
      view: 'version',
    })
    const versionDetail = result.version
    if (!versionDetail) {
      throw internalError(
        `Version ${version} was not returned for requirement ${id}`,
      )
    }

    const responseBody: RequirementVersionResponse = {
      uniqueId: result.requirement.uniqueId,
      version: versionDetail,
    }

    return NextResponse.json(responseBody)
  } catch (error) {
    const { body, status } = toHttpErrorPayload(error)
    return NextResponse.json(body, { status })
  }
}

export const GET = withRestResponsePolicy(getHandler)
