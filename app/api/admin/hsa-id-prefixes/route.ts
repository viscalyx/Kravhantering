import { NextResponse } from 'next/server'
import { z } from 'zod'
import { withPrivilegedMutationAudit } from '@/lib/admin/privileged-audit'
import { isHsaIdPrefix } from '@/lib/auth/hsa-id'
import {
  HsaIdPrefixSettingsError,
  listHsaIdPrefixesForAdmin,
  updateHsaIdPrefixes,
} from '@/lib/dal/ui-settings'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { logSanitizedError, reportSqlFailure } from '@/lib/http/safe-errors'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  DB_STRING_MAX_LENGTH,
  positiveIntegerSchema,
} from '@/lib/http/validation'
import { reportAdministrationSqlFailure } from '@/lib/observability/write-attempt'
import { createRequestContext } from '@/lib/requirements/auth'
import {
  forbiddenError,
  isRequirementsServiceError,
} from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'

const hsaIdPrefixEntrySchema = z
  .object({
    id: positiveIntegerSchema.optional(),
    prefix: z.string().trim().refine(isHsaIdPrefix, {
      message:
        'HSA-id prefix must use two uppercase letters followed by ten digits.',
    }),
    label: z.string().trim().max(DB_STRING_MAX_LENGTH).nullable().optional(),
    isVisible: z.boolean(),
    isDefault: z.boolean(),
  })
  .strict()

const hsaIdPrefixesPayloadSchema = z
  .object({
    prefixes: z.array(hsaIdPrefixEntrySchema),
  })
  .strict()

async function assertAdmin(request: Request) {
  const context = await createRequestContext(request, 'rest')
  if (!context.actor.roles.includes('Admin')) {
    throw forbiddenError('Missing required role for admin settings', {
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
      prefixes: await listHsaIdPrefixesForAdmin(db),
    })
  } catch (error) {
    if (isRequirementsServiceError(error)) {
      const { body, status } = toHttpErrorPayload(error)
      return NextResponse.json(body, { status })
    }
    logSanitizedError('Failed to load admin HSA-id prefixes', error)
    return NextResponse.json(
      reportSqlFailure(error, {
        source: 'rest',
        operation: 'admin/hsa-id-prefixes',
      }) ?? { error: 'Failed to load HSA-id prefixes.' },
      { status: 500 },
    )
  }
}

export const GET = withRestResponsePolicy(getHandler)

export const PUT = secureMutationRoute({
  bodySchema: hsaIdPrefixesPayloadSchema,
  maxBodyBytes: 1024 * 1024,
  policy: adminMutationPolicy(),
  handler: async ({ body, context }) => {
    try {
      const db = await getRequestSqlServerDataSource()
      const prefixes = await withPrivilegedMutationAudit(context, audit =>
        updateHsaIdPrefixes(db, body.prefixes, {
          audit: executor =>
            audit(executor, {
              itemCount: body.prefixes.length,
              operation: 'save',
              resourceType: 'hsa_id_prefix',
            }),
        }),
      )

      return NextResponse.json({ prefixes })
    } catch (error) {
      if (error instanceof HsaIdPrefixSettingsError) {
        const status =
          error.code === 'used_prefix_cannot_delete' ||
          error.code === 'used_prefix_cannot_change'
            ? 409
            : 400
        return NextResponse.json(
          { code: error.code, error: error.message },
          { status },
        )
      }
      logSanitizedError('Failed to save HSA-id prefixes', error)
      return NextResponse.json(
        reportAdministrationSqlFailure(error, {
          source: 'rest',
          operation: 'admin/hsa-id-prefixes',
        }) ?? { error: 'Failed to save HSA-id prefixes.' },
        { status: 500 },
      )
    }
  },
})
