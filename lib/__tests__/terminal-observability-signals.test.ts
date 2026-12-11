import { context, ROOT_CONTEXT, TraceFlags, trace } from '@opentelemetry/api'
import { SeverityNumber } from '@opentelemetry/api-logs'
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
} from '@opentelemetry/sdk-logs'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  InstrumentType,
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
import { createAccessOtelRecorder } from '@/lib/observability/access-signals'
import { createAiRunOtelRecorder } from '@/lib/observability/ai-run-signals'
import { createHsaVerificationRecorder } from '@/lib/observability/hsa-verification-signals'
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
      const latestMetrics = metricExporter.getMetrics().at(-1)
      return {
        metrics:
          latestMetrics?.scopeMetrics.flatMap(scope => scope.metrics) ?? [],
        spans: spanExporter.getFinishedSpans(),
        logs: logExporter.getFinishedLogRecords(),
      }
    },
    async shutdown() {
      await Promise.all([meters.shutdown(), traces.shutdown(), logs.shutdown()])
    },
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

it.each([
  { namespace: 'access', createRecorder: createAccessOtelRecorder },
  { namespace: 'hsa', createRecorder: createHsaVerificationRecorder },
  { namespace: 'mcp_tool', createRecorder: createMcpToolRecorder },
  { namespace: 'ai', createRecorder: createAiRunOtelRecorder },
])(
  'exports fixed start and current collection timestamps for $namespace',
  async ({ namespace, createRecorder }) => {
    vi.stubEnv(
      'OTEL_RESOURCE_ATTRIBUTES',
      'deployment.environment.name=test-otel',
    )
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_125)
    const receiver = receivers()
    try {
      createRecorder(receiver.tracer, receiver.meter, receiver.logger)

      for (const [now, observation] of [
        [1_800_000_003_250, 1_800_000_003.25],
        [1_800_000_007_500, 1_800_000_007.5],
      ]) {
        clock.mockReturnValue(now)
        const { metrics } = await receiver.received()
        for (const [suffix, value] of Object.entries({
          started: 1_800_000_000.125,
          observation,
        })) {
          const name = `kravhantering.${namespace}.${suffix}`
          const metric = metrics.find(entry => entry.descriptor.name === name)
          expect(metric?.descriptor).toMatchObject({
            description: '',
            type: InstrumentType.OBSERVABLE_GAUGE,
            unit: 's',
          })
          expect(
            metric?.dataPoints.map(point => ({
              attributes: point.attributes,
              value: point.value,
            })),
          ).toEqual([{ attributes: { environment: 'test-otel' }, value }])
        }
      }
    } finally {
      await receiver.shutdown()
    }
  },
)

function setUnrelatedActiveTrace() {
  vi.spyOn(context, 'active').mockReturnValue(
    trace.setSpanContext(ROOT_CONTEXT, {
      traceId: 'a'.repeat(32),
      spanId: 'b'.repeat(16),
      traceFlags: TraceFlags.SAMPLED,
    }),
  )
}

it('counts and logs sampled and unsampled session outcomes without borrowing the active trace', async () => {
  const sample = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  setUnrelatedActiveTrace()
  const receiver = receivers()
  try {
    const record = createAccessOtelRecorder(
      receiver.tracer,
      receiver.meter,
      receiver.logger,
    )
    const endedAt = Date.now()
    const session = {
      operation: 'session',
      stage: 'session_validation',
      endedAt,
      duration: 20,
    } as const
    record({ ...session, outcome: 'success', reason: 'session_valid' }, [])
    record({ ...session, outcome: 'rejected', reason: 'expired' }, [])
    sample.mockReturnValueOnce(0.01)
    record({ ...session, outcome: 'success', reason: 'session_valid' }, [])
    record(
      {
        ...session,
        outcome: 'technical_error',
        reason: 'session_unavailable',
        blocking: true,
      },
      [{ stage: 'session_validation', startedAt: endedAt - 20, endedAt }],
    )

    const { logs, metrics, spans } = await receiver.received()
    expect(logs.map(entry => entry.body)).toEqual(
      Array(4).fill('access.observed'),
    )
    expect(logs.map(entry => entry.attributes)).toMatchObject([
      { operation: 'session', outcome: 'success', reason: 'session_valid' },
      { operation: 'session', outcome: 'rejected', reason: 'expired' },
      { operation: 'session', outcome: 'success', reason: 'session_valid' },
      {
        operation: 'session',
        outcome: 'technical_error',
        reason: 'session_unavailable',
      },
    ])
    expect(logs[0]?.spanContext).toBeUndefined()
    expect(logs[1]?.spanContext).toBeUndefined()
    expect(spans.map(span => span.name)).toEqual([
      'access.session',
      'access.session_validation',
      'access.session',
    ])
    expect(logs[2]?.spanContext?.spanId).toBe(spans[0]?.spanContext().spanId)
    expect(logs[3]?.spanContext?.spanId).toBe(spans[2]?.spanContext().spanId)
    expect(logs[3]?.severityNumber).toBe(SeverityNumber.ERROR)
    expect(
      metrics
        .find(
          metric => metric.descriptor.name === 'kravhantering.access.attempts',
        )
        ?.dataPoints.filter(point => point.value !== 0),
    ).toMatchObject([
      { attributes: { operation: 'session', outcome: 'success' }, value: 2 },
      { attributes: { operation: 'session', outcome: 'rejected' }, value: 1 },
      {
        attributes: { operation: 'session', outcome: 'technical_error' },
        value: 1,
      },
    ])
  } finally {
    await receiver.shutdown()
  }
})

it('counts and logs all HSA outcomes with trace links only for selected attempts', async () => {
  const sample = vi.spyOn(Math, 'random').mockReturnValue(0.5)
  setUnrelatedActiveTrace()
  const receiver = receivers()
  try {
    const record = createHsaVerificationRecorder(
      receiver.tracer,
      receiver.meter,
      receiver.logger,
    )
    const startedAt = Date.now()
    const local = {
      operation: 'local_verification',
      stage: 'local_read',
      startedAt,
      endedAt: startedAt + 10,
    } as const
    const lookup = {
      operation: 'external_lookup',
      stage: 'lookup',
      startedAt,
      endedAt: startedAt + 40,
    } as const
    const localReuse = { ...local, outcome: 'local_reuse' } as const
    expect(record(localReuse, [])).toBeUndefined()
    expect(
      record({ ...local, stage: 'quota', outcome: 'quota_rejected' }, []),
    ).toBeUndefined()
    expect(record({ ...lookup, outcome: 'not_found' }, [])).toBeUndefined()
    sample.mockReturnValueOnce(0.01)
    const localTraceId = record(localReuse, [])
    const slowTraceId = record(
      { ...lookup, outcome: 'hit', endedAt: startedAt + 1000 },
      [],
    )
    const timeoutTraceId = record({ ...lookup, outcome: 'timeout' }, [lookup])

    const { logs, metrics, spans } = await receiver.received()
    expect(logs.map(entry => entry.body)).toEqual(
      Array(6).fill('hsa.verification.observed'),
    )
    expect(logs.map(entry => entry.attributes)).toMatchObject([
      {
        operation: 'local_verification',
        outcome: 'local_reuse',
        duration_ms: 10,
      },
      {
        operation: 'local_verification',
        outcome: 'quota_rejected',
        duration_ms: 10,
      },
      { operation: 'external_lookup', outcome: 'not_found', duration_ms: 40 },
      {
        operation: 'local_verification',
        outcome: 'local_reuse',
        duration_ms: 10,
      },
      { operation: 'external_lookup', outcome: 'hit', duration_ms: 1000 },
      { operation: 'external_lookup', outcome: 'timeout', duration_ms: 40 },
    ])
    expect(spans.map(span => span.name)).toEqual([
      'hsa.local_verification',
      'hsa.external_lookup',
      'hsa.lookup',
      'hsa.external_lookup',
    ])
    expect(logs.map(entry => entry.spanContext?.spanId)).toEqual([
      undefined,
      undefined,
      undefined,
      spans[0]?.spanContext().spanId,
      spans[1]?.spanContext().spanId,
      spans[3]?.spanContext().spanId,
    ])
    expect([localTraceId, slowTraceId, timeoutTraceId]).toEqual(
      [spans[0], spans[1], spans[3]].map(span => span?.spanContext().traceId),
    )
    expect(logs[5]?.severityNumber).toBe(SeverityNumber.ERROR)
    expect(
      metrics
        .find(metric => metric.descriptor.name === 'kravhantering.hsa.attempts')
        ?.dataPoints.filter(point => point.value !== 0),
    ).toMatchObject([
      {
        attributes: { operation: 'external_lookup', outcome: 'hit' },
        value: 1,
      },
      {
        attributes: { operation: 'external_lookup', outcome: 'not_found' },
        value: 1,
      },
      {
        attributes: { operation: 'external_lookup', outcome: 'timeout' },
        value: 1,
      },
      {
        attributes: { operation: 'local_verification', outcome: 'local_reuse' },
        value: 2,
      },
      {
        attributes: {
          operation: 'local_verification',
          outcome: 'quota_rejected',
        },
        value: 1,
      },
    ])
  } finally {
    await receiver.shutdown()
  }
})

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
