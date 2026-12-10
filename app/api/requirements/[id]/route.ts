import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { observeLoginRequirementDecision } from '@/lib/auth/interactive-login-observation'
import { getTransitionsFrom } from '@/lib/dal/requirement-statuses'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import {
  requirementsMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  businessTextSchema,
  optionalBusinessTextSchema,
  parseRouteParams,
  positiveIntegerSchema,
  refOrPositiveIntegerSegmentSchema,
  uniquePositiveIntegerArraySchema,
} from '@/lib/http/validation'
import { observeLibraryRead } from '@/lib/observability/library-observation'
import { requirementWriteOperations } from '@/lib/observability/requirement-write-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { canAuthorize } from '@/lib/requirements/can-authorize'
import { createRequirementsRestRuntime } from '@/lib/requirements/server'
import { toHttpErrorPayload } from '@/lib/requirements/service'
import {
  STATUS_ARCHIVED,
  STATUS_PUBLISHED,
} from '@/lib/requirements/status-constants.mjs'
import type {
  RequirementDetailPermissions,
  RequirementDetailResponse,
} from '@/lib/requirements/types'
import { parseRequirementRef } from '../parse-requirement-ref'

export const dynamic = 'force-dynamic'

type Params = Promise<{ id: string }>

const requirementRefParamsSchema = z
  .object({
    id: refOrPositiveIntegerSegmentSchema,
  })
  .strict()

const optionalBodyIdSchema = positiveIntegerSchema
  .nullable()
  .optional()
  .transform(value => value ?? undefined)

const optionalBodyIdArraySchema = uniquePositiveIntegerArraySchema()
  .nullable()
  .optional()
  .transform(value => value ?? undefined)

const requirementEditSchema = z
  .object({
    acceptanceCriteria: optionalBusinessTextSchema,
    areaId: optionalBodyIdSchema,
    baseRevisionToken: z.uuid(),
    baseVersionId: positiveIntegerSchema,
    categoryId: optionalBodyIdSchema,
    description: businessTextSchema,
    normReferenceIds: optionalBodyIdArraySchema,
    qualityCharacteristicId: optionalBodyIdSchema,
    requirementPackageIds: optionalBodyIdArraySchema,
    verifiable: z.boolean().optional().default(false),
    priorityLevelId: optionalBodyIdSchema,
    typeId: optionalBodyIdSchema,
    verificationMethod: optionalBusinessTextSchema,
  })
  .strict()

async function readRequirement(
  _request: NextRequest,
  { params }: { params: Params },
) {
  const parsedParams = await parseRouteParams(
    params,
    requirementRefParamsSchema,
  )
  if (!parsedParams.ok) return parsedParams.response
  const { id } = parsedParams.data

  try {
    const { authorization, context, db, service } =
      await createRequirementsRestRuntime(_request)
    const ref = parseRequirementRef(id)
    const { requirement: req, versions } = await service.getRequirement(
      context,
      { ...ref, view: 'accessible' },
    )
    const canViewHistory = versions !== undefined
    const canonicalRef = { id: req.id, uniqueId: req.uniqueId }
    const latestStatusId = req.versions[0]?.status ?? null
    const transitionTargets =
      latestStatusId == null ? [] : await getTransitionsFrom(db, latestStatusId)
    const transitionCandidateIds = new Set(
      transitionTargets.map(transition => transition.id),
    )
    transitionCandidateIds.add(STATUS_ARCHIVED)
    transitionCandidateIds.add(STATUS_PUBLISHED)
    const allowedTransitionStatusIds: number[] = []
    for (const toStatusId of transitionCandidateIds) {
      if (
        await canAuthorize(
          authorization,
          {
            ...canonicalRef,
            kind: 'transition_requirement',
            toStatusId,
          },
          context,
        )
      ) {
        allowedTransitionStatusIds.push(toStatusId)
      }
    }
    const permissions: RequirementDetailPermissions = {
      allowedTransitionStatusIds,
      canArchive: await canAuthorize(
        authorization,
        {
          ...canonicalRef,
          kind: 'manage_requirement',
          operation: 'archive',
        },
        context,
      ),
      canDeleteDraft: await canAuthorize(
        authorization,
        {
          ...canonicalRef,
          kind: 'manage_requirement',
          operation: 'delete_draft',
        },
        context,
      ),
      canEdit: await canAuthorize(
        authorization,
        {
          ...canonicalRef,
          kind: 'manage_requirement',
          operation: 'edit',
        },
        context,
      ),
      canManageSuggestions: await canAuthorize(
        authorization,
        {
          kind: 'manage_suggestion',
          operation: 'create',
          requirementId: req.id,
        },
        context,
      ),
      canReactivate: await canAuthorize(
        authorization,
        {
          ...canonicalRef,
          kind: 'manage_requirement',
          operation: 'reactivate',
        },
        context,
      ),
      canRestore: await canAuthorize(
        authorization,
        {
          ...canonicalRef,
          kind: 'manage_requirement',
          operation: 'restore_version',
        },
        context,
      ),
      canViewHistory,
    }
    const responseBody: RequirementDetailResponse = {
      ...req,
      area: req.area ? { ...req.area, ownerName: req.area.ownerHsaId } : null,
      permissions,
    }
    return NextResponse.json(responseBody)
  } catch (error) {
    const { body, status } = toHttpErrorPayload(error)
    return NextResponse.json(body, { status })
  }
}

async function getHandler(request: NextRequest, context: { params: Params }) {
  const receivedAt = Date.now()
  const response = await observeLibraryRead(request, 'detail', () =>
    readRequirement(request, context),
  )
  await observeLoginRequirementDecision(request, response, receivedAt)
  return response
}

export const PUT = secureMutationRoute({
  observe: observeRestWrite(requirementWriteOperations.edit),
  bodySchema: requirementEditSchema,
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    z.infer<typeof requirementEditSchema>,
    z.infer<typeof requirementRefParamsSchema>
  >({
    fromParams: params => {
      const ref = parseRequirementRef(params.id)
      return { ...ref, kind: 'manage_requirement', operation: 'edit' }
    },
  }),
  handler: async ({ body, context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const { id } = params
    const ref = parseRequirementRef(id)
    const result = await service.manageRequirement(context, {
      ...ref,
      operation: 'edit',
      requirement: {
        acceptanceCriteria: body.acceptanceCriteria,
        areaId: body.areaId,
        baseRevisionToken: body.baseRevisionToken,
        baseVersionId: body.baseVersionId,
        categoryId: body.categoryId,
        description: body.description,
        normReferenceIds: body.normReferenceIds,
        verifiable: body.verifiable,
        verificationMethod: body.verificationMethod,
        requirementPackageIds: body.requirementPackageIds,
        qualityCharacteristicId: body.qualityCharacteristicId,
        priorityLevelId: body.priorityLevelId,
        typeId: body.typeId,
      },
    })
    getWriteAttempt()?.setStage('response')
    return NextResponse.json({
      id: result.detail?.id ?? ref.id ?? null,
      uniqueId: result.detail?.uniqueId,
      version: result.result,
    })
  },
})

export const DELETE = secureMutationRoute({
  observe: observeRestWrite(requirementWriteOperations.archive),
  paramsSchema: requirementRefParamsSchema,
  policy: requirementsMutationPolicy<
    unknown,
    z.infer<typeof requirementRefParamsSchema>
  >(({ params }) => {
    const ref = parseRequirementRef(params.id)
    return { ...ref, kind: 'manage_requirement', operation: 'archive' }
  }),
  handler: async ({ context, params, request }) => {
    const { service } = await createRequirementsRestRuntime(request, {
      context,
    })
    const { id } = params
    const ref = parseRequirementRef(id)
    const result = await service.manageRequirement(context, {
      ...ref,
      operation: 'archive',
    })
    const detail = result.detail ?? null
    getWriteAttempt()?.setStage('response')
    return NextResponse.json({
      detail,
      id: detail?.id ?? ref.id ?? null,
      ok: true,
      uniqueId: detail?.uniqueId ?? ref.uniqueId ?? null,
    })
  },
})

export const GET = withRestResponsePolicy(getHandler)
