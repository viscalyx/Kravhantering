import { NextResponse } from 'next/server'
import { z } from 'zod'
import { recordAllowedActionAuditEvent } from '@/lib/audit/action-audit'
import { stewardshipTransaction } from '@/lib/dal/observed-stewardship-write'
import {
  countLinkedRequirementsByPackage,
  createRequirementPackage,
  listRequirementPackages,
} from '@/lib/dal/requirement-packages'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'
import {
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  boundedDbStringSchema,
  businessTextSchema,
  optionalQueryArraySchema,
  parseSearchParams,
  positiveIntegerStringSchema,
  queryBooleanSchema,
} from '@/lib/http/validation'
import { getStewardshipAttempt } from '@/lib/observability/write-attempt'
import {
  createRequestContext,
  requireHumanActorSnapshot,
} from '@/lib/requirements/auth'
import { requireRequirementPackageCreatePermission } from '@/lib/requirements/requirement-package-permissions'
import { requirementResponsibilityPersonFromActor } from '@/lib/requirements/responsibility-person-verification'

const requirementPackageSchema = z
  .object({
    name: boundedDbStringSchema,
    purposeAndScope: businessTextSchema,
  })
  .strict()

const querySchema = z
  .object({
    includeArchived: queryBooleanSchema.optional().default(false),
    includeIds: optionalQueryArraySchema(positiveIntegerStringSchema),
  })
  .passthrough()

async function getHandler(request: Request) {
  const parsedQuery = parseSearchParams(
    new URL(request.url).searchParams,
    querySchema,
  )
  if (!parsedQuery.ok) return parsedQuery.response
  const db = await getRequestSqlServerDataSource()
  const context = await createRequestContext(request, 'rest')
  const isAdmin = context.actor.roles.includes('Admin')
  const actorHsaId = context.actor.hsaId?.trim() ?? null
  const [requirementPackages, counts] = await Promise.all([
    listRequirementPackages(db, {
      includeArchived: parsedQuery.data.includeArchived,
      includeIds: parsedQuery.data.includeIds,
    }),
    countLinkedRequirementsByPackage(db),
  ])
  return NextResponse.json({
    requirementPackages: requirementPackages.map(s => ({
      ...s,
      linkedRequirementCount: counts[s.id] ?? 0,
      owner: null,
      ownerId: null,
      permissions: {
        canManageAssignments: isAdmin || actorHsaId === s.leadHsaId,
      },
    })),
  })
}

export const GET = withSqlFailureResponse(getHandler)

export const POST = secureMutationRoute({
  bodySchema: requirementPackageSchema,
  policy: contextMutationPolicy('requirement_package.create', async args => {
    const db = await getRequestSqlServerDataSource()
    await requireRequirementPackageCreatePermission(db, args.context)
  }),
  handler: async ({ body, context }) => {
    const db = await getRequestSqlServerDataSource()
    const actor = requireHumanActorSnapshot(context)
    const leadPerson = requirementResponsibilityPersonFromActor(context.actor)
    const requirementPackage = await stewardshipTransaction(
      db,
      async (manager, markWriteStarted) => {
        markWriteStarted()
        const createdRequirementPackage = await createRequirementPackage(
          manager,
          {
            ...body,
            leadHsaId: actor.hsaId,
            leadPerson,
          },
          { useExistingTransaction: true },
        )
        getStewardshipAttempt()?.setStage('audit')
        await recordAllowedActionAuditEvent(manager, context, {
          action: 'requirement_package.create',
          details: {
            changedFields: ['leadHsaId', ...Object.keys(body)],
          },
          targetId: createdRequirementPackage.id,
          targetKind: 'requirement_package',
        })
        return createdRequirementPackage
      },
    )
    getStewardshipAttempt()?.setStage('response')
    return NextResponse.json(requirementPackage, { status: 201 })
  },
})
