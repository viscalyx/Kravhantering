import { NextResponse } from 'next/server'
import { z } from 'zod'
import { runPrivilegedMutation } from '@/lib/admin/privileged-audit'
import {
  deleteSpecificationLifecycleStatus,
  updateSpecificationLifecycleStatus,
} from '@/lib/dal/specification-lifecycle-statuses'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  INTERNAL_SERVER_ERROR_MESSAGE,
  isForeignKeyViolation,
  logSanitizedError,
} from '@/lib/http/safe-errors'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { requestErrorLocale } from '@/lib/http/service-limit-message'
import { boundedDbStringSchema, idParamSchema } from '@/lib/http/validation'
import { reportAdministrationSqlFailure } from '@/lib/observability/write-attempt'
import { ProtectedSpecificationLifecycleStatusError } from '@/lib/specifications/lifecycle-status-policy'
import en from '@/messages/en.json'
import sv from '@/messages/sv.json'

export const dynamic = 'force-dynamic'

const updateLifecycleStatusSchema = z
  .object({
    nameEn: boundedDbStringSchema.optional(),
    nameSv: boundedDbStringSchema.optional(),
  })
  .strict()
  .refine(data => data.nameEn !== undefined || data.nameSv !== undefined, {
    message: 'At least one of nameEn or nameSv must be provided',
  })

export const PUT = secureMutationRoute({
  bodySchema: updateLifecycleStatusSchema,
  paramsSchema: idParamSchema,
  policy: adminMutationPolicy(),
  handler: async ({ body, context, params }) => {
    const db = await getRequestSqlServerDataSource()
    try {
      return await runPrivilegedMutation(
        db,
        context,
        async (manager, audit) => {
          const status = await updateSpecificationLifecycleStatus(
            manager,
            params.id,
            body,
          )
          if (!status) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 })
          }
          await audit(manager, {
            changedFields: Object.keys(body),
            operation: 'update',
            resourceId: params.id,
            resourceType: 'specification_lifecycle_status',
          })
          return NextResponse.json(status)
        },
      )
    } catch (err) {
      logSanitizedError('Failed to update specification lifecycle status', err)
      return NextResponse.json(
        reportAdministrationSqlFailure(err, {
          source: 'rest',
          operation: 'specification-lifecycle-statuses/[id]',
        }) ?? { error: INTERNAL_SERVER_ERROR_MESSAGE },
        { status: 500 },
      )
    }
  },
})

export const DELETE = secureMutationRoute({
  paramsSchema: idParamSchema,
  policy: adminMutationPolicy(),
  handler: async ({ context, params, request }) => {
    const db = await getRequestSqlServerDataSource()
    try {
      return await runPrivilegedMutation(
        db,
        context,
        async (manager, audit) => {
          const deletedCount = await deleteSpecificationLifecycleStatus(
            manager,
            params.id,
          )
          if (deletedCount === 0) {
            return NextResponse.json({ error: 'Not found' }, { status: 404 })
          }
          await audit(manager, {
            operation: 'delete',
            resourceId: params.id,
            resourceType: 'specification_lifecycle_status',
          })
          return NextResponse.json({ ok: true })
        },
      )
    } catch (err) {
      if (err instanceof ProtectedSpecificationLifecycleStatusError) {
        const messages = requestErrorLocale(request) === 'sv' ? sv : en
        return NextResponse.json(
          {
            code: 'protected_specification_lifecycle_status',
            error: messages.lifecycleStatusMgmt.protectedDeletion,
          },
          { status: 409 },
        )
      }
      if (isForeignKeyViolation(err)) {
        return NextResponse.json(
          { error: 'Cannot delete: specification lifecycle status is in use' },
          { status: 409 },
        )
      }
      logSanitizedError('Failed to delete specification lifecycle status', err)
      return NextResponse.json(
        reportAdministrationSqlFailure(err, {
          source: 'rest',
          operation: 'specification-lifecycle-statuses/[id]',
        }) ?? { error: INTERNAL_SERVER_ERROR_MESSAGE },
        { status: 500 },
      )
    }
  },
})
