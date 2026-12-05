import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  DEVIATION_APPROVED,
  DEVIATION_REJECTED,
  recordDecision,
} from '@/lib/dal/deviations'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  businessTextSchema,
  idParamSchema,
  positiveIntegerSchema,
} from '@/lib/http/validation'
import { requireHumanActorSnapshot } from '@/lib/requirements/auth'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { withSensitiveMutationAudit } from '@/lib/requirements/security-audit'

export const dynamic = 'force-dynamic'

const decisionBodySchema = z
  .object({
    agreementId: positiveIntegerSchema.optional(),
    decision: z.union([
      z.literal(DEVIATION_APPROVED),
      z.literal(DEVIATION_REJECTED),
    ]),
    decisionMotivation: businessTextSchema,
    conditions: z.string().trim().max(10000).nullable().optional(),
    validThrough: z.iso.date().nullable().optional(),
  })
  .strict()

export const POST = secureMutationRoute({
  bodySchema: decisionBodySchema,
  errorMessage: 'Failed to record decision',
  paramsSchema: idParamSchema,
  policy: requirementsMutationPolicy<unknown, { id: number }>({
    fromParams: params => ({
      deviationKind: 'library',
      deviationId: params.id,
      kind: 'manage_deviation',
      operation: 'record_decision',
    }),
  }),
  handler: async ({ body, context, db: authorizedDb, params }) => {
    try {
      const actor = requireHumanActorSnapshot(context)
      const db = authorizedDb ?? (await getRequestSqlServerDataSource())
      await withSensitiveMutationAudit(context, audit =>
        recordDecision(
          db,
          params.id,
          {
            agreementId: body.agreementId,
            conditions: body.conditions,
            validThrough: body.validThrough,
            decision: body.decision,
            decisionMotivation: body.decisionMotivation,
            decidedBy: actor.displayName,
            decidedByHsaId: actor.hsaId,
          },
          {
            audit: executor =>
              audit(executor, {
                action: 'deviation.decision.recorded',
                decision: body.decision,
                deviationId: params.id,
                operation: 'record_decision',
              }),
          },
        ),
      )
      return NextResponse.json({ ok: true })
    } catch (error) {
      if (isRequirementsServiceError(error)) {
        const { body, status } = toHttpErrorPayload(error)
        return NextResponse.json(body, { status })
      }
      logSanitizedError('Failed to record deviation decision', error)
      return NextResponse.json(
        reportSqlFailure(error, {
          source: 'rest',
          operation: 'deviations/[id]/decision',
        }) ?? { error: 'Failed to record decision' },
        { status: 500 },
      )
    }
  },
})
