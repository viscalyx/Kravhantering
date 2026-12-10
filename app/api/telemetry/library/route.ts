import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  authenticatedMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  libraryBrowserOutcomes,
  libraryViews,
} from '@/lib/observability/library-contract'
import { recordLibraryBrowserReport } from '@/lib/observability/library-observation'

const libraryBrowserReportSchema = z
  .object({
    durationMs: z.number().int().min(0).max(600_000).optional(),
    outcome: z.enum(libraryBrowserOutcomes),
    view: z.enum(libraryViews),
  })
  .strict()

export const POST = secureMutationRoute({
  policy: authenticatedMutationPolicy('telemetry.library'),
  bodySchema: libraryBrowserReportSchema,
  maxBodyBytes: 512,
  handler: async ({ body }) => {
    recordLibraryBrowserReport(body.view, body.outcome, body.durationMs)
    return new NextResponse(null, { status: 204 })
  },
})
