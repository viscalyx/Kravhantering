import {
  type Meter,
  ROOT_CONTEXT,
  SpanStatusCode,
  type Tracer,
  trace,
} from '@opentelemetry/api'
import { type Logger, SeverityNumber } from '@opentelemetry/api-logs'
import { mcpTools } from '@/lib/mcp/tool-names'
import { type McpToolObservation, toolOutcomes } from './mcp-tool-observation'
import { getOpenTelemetryEnvironment } from './otel-config'

export function createMcpToolRecorder(
  tracer: Tracer,
  meter: Meter,
  logger: Logger,
): (event: McpToolObservation) => void {
  const environment = getOpenTelemetryEnvironment()
  const attempts = meter.createCounter('kravhantering.mcp_tool.attempts', {
    description: 'Interpreted terminal outcomes for registered MCP tools.',
    unit: '{attempt}',
  })
  const timeouts = meter.createCounter('kravhantering.mcp_tool.timeouts', {
    description: 'Observed MCP tool timeouts by stage.',
    unit: '{attempt}',
  })
  const duration = meter.createHistogram('kravhantering.mcp_tool.duration', {
    description:
      'Elapsed time from the registered tool entry to interpreted outcome.',
    unit: 'ms',
    advice: {
      explicitBucketBoundaries: [
        1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 1500, 2500, 5000, 10000,
        30000,
      ],
    },
  })
  meter
    .createObservableGauge('kravhantering.mcp_tool.observation', { unit: 's' })
    .addCallback(result => result.observe(Date.now() / 1000, { environment }))
  const startedAt = Date.now() / 1000
  meter
    .createObservableGauge('kravhantering.mcp_tool.started', { unit: 's' })
    .addCallback(result => result.observe(startedAt, { environment }))

  type DurationAttributes = Pick<
    McpToolObservation,
    'tool' | 'outcome' | 'stage'
  >
  const firstDuration = new Map<
    string,
    { at: number; attributes: DurationAttributes }
  >()
  meter
    .createObservableGauge('kravhantering.mcp_tool.duration_started', {
      unit: 's',
    })
    .addCallback(result => {
      for (const { at, attributes } of firstDuration.values()) {
        result.observe(at, { environment, ...attributes })
      }
    })
  for (const tool of Object.values(mcpTools)) {
    for (const outcome of toolOutcomes) {
      attempts.add(0, { environment, tool, outcome })
    }
    for (const stage of ['validation', 'execution', 'service', 'result']) {
      timeouts.add(0, { environment, tool, stage })
    }
  }

  let sampleWindowStartedAt = startedAt * 1000
  let samples = 0
  return (event: McpToolObservation) => {
    const {
      tool,
      outcome,
      stage,
      startedAt,
      endedAt,
      transportStartedAt,
      intervals,
    } = event
    const elapsed = endedAt - startedAt
    const population = { environment, tool, outcome }
    const attributes = { ...population, stage }
    attempts.add(1, population)
    if (outcome === 'timeout') timeouts.add(1, { environment, tool, stage })
    duration.record(elapsed, attributes)
    const key = `${tool}/${outcome}/${stage}`
    if (!firstDuration.has(key)) {
      firstDuration.set(key, {
        at: endedAt / 1000,
        attributes: { tool, outcome, stage },
      })
    }

    if (endedAt - sampleWindowStartedAt >= 60_000) {
      samples = 0
      sampleWindowStartedAt = endedAt
    }
    const technical = outcome === 'technical_error' || outcome === 'timeout'
    const priority = technical || elapsed >= 1000
    let logContext = ROOT_CONTEXT
    if (samples < (priority ? 60 : 20) && (priority || Math.random() < 0.1)) {
      samples += 1

      const transport = tracer.startSpan(
        'mcp.transport',
        {
          attributes: { environment, stage: 'transport' },
          startTime: transportStartedAt ?? startedAt,
        },
        ROOT_CONTEXT,
      )
      const toolSpan = tracer.startSpan(
        'mcp.tool',
        { attributes, startTime: startedAt },
        trace.setSpan(ROOT_CONTEXT, transport),
      )
      logContext = trace.setSpan(ROOT_CONTEXT, toolSpan)
      for (const interval of intervals) {
        tracer
          .startSpan(
            `mcp.tool.${interval.stage}`,
            {
              attributes: {
                stage: interval.stage,
                ...(interval.operation === undefined
                  ? {}
                  : { operation: interval.operation }),
              },
              startTime: interval.startedAt,
            },
            logContext,
          )
          .end(interval.endedAt)
      }
      toolSpan.setStatus({
        code: technical ? SpanStatusCode.ERROR : SpanStatusCode.OK,
      })
      toolSpan.end(endedAt)
      transport.end(endedAt)
    }
    logger.emit({
      body: 'mcp.tool.observed',
      context: logContext,
      attributes: { ...attributes, duration_ms: elapsed },
      timestamp: endedAt,
      severityNumber: technical ? SeverityNumber.ERROR : SeverityNumber.INFO,
    })
  }
}
