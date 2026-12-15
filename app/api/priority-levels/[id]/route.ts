import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { runPrivilegedMutation } from '@/lib/admin/privileged-audit'
import {
  getLinkedRequirements,
  getPriorityLevelById,
  updatePriorityLevel,
} from '@/lib/dal/priority-levels'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  boundedDbStringSchema,
  idParamSchema,
  nonNegativeIntegerSchema,
  parseRouteParams,
  strictHexColorSchema,
} from '@/lib/http/validation'
import { nullableOptionalStatusIconNameSchema } from '@/lib/icons/status-icon-schema'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

const updatePriorityLevelSchema = z
  .object({
    assessmentCriteriaEn: boundedDbStringSchema.optional(),
    assessmentCriteriaSv: boundedDbStringSchema.optional(),
    color: strictHexColorSchema.optional(),
    descriptionEn: boundedDbStringSchema.optional(),
    descriptionSv: boundedDbStringSchema.optional(),
    iconName: nullableOptionalStatusIconNameSchema,
    nameEn: boundedDbStringSchema.optional(),
    nameSv: boundedDbStringSchema.optional(),
    sortOrder: nonNegativeIntegerSchema.optional(),
  })
  .strict()

async function getHandler(
  _request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(params, idParamSchema)
  if (!parsedParams.ok) return parsedParams.response
  const { id } = parsedParams.data
  const db = await getRequestSqlServerDataSource()
  const priorityLevel = await getPriorityLevelById(db, id)
  if (!priorityLevel) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const linkedRequirements = await getLinkedRequirements(db, id)
  return NextResponse.json({ priorityLevel, linkedRequirements })
}

export const GET = withSqlFailureResponse(getHandler)

export const PUT = secureMutationRoute({
  bodySchema: updatePriorityLevelSchema,
  paramsSchema: idParamSchema,
  policy: adminMutationPolicy(),
  handler: async ({ body, context, params }) => {
    const db = await getRequestSqlServerDataSource()
    return await runPrivilegedMutation(db, context, async (manager, audit) => {
      const priorityLevel = await updatePriorityLevel(manager, params.id, body)
      if (!priorityLevel) {
        return NextResponse.json({ error: 'Not found' }, { status: 404 })
      }
      await audit(manager, {
        changedFields: Object.keys(body),
        operation: 'update',
        resourceId: params.id,
        resourceType: 'priority_level',
      })
      return NextResponse.json(priorityLevel)
    })
  },
})
