const READINESS_VALUES = {
  disabled: -2,
  edge_limited: -1,
  dependency_failure: 0,
  ready: 1,
  transport_error: -3,
  unexpected_response: -4,
}
const TRAFFIC_VALUES = { unknown: -1, out_of_traffic: 0, in_traffic: 1 }

function readinessLabels(config, target) {
  return {
    environment: config.environment,
    readiness_pool: config.pool,
    readiness_target: target.name,
  }
}

export function registerReadinessMetrics(meter, config, snapshot) {
  function gauge(name, value) {
    meter
      .createObservableGauge(`kravhantering_readiness_${name}`)
      .addCallback(result => {
        for (const [target, observation] of snapshot) {
          const sample = value(observation)
          if (sample !== undefined)
            result.observe(sample, readinessLabels(config, target))
        }
      })
  }

  gauge('result', observation => READINESS_VALUES[observation.outcome])
  gauge('observed_at_seconds', observation =>
    observation.observedAt === null ? undefined : observation.observedAt / 1000,
  )
  gauge('traffic_state', observation => TRAFFIC_VALUES[observation.traffic])
  gauge('checked_at_seconds', observation => observation.checkedAt / 1000)
}

export function createReadinessAttemptRecorder(logger, config) {
  return (target, outcome, observedAt) => {
    logger.emit({
      attributes: {
        ...readinessLabels(config, target),
        operation: 'readiness',
        outcome,
      },
      body: 'Readiness probe completed',
      timestamp: observedAt,
    })
  }
}
