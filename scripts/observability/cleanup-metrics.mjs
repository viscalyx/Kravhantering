import { cleanupTargets } from './cleanup-observation.mjs'

const timestampInSeconds = timestamp => (timestamp ?? 0) / 1000

export function registerCleanupMetrics(meter, config, latest) {
  const labels = {
    environment: config.environment,
    cleanup_host: config.host,
    operation: 'transient_state_cleanup',
  }
  function gauge(name, value) {
    meter
      .createObservableGauge(`kravhantering_cleanup_${name}`)
      .addCallback(result => {
        const sample = latest()
        if (sample === null) return
        result.observe(value(sample), labels)
      })
  }
  gauge('observed_at_seconds', sample => timestampInSeconds(sample.checkedAt))
  gauge('expected_start_seconds', sample =>
    timestampInSeconds(sample.expectedAt),
  )
  gauge('actual_start_seconds', sample =>
    timestampInSeconds(sample.actualStartAt),
  )
  gauge('last_trigger_seconds', sample =>
    timestampInSeconds(sample.lastTriggerAt),
  )
  gauge('next_trigger_seconds', sample =>
    timestampInSeconds(sample.nextTriggerAt),
  )
  gauge('completed_at_seconds', sample =>
    timestampInSeconds(sample.completedAt),
  )
  gauge('exit_status', sample => sample.exitStatus ?? -1)
  gauge(
    'schedule_state',
    sample => ({ unknown: -1, missed: 0, observed: 1 })[sample.schedule],
  )
  gauge('timer_active', sample =>
    sample.timerActive === null ? -1 : Number(sample.timerActive),
  )
  gauge(
    'result',
    sample => ({ unknown: -1, failure: 0, success: 1 })[sample.outcome],
  )
  gauge('window_seconds', () => config.windowSeconds)
  gauge('completed_count', sample => sample.completedCount)
  gauge('failed_count', sample => sample.failedCount)

  for (const [name, value] of [
    ['remaining_expired_count', target => target?.count ?? -1],
    [
      'remaining_oldest_age_seconds',
      target => {
        if (target?.count === 0) return 0
        return target?.oldestAgeMs == null ? -1 : target.oldestAgeMs / 1000
      },
    ],
  ]) {
    meter
      .createObservableGauge(`kravhantering_cleanup_${name}`)
      .addCallback(result => {
        const sample = latest()
        if (sample === null) return
        const targets = new Map(
          sample.backlog.map(target => [target.kind, target]),
        )
        for (const cleanupTarget of cleanupTargets) {
          result.observe(value(targets.get(cleanupTarget)), {
            ...labels,
            cleanup_target: cleanupTarget,
          })
        }
      })
  }
}
