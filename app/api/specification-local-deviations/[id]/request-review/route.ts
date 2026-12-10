import { NextResponse } from 'next/server'
import { requestSpecificationLocalReview } from '@/lib/dal/deviations'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { readOptionalAgreementContext } from '@/lib/http/agreement-context'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema } from '@/lib/http/validation'
import { requireHumanActorSnapshot } from '@/lib/requirements/auth'

export const dynamic = 'force-dynamic'

export const POST = secureMutationRoute({
  bodyReader: readOptionalAgreementContext,
  errorMessage: 'Failed to request review',
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<unknown, { id: number }>({
    fromParams: params => ({
      deviationKind: 'specification-local',
      deviationId: params.id,
      kind: 'manage_deviation',
      operation: 'request_review',
    }),
  }),
  handler: async ({ body, context, db: authorizedDb, params }) => {
    requireHumanActorSnapshot(context)
    const db = authorizedDb ?? (await getRequestSqlServerDataSource())
    await requestSpecificationLocalReview(db, params.id, {
      agreementId: body?.agreementId,
    })
    return NextResponse.json({ ok: true })
  },
})
