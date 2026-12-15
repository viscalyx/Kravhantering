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
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiRunTelemetryEvent } from '@/lib/ai/run-coordinator'
import { createAiRunOtelRecorder } from '@/lib/observability/ai-run-signals'
import {
  aiRunTelemetry,
  recordAiRunTelemetryEvent,
} from '@/lib/observability/ai-runs'

function event(
  overrides: Partial<AiRunTelemetryEvent> = {},
): AiRunTelemetryEvent {
  return {
    adapterType: 'openrouter',
    adapterVersion: '1',
    aiConnectionId: '10000000-0000-4000-8000-000000000001',
    aiConnectionModelRevisionId: '20000000-0000-4000-8000-000000000001',
    aiRunProfileConfigurationVersion: 1,
    aiRunProfileId: '30000000-0000-4000-8000-000000000001',
    applicationRunId: '40000000-0000-4000-8000-000000000001',
    correlationId: '50000000-0000-4000-8000-000000000001',
    name: 'ai_run_terminal',
    requestId: '60000000-0000-4000-8000-000000000001',
    runType: 'generate_without_images',
    ...overrides,
  }
}

describe('AI run observability', () => {
  afterEach(() => vi.restoreAllMocks())

  it('emits bounded content-free operational dimensions', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    recordAiRunTelemetryEvent(
      event({
        durationMs: 125,
        outcome: 'completed',
        retryCount: 1,
        usage: {
          analysisTokens: { reason: 'not_reported', status: 'unavailable' },
          cost: {
            status: 'reported',
            value: { amount: '0.0042', currency: 'USD' },
          },
          inputTokens: { status: 'reported', value: 12 },
          outputTokens: { status: 'reported', value: 7 },
          totalTokens: { status: 'reported', value: 19 },
        },
      }),
    )

    const payload = JSON.parse(String(info.mock.calls[0]?.[0]))
    expect(payload).toMatchObject({
      adapter_type: 'openrouter',
      channel: 'ai-run-observability',
      cost_amount: '0.0042',
      cost_currency: 'USD',
      event: 'ai_run_terminal',
      level: 'info',
      outcome: 'completed',
      retry_count: 1,
      total_tokens: 19,
    })
    for (const forbiddenField of [
      'prompt',
      'image_bytes',
      'output_text',
      'endpoint',
      'credential',
      'secret_reference',
    ]) {
      expect(payload).not.toHaveProperty(forbiddenField)
    }
  })

  it.each([
    'ai_alarm_authentication_failed',
    'ai_alarm_breaker_opened',
    'ai_alarm_active_profile_blocked',
  ] as const)('marks binding alarm event %s as error', name => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    aiRunTelemetry.emit(event({ name }))

    expect(JSON.parse(String(error.mock.calls[0]?.[0]))).toMatchObject({
      channel: 'ai-run-observability',
      event: name,
      level: 'error',
    })
  })

  it('fails telemetry closed without breaking the request path', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)

    expect(() =>
      recordAiRunTelemetryEvent(
        event({ applicationRunId: 'unsafe\n{"prompt":"leak"}' }),
      ),
    ).not.toThrow()
    expect(String(error.mock.calls[0]?.[0])).toContain(
      '[ai-run-observability] failed to record event',
    )
    expect(JSON.stringify(error.mock.calls)).not.toContain('leak')
  })

  it('normalizes every optional operational field without content', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    recordAiRunTelemetryEvent(
      event({
        activeConcurrency: 2,
        actorId: 'actor:opaque',
        attempt: 1,
        breakerStatus: 'closed',
        cancellationReason: 'client_abort',
        failureCategory: 'adapter_failure',
        healthStatus: 'healthy',
        probeKind: 'manual',
        queueDepth: 0,
        queueWaitMs: 4,
        timeToFirstAnalysisDeltaMs: 6,
        timeToFirstDeltaMs: 5,
        timeToFirstOutputDeltaMs: 7,
        usage: {
          analysisTokens: { status: 'reported', value: 2 },
          cost: { status: 'unavailable', reason: 'not_reported' },
          inputTokens: { status: 'unavailable', reason: 'not_reported' },
          outputTokens: { status: 'reported', value: -1 },
          totalTokens: { status: 'reported', value: 12 },
        },
      }),
    )

    const payload = JSON.parse(String(info.mock.calls[0]?.[0]))
    expect(payload).toMatchObject({
      active_concurrency: 2,
      actor_id: 'actor:opaque',
      analysis_tokens: 2,
      breaker_status: 'closed',
      health_status: 'healthy',
      probe_kind: 'manual',
      queue_depth: 0,
    })
    expect(payload).not.toHaveProperty('output_tokens')
  })

  it.each([
    { amount: '-1', currency: 'USD' },
    { amount: '9'.repeat(81), currency: 'USD' },
    { amount: '1', currency: 'provider-secret' },
    { amount: '1', currency: 'ZZZ' },
  ])('emits an otherwise valid terminal with invalid cost %#', value => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined)

    recordAiRunTelemetryEvent(
      event({
        name: 'ai_provider_attempt_terminal',
        outcome: 'completed',
        usage: {
          analysisTokens: { reason: 'not_reported', status: 'unavailable' },
          cost: { status: 'reported', value },
          inputTokens: { status: 'reported', value: 1 },
          outputTokens: { status: 'reported', value: 2 },
          totalTokens: { status: 'reported', value: 3 },
        },
      }),
    )

    const payload = JSON.parse(String(info.mock.calls[0]?.[0]))
    expect(payload).toMatchObject({
      event: 'ai_provider_attempt_terminal',
      outcome: 'completed',
      total_tokens: 3,
    })
    expect(payload).not.toHaveProperty('cost_amount')
    expect(payload).not.toHaveProperty('cost_currency')
  })

  it('contains a failing primary and fallback logger', () => {
    vi.spyOn(console, 'info').mockImplementation(() => {
      throw new Error('logger unavailable')
    })
    const error = vi.spyOn(console, 'error').mockImplementation(() => {
      throw new Error('logger unavailable')
    })

    expect(() => recordAiRunTelemetryEvent(event())).not.toThrow()
    expect(error).toHaveBeenCalledTimes(1)
  })

  it('preserves both alarm records with a bounded failure reason', async () => {
    const meters = new MeterProvider()
    const spans = new BasicTracerProvider()
    const exporter = new InMemoryLogRecordExporter()
    const logs = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter })],
    })
    const record = createAiRunOtelRecorder(
      spans.getTracer('test'),
      meters.getMeter('test'),
      logs.getLogger('test'),
    )
    try {
      record(
        event({
          name: 'ai_alarm_authentication_failed',
          failureCategory: 'authentication_failed',
        }),
        'event-1',
      )
      record(
        event({
          name: 'ai_alarm_breaker_opened',
          failureCategory: 'authentication_failed',
        }),
        'event-2',
      )
      record(
        event({
          name: 'ai_alarm_breaker_opened',
          failureCategory: 'connection_unavailable',
        }),
        'event-3',
      )
      await logs.forceFlush()

      const records = exporter.getFinishedLogRecords()
      expect(records.map(entry => entry.body)).toEqual([
        'ai_alarm_authentication_failed',
        'ai_alarm_breaker_opened',
        'ai_alarm_breaker_opened',
      ])
      expect(records.map(entry => entry.attributes)).toEqual([
        {
          adapter_type: 'openrouter',
          alert: 'authentication_failed',
          environment: expect.any(String),
          event_id: 'event-1',
          reason: 'authentication_failed',
          run_type: 'generate_without_images',
        },
        {
          adapter_type: 'openrouter',
          alert: 'breaker_opened',
          environment: expect.any(String),
          event_id: 'event-2',
          reason: 'authentication_failed',
          run_type: 'generate_without_images',
        },
        {
          adapter_type: 'openrouter',
          alert: 'breaker_opened',
          environment: expect.any(String),
          event_id: 'event-3',
          reason: 'connection_unavailable',
          run_type: 'generate_without_images',
        },
      ])
    } finally {
      await Promise.all([meters.shutdown(), spans.shutdown(), logs.shutdown()])
    }
  })

  it('counts every terminal and records reported cost once per run and currency', async () => {
    const metricExporter = new InMemoryMetricExporter(
      AggregationTemporality.CUMULATIVE,
    )
    const meters = new MeterProvider({
      readers: [
        new PeriodicExportingMetricReader({ exporter: metricExporter }),
      ],
    })
    const spanExporter = new InMemorySpanExporter()
    const spans = new BasicTracerProvider({
      spanProcessors: [new SimpleSpanProcessor(spanExporter)],
    })
    const logExporter = new InMemoryLogRecordExporter()
    const logs = new LoggerProvider({
      processors: [new SimpleLogRecordProcessor({ exporter: logExporter })],
    })
    const record = createAiRunOtelRecorder(
      spans.getTracer('test'),
      meters.getMeter('test'),
      logs.getLogger('test'),
    )
    try {
      const endedAt = Date.now()
      const usage = {
        analysisTokens: { status: 'unavailable', reason: 'not_reported' },
        cost: { status: 'reported', value: { amount: '0', currency: 'USD' } },
        inputTokens: { status: 'reported', value: 1 },
        outputTokens: { status: 'reported', value: 0 },
        totalTokens: { status: 'reported', value: 1 },
      } as const
      const failed = {
        durationMs: 45,
        endedAt: endedAt - 60,
        failureCategory: 'connection_unavailable',
        outcome: 'failed',
      } as const
      const completed = {
        durationMs: 10,
        endedAt: endedAt - 20,
        outcome: 'completed',
      } as const
      record(
        event({ ...failed, name: 'ai_provider_attempt_terminal' }),
        'attempt-1',
      )
      record(
        event({ ...completed, usage, name: 'ai_provider_attempt_terminal' }),
        'attempt-2',
      )
      record(
        event({
          ...completed,
          durationMs: 2_000,
          endedAt,
          queueWaitMs: 40,
          providerAttempts: [failed, completed],
          usage,
        }),
        'run-1',
      )
      record(
        event({
          outcome: 'failed',
          usage: {
            ...usage,
            cost: {
              status: 'reported',
              value: { amount: '1e-7', currency: 'EUR' },
            },
          },
        }),
        'run-2',
      )
      record(
        event({
          outcome: 'failed',
          usage: {
            ...usage,
            cost: {
              status: 'reported',
              value: { amount: '1e309', currency: 'EUR' },
            },
          },
        }),
        'run-3',
      )
      await Promise.all([
        meters.forceFlush(),
        spans.forceFlush(),
        logs.forceFlush(),
      ])
      const metrics = metricExporter
        .getMetrics()[0]
        .scopeMetrics.flatMap(scope => scope.metrics)
      const histogram = metrics.find(
        metric => metric.descriptor.name === 'kravhantering.ai.cost',
      )
      expect(histogram?.dataPoints).toMatchObject([
        { attributes: { currency: 'USD' }, value: { count: 1, sum: 0 } },
        { attributes: { currency: 'EUR' }, value: { count: 1, sum: 1e-7 } },
      ])
      const coverage = metrics.find(
        metric => metric.descriptor.name === 'kravhantering.ai.usage.coverage',
      )
      expect(
        coverage?.dataPoints.filter(
          point => point.attributes.metric === 'cost',
        ),
      ).toMatchObject([
        { attributes: { coverage: 'reported' }, value: 2 },
        { attributes: { coverage: 'unknown' }, value: 1 },
      ])
      const attempts = metrics.find(
        metric => metric.descriptor.name === 'kravhantering.ai.attempts',
      )
      expect(attempts?.dataPoints).toMatchObject([
        {
          attributes: {
            operation: 'provider_attempt',
            outcome: 'failed',
            technical: true,
          },
          value: 1,
        },
        {
          attributes: {
            operation: 'provider_attempt',
            outcome: 'completed',
            technical: false,
          },
          value: 1,
        },
        {
          attributes: {
            operation: 'run',
            outcome: 'completed',
            technical: false,
          },
          value: 1,
        },
        {
          attributes: { operation: 'run', outcome: 'failed', technical: true },
          value: 2,
        },
      ])
      const run = spanExporter
        .getFinishedSpans()
        .find(span => span.name === 'ai.run')
      const children = spanExporter
        .getFinishedSpans()
        .filter(
          span => span.parentSpanContext?.spanId === run?.spanContext().spanId,
        )
      expect(children.map(span => span.name)).toEqual([
        'ai.queue',
        'ai.provider_attempt',
        'ai.provider_attempt',
      ])
      expect(
        logExporter
          .getFinishedLogRecords()
          .filter(entry => entry.attributes.event_id === 'run-1'),
      ).toHaveLength(1)
      expect(
        JSON.stringify(
          logExporter.getFinishedLogRecords().map(entry => entry.attributes),
        ),
      ).not.toContain('40000000-0000')
    } finally {
      await Promise.all([meters.shutdown(), spans.shutdown(), logs.shutdown()])
    }
  })
})
