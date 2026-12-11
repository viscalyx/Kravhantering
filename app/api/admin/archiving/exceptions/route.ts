import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  createArchivingRetentionException,
  deleteArchivingRetentionException,
} from '@/lib/archiving/retention'
import { recordAllowedActionAuditEventWithExecutor } from '@/lib/audit/action-audit'
import { recordSecurityEvent } from '@/lib/auth/audit'
import { CsrfError } from '@/lib/auth/csrf'
import { observedWriteTransaction } from '@/lib/dal/observed-write-transaction'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { logSanitizedError } from '@/lib/http/safe-errors'
import {
  contextMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  boundedDbStringSchema,
  optionalBoundedDbStringSchema,
  positiveIntegerSchema,
} from '@/lib/http/validation'
import { getGovernanceAttempt } from '@/lib/observability/write-attempt'
import {
  assertPrivacyOfficer,
  auditActor,
  unexpectedErrorBody,
} from '@/lib/privacy/route-helpers'
import { requireHumanActorSnapshot } from '@/lib/requirements/auth'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'

export const dynamic = 'force-dynamic'

const archivingExceptionSchema = z
  .object({
    expiresAt: optionalBoundedDbStringSchema
      .refine(
        value =>
          value == null ||
          value === '' ||
          !Number.isNaN(new Date(value).getTime()),
        { message: 'Expected an ISO date-time string.' },
      )
      .transform(value => (value ? new Date(value) : null)),
    policyId: positiveIntegerSchema,
    reason: boundedDbStringSchema,
    sourceKey: boundedDbStringSchema,
    subjectId: boundedDbStringSchema,
    subjectTable: boundedDbStringSchema,
  })
  .strict()

const deleteArchivingExceptionSchema = z
  .object({
    id: positiveIntegerSchema,
  })
  .strict()

export const POST = secureMutationRoute({
  bodySchema: archivingExceptionSchema,
  policy: contextMutationPolicy(
    'admin.archiving_exception.create',
    ({ context }) => {
      assertPrivacyOfficer(context)
    },
  ),
  handler: async ({ body, context, request }) => {
    try {
      const db = await getRequestSqlServerDataSource()
      const actor = requireHumanActorSnapshot(context)
      const attempt = getGovernanceAttempt()
      const exception = await observedWriteTransaction(
        db,
        async (manager, markWriteStarted) => {
          const result = await createArchivingRetentionException(
            manager,
            body,
            actor,
            markWriteStarted,
          )
          markWriteStarted()
          attempt?.setStage('audit')
          await recordAllowedActionAuditEventWithExecutor(manager, context, {
            action: 'admin.archiving_exception.create',
            details: {
              exceptionId: result.id,
              policyId: result.policyId,
              sourceKey: result.sourceKey,
              subjectTable: result.subjectTable,
            },
            targetId: result.id,
            targetKind: 'ArchivingRetentionException',
          })
          return result
        },
        { attempt },
      )
      recordSecurityEvent({
        actor: auditActor(context),
        detail: {
          exceptionId: exception.id,
          policyId: exception.policyId,
          sourceKey: exception.sourceKey,
          subjectTable: exception.subjectTable,
        },
        event: 'admin.archiving.exception.created',
        outcome: 'success',
        request: context.request ?? request,
      })
      return NextResponse.json({ exception }, { status: 201 })
    } catch (error) {
      if (error instanceof CsrfError || isRequirementsServiceError(error)) {
        const { body: errorBody, status } = toHttpErrorPayload(error)
        return NextResponse.json(errorBody, { status })
      }
      logSanitizedError('Failed to create archiving exception', error)
      return NextResponse.json(
        unexpectedErrorBody('Failed to create archiving exception', error),
        { status: 500 },
      )
    }
  },
})

export const DELETE = secureMutationRoute({
  bodySchema: deleteArchivingExceptionSchema,
  policy: contextMutationPolicy(
    'admin.archiving_exception.delete',
    ({ context }) => {
      assertPrivacyOfficer(context)
    },
  ),
  handler: async ({ body, context, request }) => {
    try {
      const db = await getRequestSqlServerDataSource()
      const attempt = getGovernanceAttempt()
      const deleted = await observedWriteTransaction(
        db,
        async (manager, markWriteStarted) => {
          markWriteStarted()
          const result = await deleteArchivingRetentionException(
            manager,
            body.id,
          )
          attempt?.setStage('audit')
          await recordAllowedActionAuditEventWithExecutor(manager, context, {
            action: 'admin.archiving_exception.delete',
            details: {
              deleted: result,
              exceptionId: body.id,
            },
            targetId: body.id,
            targetKind: 'ArchivingRetentionException',
          })
          return result
        },
        { attempt },
      )
      recordSecurityEvent({
        actor: auditActor(context),
        detail: {
          deleted,
          exceptionId: body.id,
        },
        event: 'admin.archiving.exception.deleted',
        outcome: 'success',
        request: context.request ?? request,
      })
      return NextResponse.json({ deleted })
    } catch (error) {
      if (error instanceof CsrfError || isRequirementsServiceError(error)) {
        const { body: errorBody, status } = toHttpErrorPayload(error)
        return NextResponse.json(errorBody, { status })
      }
      logSanitizedError('Failed to delete archiving exception', error)
      return NextResponse.json(
        unexpectedErrorBody('Failed to delete archiving exception', error),
        { status: 500 },
      )
    }
  },
})
