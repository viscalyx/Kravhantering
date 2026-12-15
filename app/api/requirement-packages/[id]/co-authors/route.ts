import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { recordAllowedActionAuditEvent } from '@/lib/audit/action-audit'
import { HSA_ID_MAX_LENGTH, isHsaId } from '@/lib/auth/hsa-id'
import {
  getRequirementPackageById,
  listRequirementPackageCoAuthors,
  replaceRequirementPackageCoAuthors,
} from '@/lib/dal/requirement-packages'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  ARRAY_INPUT_MAX_ITEMS,
  idParamSchema,
  parseRouteParams,
} from '@/lib/http/validation'
import { CO_AUTHOR_JSON_MAX_BYTES } from '@/lib/http/validation-constants'
import {
  createRequestContext,
  type RequestContext,
} from '@/lib/requirements/auth'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { requireRequirementPackageLeadOrAdmin } from '@/lib/requirements/requirement-package-permissions'
import {
  REQUIREMENT_RESPONSIBILITY_PERSON_VERIFICATION_EVIDENCE_MAX_LENGTH,
  resolveVerifiedRequirementResponsibilityPeople,
} from '@/lib/requirements/responsibility-person-verification'

export const dynamic = 'force-dynamic'

const hsaIdSchema = z.string().trim().max(HSA_ID_MAX_LENGTH).refine(isHsaId, {
  message:
    'Expected HSA-id format <two-letter country code><10-digit org no>-<alphanumeric suffix>',
})

const updateRequirementPackageCoAuthorsSchema = z
  .object({
    coAuthorHsaIds: z
      .array(hsaIdSchema)
      .max(ARRAY_INPUT_MAX_ITEMS)
      .refine(values => new Set(values).size === values.length, {
        message: 'Co-author HSA-ids must be unique',
      }),
    verificationEvidence: z
      .array(
        z
          .string()
          .min(1)
          .max(
            REQUIREMENT_RESPONSIBILITY_PERSON_VERIFICATION_EVIDENCE_MAX_LENGTH,
          ),
      )
      .max(ARRAY_INPUT_MAX_ITEMS),
  })
  .strict()

function assignmentActor(context: RequestContext) {
  return {
    displayName:
      context.actor.displayName.trim() ||
      context.actor.id ||
      context.actor.hsaId,
    hsaId: context.actor.hsaId,
  }
}

async function getHandler(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const parsedParams = await parseRouteParams(params, idParamSchema)
  if (!parsedParams.ok) {
    return parsedParams.response
  }

  try {
    const db = await getRequestSqlServerDataSource()
    const context = await createRequestContext(request, 'rest')
    const requirementPackage = await getRequirementPackageById(
      db,
      parsedParams.data.id,
    )
    if (!requirementPackage) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    await requireRequirementPackageLeadOrAdmin(
      db,
      context,
      parsedParams.data.id,
      'requirement_package.co_authors.update',
    )

    return NextResponse.json({
      coAuthors: await listRequirementPackageCoAuthors(
        db,
        parsedParams.data.id,
      ),
    })
  } catch (error) {
    const { body, status } = toHttpErrorPayload(error)
    return NextResponse.json(body, { status })
  }
}

export const GET = withRestResponsePolicy(getHandler)

export const PUT = secureMutationRoute({
  maxBodyBytes: CO_AUTHOR_JSON_MAX_BYTES,
  bodySchema: updateRequirementPackageCoAuthorsSchema,
  paramsSchema: idParamSchema,
  policy: contextMutationPolicy<
    z.infer<typeof updateRequirementPackageCoAuthorsSchema>,
    z.infer<typeof idParamSchema>
  >('requirement_package.co_authors.update', async ({ context, params }) => {
    const db = await getRequestSqlServerDataSource()
    await requireRequirementPackageLeadOrAdmin(
      db,
      context,
      params.id,
      'requirement_package.co_authors.update',
    )
  }),
  handler: async ({ body, context, params }) => {
    const db = await getRequestSqlServerDataSource()
    const requirementPackage = await getRequirementPackageById(db, params.id)
    if (!requirementPackage) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const coAuthorPeople = resolveVerifiedRequirementResponsibilityPeople(
      body.verificationEvidence,
      {
        actor: context.actor,
        hsaIds: body.coAuthorHsaIds,
        purpose: 'requirement_package_co_author',
        scopeId: params.id,
      },
    )
    const result = await replaceRequirementPackageCoAuthors(db, params.id, {
      changedBy: assignmentActor(context),
      coAuthorHsaIds: body.coAuthorHsaIds,
      coAuthorPeople,
    })
    if (!result) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    await recordAllowedActionAuditEvent(db, context, {
      action: 'requirement_package.co_authors.update',
      details: { coAuthorCount: result.coAuthorHsaIds.length },
      targetId: params.id,
      targetKind: 'requirement_package',
    })
    return NextResponse.json(result)
  },
})
