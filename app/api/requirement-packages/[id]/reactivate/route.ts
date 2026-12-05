import { NextResponse } from 'next/server'
import { recordAllowedActionAuditEvent } from '@/lib/audit/action-audit'
import { reactivateRequirementPackage } from '@/lib/dal/requirement-packages'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema } from '@/lib/http/validation'
import { requireRequirementPackagePermission } from '@/lib/requirements/requirement-package-permissions'

export const POST = secureMutationRoute({
  paramsSchema: idParamSchema,
  policy: contextMutationPolicy(
    'requirement_package.reactivate',
    ({ context }) => {
      requireRequirementPackagePermission(
        context,
        'requirement_package.reactivate',
      )
    },
  ),
  handler: async ({ context, params }) => {
    const db = await getRequestSqlServerDataSource()
    const requirementPackage = await reactivateRequirementPackage(db, params.id)
    if (!requirementPackage) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    await recordAllowedActionAuditEvent(db, context, {
      action: 'requirement_package.reactivate',
      targetId: params.id,
      targetKind: 'requirement_package',
    })
    return NextResponse.json(requirementPackage)
  },
})
