import type { Meter } from '@opentelemetry/api'
import {
  cspCategory,
  cspEnvironments,
} from '@/lib/security/csp-report-categories'

type Configuration = 'enabled' | 'disabled' | 'unavailable'
type CollectorObservation =
  | { kind: 'attempt'; status: number }
  | { kind: 'configuration'; state: Configuration }
type CspCollectorRecorder = (observation: CollectorObservation) => void

const runtime = globalThis as typeof globalThis & {
  recordKravCspCollector?: CspCollectorRecorder
}

export function setCspCollectorRecorder(
  record: typeof runtime.recordKravCspCollector,
): void {
  runtime.recordKravCspCollector = record
}

function record(observation: CollectorObservation) {
  try {
    runtime.recordKravCspCollector?.(observation)
  } catch {
    // The collector response and saved setting are independent of telemetry.
  }
}

export function recordCspCollectorAttempt(status: number): void {
  record({ kind: 'attempt', status })
}

export function recordCspCollectorConfiguration(state: Configuration): void {
  record({ kind: 'configuration', state })
}

const configurationStates = {
  unavailable: -1,
  disabled: 0,
  enabled: 1,
} as const
const collectorOutcomes = ['no_content', 'rejected', 'technical_error'] as const

export function startCspConfigurationWatch(
  readEnabled: () => Promise<boolean>,
): NodeJS.Timeout {
  let reading = false
  async function sample() {
    if (reading) return
    reading = true
    try {
      recordCspCollectorConfiguration(
        (await readEnabled()) ? 'enabled' : 'disabled',
      )
    } catch {
      recordCspCollectorConfiguration('unavailable')
    } finally {
      reading = false
    }
  }
  void sample()
  return setInterval(sample, 60_000).unref()
}

export function createCspCollectorRecorder(
  meter: Pick<Meter, 'createCounter' | 'createGauge'>,
): CspCollectorRecorder {
  const attempts = meter.createCounter('kravhantering.csp.collector.attempts')
  const lastAttempt = meter.createGauge(
    'kravhantering.csp.collector.last_attempt_timestamp',
  )
  const config = meter.createGauge('kravhantering.csp.collector.configuration')
  const lastConfiguration = meter.createGauge(
    'kravhantering.csp.collector.last_configuration_timestamp',
  )
  const environment = cspCategory(
    process.env.KRAVHANTERING_DEPLOYMENT_ENVIRONMENT ?? process.env.NODE_ENV,
    cspEnvironments,
  )
  for (const outcome of collectorOutcomes) {
    attempts.add(0, { environment, outcome })
  }
  return (observation: CollectorObservation) => {
    const timestamp = Date.now() / 1000
    if (observation.kind === 'configuration') {
      config.record(configurationStates[observation.state], { environment })
      lastConfiguration.record(timestamp, { environment })
      return
    }
    const { status } = observation
    const outcome =
      status === 204
        ? 'no_content'
        : status < 500
          ? 'rejected'
          : 'technical_error'
    attempts.add(1, { environment, outcome })
    lastAttempt.record(timestamp, { environment })
  }
}
