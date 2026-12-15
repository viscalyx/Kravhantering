import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withPrivilegedMutationAudit } from '@/lib/admin/privileged-audit'
import { removeAiSafetyRuleTerms } from '@/lib/dal/ai-safety-rules'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { positiveIntegerSchema } from '@/lib/http/validation'

const removeTermsSchema = z
  .object({
    termIds: z.array(positiveIntegerSchema).min(1).max(100),
  })
  .strict()

export const POST = secureMutationRoute({
  bodySchema: removeTermsSchema,
  policy: adminMutationPolicy(),
  protectedSqlErrors: true,
  handler: async ({ body, context }) => {
    const db = await getRequestSqlServerDataSource()
    const result = await withPrivilegedMutationAudit(context, audit =>
      removeAiSafetyRuleTerms(db, body.termIds, {
        audit: executor =>
          audit(executor, {
            changedFields: ['isActive', 'deleted'],
            itemCount: body.termIds.length,
            operation: 'delete',
            resourceId: 'batch',
            resourceType: 'ai_safety_rule_term',
          }),
      }),
    )

    return NextResponse.json(result)
  },
})
