import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withPrivilegedMutationAudit } from '@/lib/admin/privileged-audit'
import {
  getRequirementListColumnDefaults,
  updateRequirementListColumnDefaults,
} from '@/lib/dal/ui-settings'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { reportAdministrationSqlFailure } from '@/lib/observability/write-attempt'
import { createRequestContext } from '@/lib/requirements/auth'
import {
  forbiddenError,
  isRequirementsServiceError,
} from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'
import { REQUIREMENT_COLUMN_ORDER } from '@/lib/requirements/list-view'

const columnDefaultsEntrySchema = z
  .object({
    columnId: z.enum(REQUIREMENT_COLUMN_ORDER),
    defaultVisible: z.boolean(),
    sortOrder: z.number().int().min(0),
  })
  .strict()

const columnDefaultsPayloadSchema = z
  .object({
    columns: z
      .array(columnDefaultsEntrySchema)
      .length(REQUIREMENT_COLUMN_ORDER.length),
  })
  .strict()
  .superRefine((value, ctx) => {
    const uniqueColumnIds = new Set(
      value.columns.map(column => column.columnId),
    )
    const uniqueSortOrders = new Set(
      value.columns.map(column => column.sortOrder),
    )

    if (uniqueColumnIds.size !== REQUIREMENT_COLUMN_ORDER.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each requirement column must be provided exactly once.',
        path: ['columns'],
      })
    }

    if (uniqueSortOrders.size !== REQUIREMENT_COLUMN_ORDER.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Each requirement column sort order must be unique.',
        path: ['columns'],
      })
    }
  })

async function assertAdmin(request: Request) {
  const context = await createRequestContext(request, 'rest')
  if (!context.actor.roles.includes('Admin')) {
    throw forbiddenError('Missing required role for requirement columns', {
      actorRoles: context.actor.roles,
      reason: 'required_role_missing',
      requiredRoles: ['Admin'],
    })
  }
}

async function getHandler(request: Request) {
  try {
    await assertAdmin(request)
    const db = await getRequestSqlServerDataSource()

    return NextResponse.json({
      columns: await getRequirementListColumnDefaults(db),
    })
  } catch (error) {
    if (isRequirementsServiceError(error)) {
      const { body, status } = toHttpErrorPayload(error)
      return NextResponse.json(body, { status })
    }
    logSanitizedError(
      'Failed to load stored requirement column defaults',
      error,
    )
    return NextResponse.json(
      reportSqlFailure(error, {
        source: 'rest',
        operation: 'admin/requirement-columns',
      }) ?? { error: 'Failed to load requirement column defaults.' },
      { status: 500 },
    )
  }
}

export const GET = withRestResponsePolicy(getHandler)

export const PUT = secureMutationRoute({
  bodySchema: columnDefaultsPayloadSchema,
  policy: adminMutationPolicy(),
  handler: async ({ body, context }) => {
    try {
      const db = await getRequestSqlServerDataSource()
      const columns = await withPrivilegedMutationAudit(context, audit =>
        updateRequirementListColumnDefaults(db, body.columns, {
          audit: executor =>
            audit(executor, {
              itemCount: body.columns.length,
              operation: 'save',
              resourceType: 'requirement_columns',
            }),
        }),
      )

      return NextResponse.json({
        columns,
      })
    } catch (error) {
      logSanitizedError('Failed to save requirement column defaults', error)
      return NextResponse.json(
        reportAdministrationSqlFailure(error, {
          source: 'rest',
          operation: 'admin/requirement-columns',
        }) ?? { error: 'Failed to save requirement column defaults.' },
        { status: 500 },
      )
    }
  },
})
