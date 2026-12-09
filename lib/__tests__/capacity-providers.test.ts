import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { register } from '@/instrumentation'
import { hasCapacityOtelRecorder } from '@/lib/observability/capacity-otel'

const exporters = vi.hoisted(() => ({
  logs: vi.fn(class {}),
  metrics: vi.fn(class {}),
  traces: vi.fn(class {}),
}))
vi.mock('@opentelemetry/exporter-logs-otlp-proto', () => ({
  OTLPLogExporter: exporters.logs,
}))
vi.mock('@opentelemetry/exporter-metrics-otlp-proto', () => ({
  OTLPMetricExporter: exporters.metrics,
}))
vi.mock('@opentelemetry/exporter-trace-otlp-proto', () => ({
  OTLPTraceExporter: exporters.traces,
}))

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('recordKravCapacityOtel', undefined)
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('OTEL_SDK_ENABLED', 'true')
  for (const suffix of ['', '_LOGS', '_METRICS', '_TRACES']) {
    vi.stubEnv(`OTEL_EXPORTER_OTLP${suffix}_ENDPOINT`, '')
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('leaves telemetry disabled without an endpoint or outside the Node runtime', async () => {
  await register()
  expect(hasCapacityOtelRecorder()).toBe(false)
  vi.stubEnv('NEXT_RUNTIME', 'edge')
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
  await register()
  expect(hasCapacityOtelRecorder()).toBe(false)
})

it.each(['logs', 'metrics', 'traces'] as const)(
  'registers only the configured %s exporter',
  async signal => {
    vi.stubEnv(
      `OTEL_EXPORTER_OTLP_${signal.toUpperCase()}_ENDPOINT`,
      'http://localhost:4318',
    )
    await register()
    expect(hasCapacityOtelRecorder()).toBe(true)
    for (const [name, exporter] of Object.entries(exporters)) {
      expect(exporter).toHaveBeenCalledTimes(name === signal ? 1 : 0)
    }
  },
)

it('registers all signals once across repeated startup hooks', async () => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
  await register()
  await register()
  for (const exporter of Object.values(exporters))
    expect(exporter).toHaveBeenCalledOnce()
})
