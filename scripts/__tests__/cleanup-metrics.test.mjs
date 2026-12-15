import {
  DataPointType,
  MeterProvider,
  MetricReader,
} from '@opentelemetry/sdk-metrics'
import { afterEach, describe, expect, it } from 'vitest'
import { registerCleanupMetrics } from '../observability/cleanup-metrics.mjs'

const config = {
  environment: 'development',
  host: 'batch-cleanup',
  windowSeconds: 60,
}
const labels = {
  environment: 'development',
  cleanup_host: 'batch-cleanup',
  operation: 'transient_state_cleanup',
}
// The missed, failed, and successful runs use values from the development Grafana capture.
const missedStart = {
  checkedAt: 1_796_971_183_443,
  expectedAt: 1_796_971_160_000,
  actualStartAt: null,
  lastTriggerAt: 1_796_971_180_000,
  nextTriggerAt: 1_796_971_200_000,
  completedAt: null,
  exitStatus: null,
  schedule: 'missed',
  timerActive: true,
  outcome: 'unknown',
  completedCount: 0,
  failedCount: 0,
  backlog: [],
}
const targetNames = [
  'ai_forensic_evidence',
  'ai_model_verification_attempts',
  'ai_run_coordination_entries',
  'export_actor_quota_entries',
  'hsa_verification_quota_buckets',
  'requirement_import_validation_rate_buckets',
  'requirement_import_validation_sessions',
]
const unknownTargetValues = [-1, -1, -1, -1, -1, -1, -1]
const missedStartValues = {
  observed_at_seconds: 1_796_971_183.443,
  expected_start_seconds: 1_796_971_160,
  actual_start_seconds: 0,
  last_trigger_seconds: 1_796_971_180,
  next_trigger_seconds: 1_796_971_200,
  completed_at_seconds: 0,
  exit_status: -1,
  schedule_state: 0,
  timer_active: 1,
  result: -1,
  window_seconds: 60,
  completed_count: 0,
  failed_count: 0,
}

function expectedMetrics(hostValues, remainingCounts, oldestAges) {
  const targetPoints = values =>
    targetNames.map((target, index) => ({
      attributes: { ...labels, cleanup_target: target },
      value: values[index],
    }))
  return {
    ...Object.fromEntries(
      Object.entries(hostValues).map(([name, value]) => [
        `kravhantering_cleanup_${name}`,
        [{ attributes: labels, value }],
      ]),
    ),
    kravhantering_cleanup_remaining_expired_count:
      targetPoints(remainingCounts),
    kravhantering_cleanup_remaining_oldest_age_seconds:
      targetPoints(oldestAges),
  }
}

class OnDemandMetricReader extends MetricReader {
  async onForceFlush() {}
  async onShutdown() {}
}

describe('cleanup monitor metrics', () => {
  let provider

  afterEach(async () => {
    await provider?.shutdown()
  })

  function startCollecting(latest) {
    const reader = new OnDemandMetricReader()
    provider = new MeterProvider({ readers: [reader] })
    registerCleanupMetrics(
      provider.getMeter('kravhantering.cleanup'),
      config,
      latest,
    )
    return async () => {
      const { errors, resourceMetrics } = await reader.collect()
      expect(errors).toEqual([])
      return Object.fromEntries(
        resourceMetrics.scopeMetrics.flatMap(scope =>
          scope.metrics.map(metric => {
            expect(metric.dataPointType).toBe(DataPointType.GAUGE)
            return [
              metric.descriptor.name,
              metric.dataPoints.map(({ attributes, value }) => ({
                attributes,
                value,
              })),
            ]
          }),
        ),
      )
    }
  }

  it('exports the development timer’s missed start with an unknown service result', async () => {
    const collect = startCollecting(() => missedStart)

    expect(await collect()).toEqual(
      expectedMetrics(
        missedStartValues,
        unknownTargetValues,
        unknownTargetValues,
      ),
    )
  })

  it('exports three completed service failures and an unknown backlog without a terminal record', async () => {
    const collect = startCollecting(() => ({
      ...missedStart,
      checkedAt: 1_796_971_263_545,
      expectedAt: 1_796_971_260_000,
      actualStartAt: 1_796_971_260_010.016,
      lastTriggerAt: 1_796_971_260_000,
      nextTriggerAt: 1_796_971_280_000,
      completedAt: 1_796_971_260_013.232,
      exitStatus: 7,
      schedule: 'observed',
      outcome: 'failure',
      completedCount: 3,
      failedCount: 3,
    }))

    expect(await collect()).toEqual(
      expectedMetrics(
        {
          ...missedStartValues,
          observed_at_seconds: 1_796_971_263.545,
          expected_start_seconds: 1_796_971_260,
          actual_start_seconds: 1_796_971_260.0100162,
          last_trigger_seconds: 1_796_971_260,
          next_trigger_seconds: 1_796_971_280,
          completed_at_seconds: 1_796_971_260.013232,
          exit_status: 7,
          schedule_state: 1,
          result: 0,
          completed_count: 3,
          failed_count: 3,
        },
        unknownTargetValues,
        unknownTargetValues,
      ),
    )
  })

  it('exports the remaining counts and fractional ages after a successful bounded run', async () => {
    const collect = startCollecting(() => ({
      ...missedStart,
      checkedAt: 1_796_971_363_684,
      expectedAt: 1_796_971_360_000,
      actualStartAt: 1_796_971_360_009.984,
      lastTriggerAt: 1_796_971_360_000,
      nextTriggerAt: 1_796_971_380_000,
      completedAt: 1_796_971_360_688.503,
      exitStatus: 0,
      schedule: 'observed',
      outcome: 'success',
      completedCount: 3,
      failedCount: 1,
      backlog: [
        { kind: 'ai_forensic_evidence', count: 0, oldestAgeMs: null },
        { kind: 'ai_model_verification_attempts', count: 0, oldestAgeMs: null },
        { kind: 'ai_run_coordination_entries', count: 0, oldestAgeMs: null },
        { kind: 'export_actor_quota_entries', count: 0, oldestAgeMs: null },
        {
          kind: 'hsa_verification_quota_buckets',
          count: 1,
          oldestAgeMs: 37_060_663,
        },
        {
          kind: 'requirement_import_validation_rate_buckets',
          count: 1,
          oldestAgeMs: 36_760_671,
        },
        {
          kind: 'requirement_import_validation_sessions',
          count: 3,
          oldestAgeMs: 33_488_933,
        },
      ],
    }))

    expect(await collect()).toEqual(
      expectedMetrics(
        {
          ...missedStartValues,
          observed_at_seconds: 1_796_971_363.684,
          expected_start_seconds: 1_796_971_360,
          actual_start_seconds: 1_796_971_360.0099838,
          last_trigger_seconds: 1_796_971_360,
          next_trigger_seconds: 1_796_971_380,
          completed_at_seconds: 1_796_971_360.688503,
          exit_status: 0,
          schedule_state: 1,
          result: 1,
          completed_count: 3,
          failed_count: 1,
        },
        [0, 0, 0, 0, 1, 1, 3],
        [0, 0, 0, 0, 37_060.663, 36_760.671, 33_488.933],
      ),
    )
  })

  it('keeps a missing timer and a partial backlog distinct from an inactive timer and zero rows', async () => {
    let sample = {
      ...missedStart,
      timerActive: null,
      schedule: 'unknown',
      expectedAt: null,
      lastTriggerAt: null,
      nextTriggerAt: null,
      backlog: [
        { kind: 'ai_forensic_evidence', count: 2, oldestAgeMs: null },
        {
          kind: 'ai_model_verification_attempts',
          count: null,
          oldestAgeMs: null,
        },
        { kind: 'ai_run_coordination_entries', count: 0, oldestAgeMs: null },
      ],
    }
    const collect = startCollecting(() => sample)

    expect(await collect()).toEqual(
      expectedMetrics(
        {
          ...missedStartValues,
          expected_start_seconds: 0,
          last_trigger_seconds: 0,
          next_trigger_seconds: 0,
          schedule_state: -1,
          timer_active: -1,
        },
        [2, -1, 0, -1, -1, -1, -1],
        [-1, -1, 0, -1, -1, -1, -1],
      ),
    )

    sample = { ...missedStart, timerActive: false }
    expect((await collect()).kravhantering_cleanup_timer_active).toEqual([
      { attributes: labels, value: 0 },
    ])
  })

  it('does not create an observation or advance its freshness when the source provides no sample', async () => {
    let sample = null
    const collect = startCollecting(() => sample)

    expect(await collect()).toEqual({})

    sample = missedStart
    const lastObserved = await collect()

    sample = null
    expect(await collect()).toEqual(lastObserved)

    sample = { ...missedStart, checkedAt: 1_796_971_203_443 }
    expect((await collect()).kravhantering_cleanup_observed_at_seconds).toEqual(
      [{ attributes: labels, value: 1_796_971_203.443 }],
    )
  })
})
