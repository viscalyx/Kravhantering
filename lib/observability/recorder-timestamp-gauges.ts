import type { Meter } from '@opentelemetry/api'

/** Registers freshness and start gauges and returns the start time in Unix seconds. */
export function registerRecorderTimestampGauges(
  meter: Meter,
  namespace: string,
  environment: string,
): number {
  const prefix = `kravhantering.${namespace}`
  meter
    .createObservableGauge(`${prefix}.observation`, { unit: 's' })
    .addCallback(result => result.observe(Date.now() / 1000, { environment }))
  const startedAtSeconds = Date.now() / 1000
  meter
    .createObservableGauge(`${prefix}.started`, { unit: 's' })
    .addCallback(result => result.observe(startedAtSeconds, { environment }))
  return startedAtSeconds
}
