import { describe, expect, it } from 'vitest'
import { currentDeliveryStatus } from '@/lib/observability/telemetry-delivery'
import type { TelemetryHandoff } from '@/lib/observability/telemetry-delivery-contract'

const latest = '2026-12-10T18:04:00.000Z'
const sent = '2026-12-10T18:02:00.000Z'
const outage = '2026-12-10T18:03:00.000Z'
const recovery: TelemetryHandoff = {
  at: latest,
  receiver: 'otlp-collector',
  outcome: 'acknowledged',
  failedAt: outage,
}

describe('telemetry delivery evidence', () => {
  it('keeps receipt unknown after exporter recovery until a fresh probe is found', () => {
    const now = Date.parse(latest)
    expect(currentDeliveryStatus(undefined, undefined, now)).toBe('unknown')
    expect(currentDeliveryStatus(recovery, sent, now)).toBe('unknown')
    expect(currentDeliveryStatus(recovery, latest, now)).toBe('confirmed')
    expect(currentDeliveryStatus(recovery, latest, now + 181_000)).toBe(
      'unknown',
    )
  })
})
