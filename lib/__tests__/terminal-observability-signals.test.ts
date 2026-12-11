import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
} from '@opentelemetry/sdk-trace-base'
import { afterEach, expect, it, vi } from 'vitest'
import { mcpTools } from '@/lib/mcp/tool-names'
import { createInteractiveLoginSignals } from '@/lib/observability/interactive-login-signals'
import { createMcpToolRecorder } from '@/lib/observability/mcp-tool-signals'

function receivers() {
  const metricExporter = new InMemoryMetricExporter(
    AggregationTemporality.CUMULATIVE,
  )
  const meters = new MeterProvider({
    readers: [new PeriodicExportingMetricReader({ exporter: metricExporter })],
  })
  const spanExporter = new InMemorySpanExporter()
  const traces = new BasicTracerProvider({
    spanProcessors: [new SimpleSpanProcessor(spanExporter)],
  })
  const logExporter = new InMemoryLogRecordExporter()
  const logs = new LoggerProvider({
    processors: [new SimpleLogRecordProcessor({ exporter: logExporter })],
  })

  return {
    meter: meters.getMeter('test'),
    tracer: traces.getTracer('test'),
    logger: logs.getLogger('test'),
    async received() {
      await Promise.all([
        meters.forceFlush(),
        traces.forceFlush(),
        logs.forceFlush(),
      ])
      return {
        metrics: metricExporter
          .getMetrics()[0]
          .scopeMetrics.flatMap(scope => scope.metrics),
        spans: spanExporter.getFinishedSpans(),
        logs: logExporter.getFinishedLogRecords(),
      }
    },
    async shutdown() {
      await Promise.all([meters.shutdown(), traces.shutdown(), logs.shutdown()])
    },
  }
}

afterEach(() => vi.restoreAllMocks())

it('logs and counts every completed login while keeping the bounded correlated trace sample', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  const receiver = receivers()
  try {
    const { record } = createInteractiveLoginSignals(
      receiver.tracer,
      receiver.meter,
      receiver.logger,
    )
    for (let attempt = 0; attempt < 4; attempt += 1) {
      record({ outcome: 'allowed', mfa: 'no_challenge', durationMs: 100 })
    }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      record({ outcome: 'technical_error', callbackMs: 20 })
    }

    const { logs, metrics, spans } = await receiver.received()
    expect(logs).toHaveLength(12)
    expect(
      logs.every(entry => entry.body === 'auth.interactive_login.observed'),
    ).toBe(true)
    expect(logs[3]?.attributes).toMatchObject({
      outcome: 'allowed',
      mfa: 'no_challenge',
    })
    expect(logs[11]?.attributes).toMatchObject({
      outcome: 'technical_error',
      mfa: 'unknown',
    })
    expect(spans).toHaveLength(10)
    expect(logs[0]?.spanContext?.traceId).toBe(spans[0]?.spanContext().traceId)
    expect(logs[3]?.spanContext).toBeUndefined()
    expect(logs[11]?.spanContext).toBeUndefined()
    expect(
      metrics
        .find(
          metric => metric.descriptor.name === 'kravhantering.login.attempts',
        )
        ?.dataPoints.filter(point => point.value !== 0),
    ).toMatchObject([
      { attributes: { outcome: 'allowed' }, value: 4 },
      { attributes: { outcome: 'technical_error' }, value: 8 },
    ])
  } finally {
    await receiver.shutdown()
  }
})

it('logs and counts every MCP tool outcome even when routine traces are not selected', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  const receiver = receivers()
  try {
    const record = createMcpToolRecorder(
      receiver.tracer,
      receiver.meter,
      receiver.logger,
    )
    const startedAt = Date.now()
    const observation = {
      tool: mcpTools.queryCatalog,
      stage: 'result',
      startedAt,
      endedAt: startedAt + 120,
      intervals: [],
      transportStartedAt: undefined,
    } as const
    record({ ...observation, outcome: 'success' })
    record({ ...observation, outcome: 'technical_error' })
    const nextWindow = startedAt + 60_000
    record({
      ...observation,
      outcome: 'timeout',
      stage: 'service',
      startedAt: nextWindow,
      endedAt: nextWindow + 250,
      transportStartedAt: nextWindow - 100,
      intervals: [
        {
          stage: 'validation',
          startedAt: nextWindow,
          endedAt: nextWindow + 20,
        },
        {
          stage: 'service',
          operation: 'getRequirement',
          startedAt: nextWindow + 20,
          endedAt: nextWindow + 250,
        },
      ],
    })

    const { logs, metrics, spans } = await receiver.received()
    expect(logs.map(entry => entry.body)).toEqual([
      'mcp.tool.observed',
      'mcp.tool.observed',
      'mcp.tool.observed',
    ])
    expect(logs.map(entry => entry.attributes)).toMatchObject([
      { outcome: 'success', duration_ms: 120 },
      { outcome: 'technical_error', duration_ms: 120 },
      { outcome: 'timeout', duration_ms: 250 },
    ])
    expect(spans.map(span => span.name)).toEqual([
      'mcp.tool',
      'mcp.transport',
      'mcp.tool.validation',
      'mcp.tool.service',
      'mcp.tool',
      'mcp.transport',
    ])
    expect(logs[0]?.spanContext).toBeUndefined()
    expect(logs[1]?.spanContext?.spanId).toBe(spans[0]?.spanContext().spanId)
    expect(
      metrics
        .find(
          metric =>
            metric.descriptor.name === 'kravhantering.mcp_tool.attempts',
        )
        ?.dataPoints.filter(point => point.value !== 0),
    ).toMatchObject([
      {
        attributes: { outcome: 'success', tool: mcpTools.queryCatalog },
        value: 1,
      },
      {
        attributes: { outcome: 'technical_error', tool: mcpTools.queryCatalog },
        value: 1,
      },
      {
        attributes: { outcome: 'timeout', tool: mcpTools.queryCatalog },
        value: 1,
      },
    ])
  } finally {
    await receiver.shutdown()
  }
})
