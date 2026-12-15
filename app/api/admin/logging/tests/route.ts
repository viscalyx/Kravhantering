import { NextResponse } from 'next/server'
import { z } from 'zod'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import {
  deliveryStatus,
  sendDeliveryProbe,
} from '@/lib/observability/telemetry-delivery'
import { telemetryLogProbeTypes } from '@/lib/observability/telemetry-delivery-contract'
import { withAdminLoggingRead } from '../authorize-read'

const query = z
  .object({ reference: z.uuid({ version: 'v4' }).optional() })
  .strict()
const starting = globalThis as typeof globalThis & {
  kravSendingDeliveryProbe?: boolean
}

function unavailable() {
  return NextResponse.json({ error: 'delivery_unavailable' }, { status: 503 })
}

export const GET = withAdminLoggingRead(async request => {
  const parsed = query.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  )
  if (!parsed.success)
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 })
  try {
    const status = await deliveryStatus(parsed.data.reference)
    return status
      ? NextResponse.json(status)
      : NextResponse.json({ error: 'probe_unavailable' }, { status: 404 })
  } catch {
    return unavailable()
  }
})

export const POST = secureMutationRoute({
  bodySchema: z
    .object({ type: z.enum(telemetryLogProbeTypes).optional() })
    .strict(),
  maxBodyBytes: 128,
  policy: adminMutationPolicy(),
  handler: async ({ body }) => {
    if (starting.kravSendingDeliveryProbe)
      return NextResponse.json({ error: 'probe_in_progress' }, { status: 409 })
    starting.kravSendingDeliveryProbe = true
    try {
      const probe = body.type
        ? await sendDeliveryProbe('manual', body.type)
        : await sendDeliveryProbe('manual')
      return NextResponse.json(probe, {
        status: 202,
      })
    } catch {
      return unavailable()
    } finally {
      starting.kravSendingDeliveryProbe = false
    }
  },
})
