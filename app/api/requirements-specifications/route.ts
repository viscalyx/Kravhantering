import { type NextRequest, NextResponse } from 'next/server'
import { toSpecificationMutationErrorResponse } from '@/app/api/requirements-specifications/error-response'
import { createSpecificationSchema } from '@/app/api/requirements-specifications/schema'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { specificationOperations } from '@/lib/observability/specification-operations'
import { observeSpecificationRead } from '@/lib/observability/write-ingress'
import { requireHumanActorSnapshot } from '@/lib/requirements/auth'
import { forbiddenError, validationError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { requirementResponsibilityPersonFromActor } from '@/lib/requirements/responsibility-person-verification'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { createSpecificationWithAudit } from '@/lib/requirements/specification-mutations'
import { canCreateSpecification } from '@/lib/specifications/permissions'

async function read(request: NextRequest) {
  try {
    const { context, service } = await createRequirementsRestRuntime(request)
    const payload = await service.listSpecifications(context, {
      includeRestFields: true,
      responseFormat: 'json',
    })
    return NextResponse.json({
      collectionPermissions: {
        canCreateSpecification: canCreateSpecification(context),
      },
      specifications: payload.specifications,
    })
  } catch (error) {
    const { body, status } = toHttpErrorPayload(error)
    return NextResponse.json(body, { status })
  }
}

export const POST = secureMutationRoute({
  bodySchema: createSpecificationSchema,
  policy: contextMutationPolicy('specification.create', ({ context }) => {
    if (!canCreateSpecification(context)) {
      throw forbiddenError('Missing specification create permission', {
        reason: 'specification_create_requires_hsa_id',
      })
    }
  }),
  handler: async ({ body, context }) => {
    const actor = requireHumanActorSnapshot(context)
    const responsibleHsaId = body.responsibleHsaId ?? actor.hsaId
    if (responsibleHsaId !== actor.hsaId) {
      throw validationError(
        'Specification lead must match the authenticated actor when creating a specification',
        { reason: 'specification_lead_must_match_actor' },
      )
    }

    const db = await getRequestSqlServerDataSource()
    const responsiblePerson = requirementResponsibilityPersonFromActor(
      context.actor,
    )
    try {
      const specification = await createSpecificationWithAudit(
        db,
        {
          ...body,
          responsibleHsaId,
          responsiblePerson,
        },
        context,
      )
      return NextResponse.json(specification, { status: 201 })
    } catch (error) {
      const response = toSpecificationMutationErrorResponse(error)
      if (response) return response
      throw error
    }
  },
})

export const GET = withRestResponsePolicy(
  observeSpecificationRead(specificationOperations.list, read),
)
