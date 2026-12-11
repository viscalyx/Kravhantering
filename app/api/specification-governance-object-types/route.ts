import { NextResponse } from 'next/server'
import { z } from 'zod'
import { runPrivilegedMutation } from '@/lib/admin/privileged-audit'
import {
  createSpecificationGovernanceObjectType,
  listSpecificationGovernanceObjectTypes,
} from '@/lib/dal/specification-governance-object-types'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { boundedDbStringSchema } from '@/lib/http/validation'

const governanceObjectTypeSchema = z
  .object({
    nameEn: boundedDbStringSchema,
    nameSv: boundedDbStringSchema,
  })
  .strict()

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const governanceObjectTypes = await listSpecificationGovernanceObjectTypes(db)
  return NextResponse.json({ governanceObjectTypes })
}

export const GET = withSqlFailureResponse(getHandler)

export const POST = secureMutationRoute({
  bodySchema: governanceObjectTypeSchema,
  policy: adminMutationPolicy(),
  handler: async ({ body, context }) => {
    const db = await getRequestSqlServerDataSource()
    return await runPrivilegedMutation(db, context, async (manager, audit) => {
      const governanceObjectType =
        await createSpecificationGovernanceObjectType(manager, body)
      await audit(manager, {
        changedFields: Object.keys(body),
        operation: 'create',
        resourceId: governanceObjectType.id,
        resourceType: 'specification_governance_object_type',
      })
      return NextResponse.json(governanceObjectType, { status: 201 })
    })
  },
})
