import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withPrivilegedMutationAudit } from '@/lib/admin/privileged-audit'
import { isHsaId } from '@/lib/auth/hsa-id'
import {
  canAuthorArea,
  canManageAreaCoAuthors,
  deleteArea,
  getAreaById,
  updateAreaWithOwnerCheck,
} from '@/lib/dal/requirement-areas'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'
import { isForeignKeyViolation } from '@/lib/http/safe-errors'
import {
  adminMutationPolicy,
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  boundedDbStringSchema,
  idParamSchema,
  optionalBusinessTextSchema,
  parseRouteParams,
} from '@/lib/http/validation'
import { createRequestContext } from '@/lib/requirements/auth'
import { forbiddenError } from '@/lib/requirements/errors'
import {
  REQUIREMENT_RESPONSIBILITY_PERSON_VERIFICATION_EVIDENCE_MAX_LENGTH,
  resolveVerifiedRequirementResponsibilityPerson,
} from '@/lib/requirements/responsibility-person-verification'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

const hsaIdSchema = boundedDbStringSchema.refine(isHsaId, {
  message:
    'HSA-id must use format <two-letter country code><10-digit org no>-<alphanumeric suffix>.',
})

const updateAreaSchema = z
  .object({
    description: optionalBusinessTextSchema,
    name: boundedDbStringSchema.optional(),
    ownerHsaId: hsaIdSchema.optional(),
    prefix: boundedDbStringSchema.optional(),
    verificationEvidence: z
      .string()
      .min(1)
      .max(REQUIREMENT_RESPONSIBILITY_PERSON_VERIFICATION_EVIDENCE_MAX_LENGTH)
      .optional(),
  })
  .strict()
  .superRefine((body, context) => {
    if (body.ownerHsaId !== undefined && !body.verificationEvidence) {
      context.addIssue({
        code: 'custom',
        message:
          'Verification evidence is required when changing the requirement area lead',
        path: ['verificationEvidence'],
      })
    }
    if (body.ownerHsaId === undefined && body.verificationEvidence) {
      context.addIssue({
        code: 'custom',
        message:
          'Verification evidence is only accepted when changing the requirement area lead',
        path: ['verificationEvidence'],
      })
    }
  })

function isAdmin(roles: readonly string[]): boolean {
  return roles.includes('Admin')
}

async function getHandler(request: Request, { params }: { params: Params }) {
  const parsedParams = await parseRouteParams(params, idParamSchema)
  if (!parsedParams.ok) return parsedParams.response
  const { id } = parsedParams.data
  const db = await getRequestSqlServerDataSource()
  const context = await createRequestContext(request, 'rest')
  const area = await getAreaById(db, id)
  if (!area) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const actorIsAdmin = isAdmin(context.actor.roles)
  const canAuthor = await canAuthorArea(
    db,
    id,
    context.actor.hsaId,
    actorIsAdmin,
  )
  const canManageAssignments =
    actorIsAdmin || context.actor.hsaId === area.ownerHsaId

  return NextResponse.json({
    area: {
      ...area,
      permissions: {
        canAuthor,
        canManageAssignments,
      },
    },
  })
}

export const GET = withSqlFailureResponse(getHandler)

export const PUT = secureMutationRoute({
  bodySchema: updateAreaSchema,
  paramsSchema: idParamSchema,
  policy: contextMutationPolicy(
    'requirement_area.update',
    async ({ context, params }) => {
      const db = await getRequestSqlServerDataSource()
      const { id } = params as z.infer<typeof idParamSchema>
      const area = await getAreaById(db, id)
      if (!area) return

      const allowed = await canManageAreaCoAuthors(
        db,
        id,
        context.actor.hsaId,
        isAdmin(context.actor.roles),
      )
      if (!allowed) {
        throw forbiddenError(
          'Missing requirement area metadata management permission',
          { reason: 'requirement_area_manager_required' },
        )
      }
    },
  ),
  handler: async ({ body, context, params }) => {
    const db = await getRequestSqlServerDataSource()
    const ownerPerson =
      body.ownerHsaId === undefined
        ? undefined
        : resolveVerifiedRequirementResponsibilityPerson(
            body.verificationEvidence ?? '',
            {
              actor: context.actor,
              hsaId: body.ownerHsaId,
              purpose: 'requirement_area_owner',
              scopeId: params.id,
            },
          )
    const { verificationEvidence: _verificationEvidence, ...areaUpdate } = body
    const auditDetail = {
      changedFields: Object.keys(areaUpdate),
      operation: 'update',
      resourceId: params.id,
      resourceType: 'requirement_area',
    } as const
    const area = await withPrivilegedMutationAudit(context, audit =>
      updateAreaWithOwnerCheck(
        db,
        params.id,
        {
          ...areaUpdate,
          ownerPerson,
        },
        {
          actor: context.actor,
          audit: executor =>
            audit(
              executor,
              isAdmin(context.actor.roles)
                ? auditDetail
                : { ...auditDetail, actorRole: 'delegated_area_manager' },
            ),
        },
      ),
    )
    if (!area) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    return NextResponse.json(area)
  },
})

export const DELETE = secureMutationRoute({
  paramsSchema: idParamSchema,
  policy: adminMutationPolicy(),
  handler: async ({ context, params }) => {
    const db = await getRequestSqlServerDataSource()
    let deletedCount: number
    try {
      deletedCount = await withPrivilegedMutationAudit(context, audit =>
        deleteArea(db, params.id, {
          audit: executor =>
            audit(executor, {
              operation: 'delete',
              resourceId: params.id,
              resourceType: 'requirement_area',
            }),
        }),
      )
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        return NextResponse.json(
          { error: 'Cannot delete: requirement area is in use' },
          { status: 409 },
        )
      }
      throw error
    }
    if (deletedCount === 0) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    return NextResponse.json({ ok: true })
  },
})
