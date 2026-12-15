import type { Meter } from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import type { AiControlObservation } from './ai-control-observation'
import { getOpenTelemetryEnvironment } from './otel-config'

function controlAttributes(
  observation: Readonly<AiControlObservation>,
  environment: string,
) {
  return {
    environment,
    control: observation.control,
    run_type: 'runType' in observation ? observation.runType : 'not_applicable',
    outcome: observation.outcome,
    result: observation.result,
    active_profile_impact: observation.activeProfileImpact,
  }
}

export function createAiControlRecorder(
  meter: Meter,
  logger: Logger,
): (observation: Readonly<AiControlObservation>) => void {
  const environment = getOpenTelemetryEnvironment()
  const latest = new Map<string, Readonly<AiControlObservation>>()
  const first = new Map<string, Readonly<AiControlObservation>>()
  const attempts = meter.createCounter('kravhantering.ai_control.attempts', {
    unit: '{attempt}',
    description:
      'Terminal AI configuration, health and synthetic safety checks.',
  })
  meter
    .createObservableGauge('kravhantering.ai_control.first_completed', {
      unit: 's',
    })
    .addCallback(result => {
      for (const observation of first.values()) {
        result.observe(
          observation.observedAt / 1_000,
          controlAttributes(observation, environment),
        )
      }
    })
  meter
    .createObservableGauge('kravhantering.ai_control.last_completed', {
      unit: 's',
    })
    .addCallback(result => {
      for (const observation of latest.values()) {
        result.observe(
          observation.observedAt / 1_000,
          controlAttributes(observation, environment),
        )
      }
    })

  return observation => {
    const attributes = controlAttributes(observation, environment)
    const key = JSON.stringify([attributes.control, attributes.run_type])
    const previous = latest.get(key)
    if (!previous || observation.observedAt >= previous.observedAt) {
      latest.set(key, observation)
    }
    const series = JSON.stringify(attributes)
    if (!first.has(series)) first.set(series, observation)
    attempts.add(1, attributes)
    logger.emit({
      attributes: {
        ...attributes,
        duration_ms: Math.round(observation.durationMs),
      },
      body: 'ai.control.completed',
      severityNumber: SeverityNumber.INFO,
      timestamp: observation.observedAt,
    })
  }
}
