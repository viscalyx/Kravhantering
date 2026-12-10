import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getLibrarySpecificationItemMetadata } from '@/lib/dal/requirements-specifications'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  idParamSchema,
  nullableBusinessTextSchema,
  parseRouteParams,
  positiveIntegerSchema,
  positiveIntegerStringSchema,
  routeSegmentSchema,
} from '@/lib/http/validation'
import { specificationOperations } from '@/lib/observability/specification-operations'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { validationError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { authorize } from '@/lib/requirements/service-shared'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string; itemId: string }>

const specificationItemParamSchema = z
  .object({
    id: idParamSchema.shape.id,
    itemId: positiveIntegerStringSchema,
  })
  .strict()

const specificationItemRefParamSchema = z
  .object({
    id: idParamSchema.shape.id,
    itemId: routeSegmentSchema,
  })
  .strict()

const patchSpecificationItemSchema = z
  .object({
    agreementId: positiveIntegerSchema.optional(),
    needsReferenceId: positiveIntegerSchema.nullable().optional(),
    note: nullableBusinessTextSchema.optional(),
    specificationItemStatusId: positiveIntegerSchema.optional(),
  })
  .strict()
  .refine(
    data =>
      data.needsReferenceId !== undefined ||
      data.note !== undefined ||
      data.specificationItemStatusId !== undefined,
    {
      message:
        'At least one of note, needsReferenceId or specificationItemStatusId must be supplied',
    },
  )

async function getHandler(
  request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(
    params,
    specificationItemParamSchema,
  )
  if (!parsedParams.ok) {
    return parsedParams.response
  }
  try {
    const { id, itemId: numericItemId } = parsedParams.data
    const runtime = await createRequirementsRestRuntime(request)
    await authorize(
      runtime.authorization,
      {
        childId: numericItemId,
        childKind: 'requirement_application',
        kind: 'get_specification_child',
        specificationId: id,
      },
      runtime.context,
    )
    const item = await getLibrarySpecificationItemMetadata(
      runtime.db,
      id,
      numericItemId,
    )

    if (!item) {
      return NextResponse.json(
        { error: 'Item not found in specification' },
        { status: 404 },
      )
    }

    return NextResponse.json({
      needsReference: item.needsReference ?? null,
      needsReferenceId: item.needsReferenceId ?? null,
      specificationItemId: item.specificationItemId,
      specificationItemStatusColor: item.specificationItemStatusColor ?? null,
      specificationItemStatusIconName:
        item.specificationItemStatusIconName ?? null,
      specificationItemStatusId: item.specificationItemStatusId,
      specificationItemStatusNameEn: item.specificationItemStatusNameEn ?? null,
      specificationItemStatusNameSv: item.specificationItemStatusNameSv ?? null,
    })
  } catch (error) {
    const { body, status } = toHttpErrorPayload(error)
    return NextResponse.json(body, { status })
  }
}

export const GET = withRestResponsePolicy(getHandler)

function decodeItemRef(itemId: string): string {
  try {
    return decodeURIComponent(itemId)
  } catch (decodeError) {
    if (decodeError instanceof URIError) {
      throw validationError('Invalid itemId')
    }
    throw decodeError
  }
}

export const PATCH = secureMutationRoute({
  observe: observeRestWrite(specificationOperations.editItem),
  bodySchema: patchSpecificationItemSchema,
  paramsSchema: specificationItemRefParamSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof patchSpecificationItemSchema>,
    z.infer<typeof specificationItemRefParamSchema>
  >({
    fromParams: params => {
      const itemRef = decodeItemRef(params.itemId)
      return {
        itemRefs: [itemRef],
        kind: 'manage_requirement_applications',
        operation: 'update',
        specificationId: params.id,
      }
    },
  }),
  handler: async ({ body, context, db, params, request }) => {
    const itemRef = decodeItemRef(params.itemId)
    const { service } = await createRequirementsRestRuntime(request, {
      context,
      db,
    })
    const { agreementId, ...fields } = body
    await service.mutateRequirementApplications(context, {
      ...(agreementId === undefined ? {} : { agreementId }),
      fields,
      itemRefs: [itemRef],
      operation: 'update',
      specificationId: params.id,
    })
    return NextResponse.json({ ok: true })
  },
})
