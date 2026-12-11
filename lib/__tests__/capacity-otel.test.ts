import { createHash } from 'node:crypto'
import { type Meter, metrics, trace } from '@opentelemetry/api'
import { logs } from '@opentelemetry/api-logs'
import {
  AggregationTemporality,
  InMemoryMetricExporter,
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { recordCapacityDeliveryProbe } from '@/lib/observability/capacity'
import { setCapacityOtelRecorder } from '@/lib/observability/capacity-otel'
import { createCapacityOtelRecorder } from '@/lib/observability/capacity-signals'

const eventCounterAdd = vi.fn()
const throttledCounterAdd = vi.fn()
const histogramRecord = vi.fn()
const spanAddEvent = vi.fn()
const spanEnd = vi.fn()
const spanSetStatus = vi.fn()
const startSpan = vi.fn()
const logEmit = vi.fn()

describe('capacity OpenTelemetry export', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const meter = metrics.getMeter('test')
    setCapacityOtelRecorder(
      createCapacityOtelRecorder(
        { ...trace.getTracer('test'), startSpan, startActiveSpan: vi.fn() },
        {
          ...meter,
          createCounter: (name: string) => ({
            add:
              name === 'kravhantering.capacity.throttled'
                ? throttledCounterAdd
                : eventCounterAdd,
          }),
          createHistogram: () => ({ record: histogramRecord }),
          createGauge: () => ({ record: vi.fn() }),
          createObservableGauge: name => meter.createObservableGauge(name),
        } as Meter,
        { ...logs.getLogger('test'), emit: logEmit },
      ),
    )
    startSpan.mockReturnValue({
      addEvent: spanAddEvent,
      end: spanEnd,
      setStatus: spanSetStatus,
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('does not export when OTel is not explicitly enabled', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'false')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )

    recordCapacityOtelEvent({
      channel: 'capacity-observability',
      correlation_id: 'aaaaaaaa111122223333bbbbbbbbbbbb',
      event: 'capacity.operation.completed',
      event_id: 'event-1',
      level: 'info',
      operation: 'reports.specification_items',
      outcome: 'success',
      request_id: '00000000-1234-4321-abcd-123456789abc',
      source: 'rest',
      ts: '2026-05-17T10:00:00.000Z',
    })

    expect(eventCounterAdd).not.toHaveBeenCalled()
    expect(startSpan).not.toHaveBeenCalled()
    expect(logEmit).not.toHaveBeenCalled()
  })

  it('keeps free-form correlation headers and unrecognized content out of all signals', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )
    recordCapacityOtelEvent({
      correlation_id: 'private-caller-id',
      request_id: 'private-actor-id',
      prompt: 'private-prompt',
      event: 'capacity.operation.completed',
      operation: 'reports.specification_items',
      outcome: 'success',
      source: 'rest',
    })
    expect(logEmit).toHaveBeenCalledOnce()
    expect(startSpan).toHaveBeenCalledOnce()
    expect(eventCounterAdd).toHaveBeenCalledOnce()
    expect(
      JSON.stringify([
        logEmit.mock.calls,
        startSpan.mock.calls,
        eventCounterAdd.mock.calls,
      ]),
    ).not.toContain('private-')
  })

  it('joins an incoming trace and attaches the log to its capacity span', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )
    recordCapacityOtelEvent(
      {
        event: 'capacity.throttled',
        level: 'error',
        outcome: 'failure',
        status_code: 429,
        throttled: true,
      },
      '00-11111111111111111111111111111111-2222222222222222-01',
    )
    expect(trace.getSpanContext(startSpan.mock.calls[0][2])).toMatchObject({
      traceId: '11111111111111111111111111111111',
      spanId: '2222222222222222',
      isRemote: true,
    })
    expect(trace.getSpan(logEmit.mock.calls[0][0].context)).toBe(
      startSpan.mock.results[0].value,
    )
    expect(throttledCounterAdd).toHaveBeenCalledOnce()
  })

  it('counts a threshold warning without counting usage or duration twice', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )
    recordCapacityOtelEvent(
      {
        event: 'capacity.threshold_exceeded',
        level: 'warn',
        status_code: 600,
        duration_ms: 30000,
        token_count: 123,
        cost: 0.12,
      },
      'invalid',
    )
    expect(eventCounterAdd).toHaveBeenCalledOnce()
    expect(histogramRecord).not.toHaveBeenCalled()
    expect(trace.getSpanContext(startSpan.mock.calls[0][2])).toBeUndefined()
  })

  it('sends a capacity probe to both ordinary log sinks without measuring workload', () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    try {
      const reference = '66992a02-ad3a-4bdd-9eac-f51bdb8bfddb'
      const sentAt = '2026-12-11T08:42:00.000Z'
      recordCapacityDeliveryProbe(reference, sentAt)
      expect(info).toHaveBeenCalledOnce()
      const record = JSON.parse(String(info.mock.calls[0][0]))
      expect(record).toEqual({
        channel: 'capacity-observability',
        event: 'capacity.delivery.probe',
        event_id: reference,
        level: 'info',
        outcome: 'success',
        source: 'server',
        ts: sentAt,
      })
      expect(logEmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          body: 'capacity.delivery.probe',
          attributes: record,
        }),
      )
      expect(eventCounterAdd).not.toHaveBeenCalled()
      expect(histogramRecord).not.toHaveBeenCalled()
      expect(startSpan).not.toHaveBeenCalled()
    } finally {
      info.mockRestore()
    }
  })

  it('isolates exporter failures even when the diagnostic sink is unavailable', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )
    const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      setCapacityOtelRecorder(() => {
        throw new Error('export failed')
      })
      expect(() => recordCapacityOtelEvent({})).not.toThrow()
      expect(diagnostic).toHaveBeenCalledOnce()
      diagnostic.mockImplementation(() => {
        throw new Error('sink closed')
      })
      setCapacityOtelRecorder(() => {
        throw 'unavailable'
      })
      expect(() => recordCapacityOtelEvent({})).not.toThrow()
    } finally {
      diagnostic.mockRestore()
    }
  })

  it('exports metrics, spans, and logs from safe capacity payloads', async () => {
    vi.stubEnv('OTEL_SDK_ENABLED', 'true')
    vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318')
    const { recordCapacityOtelEvent } = await import(
      '@/lib/observability/capacity-otel'
    )

    recordCapacityOtelEvent({
      channel: 'capacity-observability',
      correlation_id: 'aaaaaaaa111122223333bbbbbbbbbbbb',
      cost: 0.12,
      duration_ms: 42,
      event: 'capacity.operation.completed',
      event_id: 'event-1',
      item_count: 3,
      level: 'info',
      operation: 'ai.generate-requirements',
      outcome: 'success',
      request_id: '00000000-1234-4321-abcd-123456789abc',
      source: 'rest',
      status_code: 200,
      token_count: 100,
      ts: '2026-05-17T10:00:00.000Z',
    })

    expect(eventCounterAdd).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        event: 'capacity.operation.completed',
        operation: 'ai.generate-requirements',
        outcome: 'success',
        source: 'rest',
        status_code: '200',
      }),
    )
    expect(eventCounterAdd.mock.calls[0]?.[1]).not.toHaveProperty('request_id')
    expect(eventCounterAdd.mock.calls[0]?.[1]).not.toHaveProperty(
      'correlation_id',
    )
    expect(histogramRecord).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ operation: 'ai.generate-requirements' }),
    )
    expect(startSpan).toHaveBeenCalledWith(
      'capacity ai.generate-requirements',
      expect.objectContaining({
        attributes: expect.objectContaining({
          correlation_id: createHash('sha256')
            .update('aaaaaaaa111122223333bbbbbbbbbbbb')
            .digest('hex'),
          request_id: createHash('sha256')
            .update('00000000-1234-4321-abcd-123456789abc')
            .digest('hex'),
        }),
      }),
      expect.anything(),
    )
    expect(logEmit).toHaveBeenCalledWith(
      expect.objectContaining({
        attributes: expect.objectContaining({
          correlation_id: createHash('sha256')
            .update('aaaaaaaa111122223333bbbbbbbbbbbb')
            .digest('hex'),
          request_id: createHash('sha256')
            .update('00000000-1234-4321-abcd-123456789abc')
            .digest('hex'),
        }),
        body: 'capacity.operation.completed',
      }),
    )
  })

  it.each([
    [false, 'library_requirements', 'csv', 'data_subject'],
    [true, 'data_subject', 'json', 'library_requirements'],
  ])(
    'provides current delivery evidence before any report attempts (protected=%s)',
    async (restrictedReports, family, format, otherAudience) => {
      const exporter = new InMemoryMetricExporter(
        AggregationTemporality.CUMULATIVE,
      )
      const provider = new MeterProvider({
        readers: [new PeriodicExportingMetricReader({ exporter })],
      })
      try {
        createCapacityOtelRecorder(
          trace.getTracer('report-test'),
          provider.getMeter('report-test'),
          logs.getLogger('report-test'),
          { restrictedReports },
        )

        const before = Date.now() / 1000
        await provider.forceFlush()
        const instruments = exporter
          .getMetrics()
          .flatMap(batch => batch.scopeMetrics.flatMap(scope => scope.metrics))
        const delivery = instruments.find(
          instrument =>
            instrument.descriptor.name === 'kravhantering.report.telemetry',
        )
        const series = delivery?.dataPoints.find(
          point =>
            point.attributes.report_family === family &&
            point.attributes.output_format === format,
        )
        expect(series?.value).toBeGreaterThanOrEqual(before)
        expect(
          delivery?.dataPoints.map(point => point.attributes.report_family),
        ).not.toContain(otherAudience)
        expect(
          instruments.map(instrument => instrument.descriptor.name),
        ).not.toContain('kravhantering.report.attempts')
      } finally {
        await provider.shutdown()
      }
    },
  )
})
