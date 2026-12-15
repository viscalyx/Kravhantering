import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  DEVIATION_APPROVED,
  DEVIATION_REJECTED,
  recordSpecificationLocalDecision,
} from '@/lib/dal/deviations'
import { getRequestSqlServerDataSource } from '@/lib/db'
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
      deviationKind: 'specification-local',
      deviationId: params.id,
      kind: 'manage_deviation',
      operation: 'record_decision',
    }),
  }),
  handler: async ({ body, context, db: authorizedDb, params }) => {
    const actor = requireHumanActorSnapshot(context)
    const db = authorizedDb ?? (await getRequestSqlServerDataSource())
    await recordSpecificationLocalDecision(db, params.id, {
      agreementId: body.agreementId,
      conditions: body.conditions,
      validThrough: body.validThrough,
      decision: body.decision,
      decisionMotivation: body.decisionMotivation,
      decidedBy: actor.displayName,
      decidedByHsaId: actor.hsaId,
    })
    return NextResponse.json({ ok: true })
  },
})
