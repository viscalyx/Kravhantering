import { LoggerProvider } from '@opentelemetry/sdk-logs'
import { MeterProvider } from '@opentelemetry/sdk-metrics'
import { BasicTracerProvider } from '@opentelemetry/sdk-trace-base'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { register } from '@/instrumentation'
import { hasCapacityOtelRecorder } from '@/lib/observability/capacity-otel'
import { shutdownCapacityProviders } from '@/lib/observability/capacity-providers'

const exporters = vi.hoisted(() => ({
  logs: vi.fn(
    class {
      export = vi.fn()
    },
  ),
  metrics: vi.fn(
    class {
      export = vi.fn()
    },
  ),
  traces: vi.fn(
    class {
      export = vi.fn()
    },
  ),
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
  vi.stubGlobal('kravCapacityProviders', undefined)
  vi.stubEnv('NEXT_RUNTIME', 'nodejs')
  vi.stubEnv('OTEL_SDK_ENABLED', 'true')
  for (const suffix of ['', '_LOGS', '_METRICS', '_TRACES']) {
    vi.stubEnv(`OTEL_EXPORTER_OTLP${suffix}_ENDPOINT`, '')
  }
})
afterEach(async () => {
  vi.spyOn(LoggerProvider.prototype, 'shutdown').mockResolvedValue()
  vi.spyOn(MeterProvider.prototype, 'shutdown').mockResolvedValue()
  vi.spyOn(BasicTracerProvider.prototype, 'shutdown').mockResolvedValue()
  await shutdownCapacityProviders()
  vi.restoreAllMocks()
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

it('continues startup when the provider module cannot load', async () => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://localhost:4318')
  const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.doMock('@/lib/observability/capacity-providers', () => {
    throw new Error('provider module unavailable')
  })
  try {
    await expect(register()).resolves.toBeUndefined()
    expect(diagnostic).toHaveBeenCalledOnce()
    expect(hasCapacityOtelRecorder()).toBe(false)
  } finally {
    vi.doUnmock('@/lib/observability/capacity-providers')
  }
})

it('continues startup and logs a redacted error when exporter setup fails', async () => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_TRACES_ENDPOINT', 'http://localhost:4318')
  const diagnostic = vi.spyOn(console, 'error').mockImplementation(() => {})
  exporters.traces.mockImplementationOnce(
    class {
      export = vi.fn()

      constructor() {
        throw new Error('exporter rejected token=private-value')
      }
    },
  )

  await expect(register()).resolves.toBeUndefined()
  expect(hasCapacityOtelRecorder()).toBe(false)
  expect(diagnostic).toHaveBeenCalledWith(
    expect.stringContaining('OpenTelemetry'),
    expect.objectContaining({ message: 'exporter rejected token=[REDACTED]' }),
  )
})

it('shares one shutdown and drains every provider even when a peer fails', async () => {
  await shutdownCapacityProviders()
  const pendingLog = Promise.withResolvers<void>()
  const logs = vi
    .spyOn(LoggerProvider.prototype, 'shutdown')
    .mockReturnValue(pendingLog.promise)
  const meters = vi
    .spyOn(MeterProvider.prototype, 'shutdown')
    .mockResolvedValue()
  const failure = new Error('trace export failed')
  const traces = vi
    .spyOn(BasicTracerProvider.prototype, 'shutdown')
    .mockRejectedValue(failure)
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318')
  await register()

  const shutdown = shutdownCapacityProviders()
  expect(shutdownCapacityProviders()).toBe(shutdown)
  const settled = vi.fn()
  const observed = shutdown.then(settled, settled)
  await register()
  expect(hasCapacityOtelRecorder()).toBe(false)
  // Give the rejection time to propagate while the log exporter is still draining.
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(settled).not.toHaveBeenCalled()

  pendingLog.resolve()
  await observed
  expect(settled).toHaveBeenCalledWith(
    expect.objectContaining({ errors: [failure] }),
  )
  await shutdownCapacityProviders()
  for (const provider of [logs, meters, traces])
    expect(provider).toHaveBeenCalledOnce()
  await register()
  expect(hasCapacityOtelRecorder()).toBe(true)
})

it('completes shutdown successfully after all registered providers drain', async () => {
  vi.stubEnv('OTEL_EXPORTER_OTLP_ENDPOINT', 'http://127.0.0.1:4318')
  vi.spyOn(LoggerProvider.prototype, 'shutdown').mockResolvedValue()
  vi.spyOn(MeterProvider.prototype, 'shutdown').mockResolvedValue()
  vi.spyOn(BasicTracerProvider.prototype, 'shutdown').mockResolvedValue()
  await register()
  await shutdownCapacityProviders()
  expect(hasCapacityOtelRecorder()).toBe(false)
})
