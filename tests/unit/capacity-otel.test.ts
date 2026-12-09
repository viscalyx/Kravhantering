import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const eventCounterAdd = vi.fn()
const throttledCounterAdd = vi.fn()
const histogramRecord = vi.fn()
const spanAddEvent = vi.fn()
const spanEnd = vi.fn()
const spanSetStatus = vi.fn()
const startSpan = vi.fn()
const logEmit = vi.fn()

vi.mock('@opentelemetry/api', () => ({
  metrics: {
    getMeter: () => ({
      createCounter: (name: string) => ({
        add:
          name === 'kravhantering.capacity.throttled'
            ? throttledCounterAdd
            : eventCounterAdd,
      }),
      createHistogram: () => ({
        record: histogramRecord,
      }),
    }),
  },
  SpanStatusCode: {
    ERROR: 2,
    OK: 1,
  },
  trace: {
    getTracer: () => ({
      startSpan,
    }),
  },
}))

vi.mock('@opentelemetry/api-logs', () => ({
  logs: {
    getLogger: () => ({
      emit: logEmit,
    }),
  },
  SeverityNumber: {
    ERROR: 17,
    INFO: 9,
    WARN: 13,
  },
}))

describe('capacity OpenTelemetry export', () => {
  beforeEach(async () => {
    const { metrics, trace } = await import('@opentelemetry/api')
    const { logs } = await import('@opentelemetry/api-logs')
    const { initializeCapacityOtel } = await import(
      '@/lib/observability/capacity-otel'
    )
    initializeCapacityOtel(
      trace.getTracer('test'),
      metrics.getMeter('test'),
      logs.getLogger('test'),
    )
    startSpan.mockReturnValue({
      addEvent: spanAddEvent,
      end: spanEnd,
      setStatus: spanSetStatus,
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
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
          correlation_id: 'aaaaaaaa111122223333bbbbbbbbbbbb',
          request_id: '00000000-1234-4321-abcd-123456789abc',
        }),
      }),
    )
    expect(logEmit).toHaveBeenCalledWith(
      expect.objectContaining({
        attributes: expect.objectContaining({
          correlation_id: 'aaaaaaaa111122223333bbbbbbbbbbbb',
          request_id: '00000000-1234-4321-abcd-123456789abc',
        }),
        body: 'capacity.operation.completed',
      }),
    )
  })
})
