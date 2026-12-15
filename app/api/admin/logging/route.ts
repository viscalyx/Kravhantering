import { NextResponse } from 'next/server'
import { z } from 'zod'
import { recordSecurityEvent } from '@/lib/auth/audit'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { requestPlatformLogging } from '@/lib/observability/platform-logging-client'
import {
  MAX_LOG_RETENTION_DAYS,
  PLATFORM_LOG_PAGE_CURSOR_PATTERN,
} from '@/lib/observability/platform-logging-contract'
import { getAdministrationAttempt } from '@/lib/observability/write-attempt'
import { withAdminLoggingRead } from './authorize-read'

const ruleId = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,127}~[a-z0-9-]{1,64}$/u)
const retentionFields = {
  id: ruleId,
  days: z.int().min(1).max(MAX_LOG_RETENTION_DAYS),
}
const browseSchema = z
  .object({
    before: z.string().regex(PLATFORM_LOG_PAGE_CURSOR_PATTERN).optional(),
    record: z
      .string()
      .regex(/^[a-f0-9]{64}$/u)
      .optional(),
    view: z.literal('journal').optional(),
  })
  .strict()

async function platformResponse(path: string, method?: string, body?: unknown) {
  const { data, status } = await requestPlatformLogging(path, method, body)
  return NextResponse.json(data, { status })
}

export const GET = withAdminLoggingRead(async request => {
  const query = browseSchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  )
  if (!query.success)
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  const { record, before, view } = query.data
  if (record) return platformResponse(`/records/protected-journal/${record}`)
  if (view === 'journal') {
    const cursor = before ? `?before=${encodeURIComponent(before)}` : ''
    return platformResponse(`/records/protected-journal${cursor}`)
  }
  return platformResponse('/settings')
})

export const POST = secureMutationRoute({
  bodySchema: z.object(retentionFields).strict(),
  maxBodyBytes: 2048,
  policy: adminMutationPolicy(),
  handler: ({ body }) => platformResponse('/retention/preview', 'POST', body),
})

export const PATCH = secureMutationRoute({
  bodySchema: z
    .object({ ...retentionFields, confirmation: z.uuid().optional() })
    .strict(),
  maxBodyBytes: 2048,
  policy: adminMutationPolicy(),
  handler: async ({ body, context, request }) => {
    const attempt = getAdministrationAttempt()
    attempt?.setStage('write')
    attempt?.setWriteOutcome('unknown')
    const response = await platformResponse('/retention', 'PATCH', body)
    if (response.ok) attempt?.setWriteOutcome('committed')
    else if (response.status < 500) attempt?.setWriteOutcome('not_started')
    if (response.ok) {
      recordSecurityEvent({
        actor: {
          source: context.actor.source,
          sub: context.actor.id ?? undefined,
        },
        detail: {
          resourceType: 'platform_log_retention',
          operation: 'update',
          stream: body.id,
          days: body.days,
        },
        event: 'admin.privileged_action.succeeded',
        outcome: 'success',
        request: context.request ?? request,
      })
    }
    return response
  },
})
