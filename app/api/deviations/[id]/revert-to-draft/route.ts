import { NextResponse } from 'next/server'
import { revertToDraft } from '@/lib/dal/deviations'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { readOptionalAgreementContext } from '@/lib/http/agreement-context'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { idParamSchema } from '@/lib/http/validation'
import { requireHumanActorSnapshot } from '@/lib/requirements/auth'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'

export const dynamic = 'force-dynamic'

export const POST = secureMutationRoute({
  bodyReader: readOptionalAgreementContext,
  errorMessage: 'Failed to revert to draft',
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<unknown, { id: number }>({
    fromParams: params => ({
      deviationKind: 'library',
      deviationId: params.id,
      kind: 'manage_deviation',
      operation: 'revert_to_draft',
    }),
  }),
  handler: async ({ body, context, db: authorizedDb, params }) => {
    try {
      requireHumanActorSnapshot(context)
      const db = authorizedDb ?? (await getRequestSqlServerDataSource())
      await revertToDraft(db, params.id, { agreementId: body?.agreementId })
      return NextResponse.json({ ok: true })
    } catch (error) {
      if (isRequirementsServiceError(error)) {
        const { body, status } = toHttpErrorPayload(error)
        return NextResponse.json(body, { status })
      }
      logSanitizedError('Failed to revert deviation to draft', error)
      return NextResponse.json(
        reportSqlFailure(error, {
          source: 'rest',
          operation: 'deviations/[id]/revert-to-draft',
        }) ?? { error: 'Failed to revert to draft' },
        { status: 500 },
      )
    }
  },
})
