import { randomUUID } from 'node:crypto'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'
import {
  BatchLogRecordProcessor,
  LoggerProvider,
} from '@opentelemetry/sdk-logs'
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import {
  BasicTracerProvider,
  BatchSpanProcessor,
  ParentBasedSampler,
  TraceIdRatioBasedSampler,
} from '@opentelemetry/sdk-trace-base'
import { setPrivateGeneratedOutputTracer } from '@/lib/generated-output/observation-context'
import { setPrivateCapacityOtelRecorder } from './capacity-otel'
import { createCapacityOtelRecorder } from './capacity-signals'
import { getOpenTelemetryServiceName } from './otel-config'
import {
  observeOtlpExporter,
  startOtlpExportProbes,
} from './otlp-export-handoff'
import {
  createDeliverySignals,
  setTelemetryDeliverySignals,
} from './telemetry-delivery-signals'
import { setGovernanceWriteRecorder } from './write-attempt'
import { createWriteOtelRecorder } from './write-signals'

const runtime = globalThis as typeof globalThis & {
  kravGovernanceProviders?: readonly [
    BasicTracerProvider,
    MeterProvider,
    LoggerProvider,
  ]
}

const signals = ['logs', 'metrics', 'traces'] as const

export function governanceCollector(env = process.env): URL | undefined {
  if (env.OTEL_SDK_ENABLED !== 'true') return
  const configured = env.OTEL_GOVERNANCE_OTLP_ENDPOINT?.trim()
  if (!configured) return
  const endpoint = URL.parse(configured)
  if (
    !endpoint ||
    !['http:', 'https:'].includes(endpoint.protocol) ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash ||
    (endpoint.protocol !== 'https:' &&
      !['127.0.0.1', '[::1]', 'localhost'].includes(endpoint.hostname))
  ) {
    throw new Error(
      'Governance OTLP requires HTTPS or an HTTP loopback endpoint',
    )
  }
  const exporterEnv = [
    'OTEL_EXPORTER_OTLP',
    ...signals.map(signal => `OTEL_EXPORTER_OTLP_${signal.toUpperCase()}`),
  ]
  for (const key of exporterEnv) {
    const common = URL.parse(env[`${key}_ENDPOINT`]?.trim() ?? '')
    if (common?.origin === endpoint.origin) {
      throw new Error('Governance OTLP requires a dedicated collector origin')
    }
    // The SDK copies ambient OTLP headers to explicit exporter URLs.
    if (env[`${key}_HEADERS`]?.trim()) {
      throw new Error(
        'Route authenticated OTLP exports through separate collectors',
      )
    }
  }
  return endpoint
}

export function registerGovernanceProviders(): void {
  if (runtime.kravGovernanceProviders) return
  const endpoint = governanceCollector()
  if (!endpoint) return
  const signal = (name: (typeof signals)[number]) => ({
    url: `${endpoint.href.replace(/\/$/u, '')}/v1/${name}`,
  })
  const instance = randomUUID()
  const resource = resourceFromAttributes({
    'service.name': getOpenTelemetryServiceName(),
    'service.instance.id': instance,
  })
  const traceExporter = new OTLPTraceExporter(signal('traces'))
  const metricExporter = new OTLPMetricExporter(signal('metrics'))
  const logExporter = new OTLPLogExporter(signal('logs'))
  const reportTraceExporter = new OTLPTraceExporter(signal('traces'))
  observeOtlpExporter(reportTraceExporter, 'traces', [], 'private')
  const probes = [
    observeOtlpExporter(traceExporter, 'traces', [], 'private'),
    observeOtlpExporter(
      metricExporter,
      'metrics',
      { resource, scopeMetrics: [] },
      'private',
    ),
    observeOtlpExporter(logExporter, 'logs', [], 'private'),
  ]
  const traces = new BasicTracerProvider({
    resource,
    spanProcessors: [new BatchSpanProcessor(traceExporter)],
  })
  const reportTraces = new BasicTracerProvider({
    resource,
    sampler: new ParentBasedSampler({
      root: new TraceIdRatioBasedSampler(0.1),
    }),
    spanProcessors: [new BatchSpanProcessor(reportTraceExporter)],
  })
  const meters = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: metricExporter,
      }),
    ],
  })
  const logs = new LoggerProvider({
    resource,
    processors: [
      new BatchLogRecordProcessor({
        exporter: logExporter,
      }),
    ],
  })
  const scope = 'kravhantering.governance'
  setGovernanceWriteRecorder(
    createWriteOtelRecorder(
      traces.getTracer(scope),
      meters.getMeter(scope),
      logs.getLogger(scope),
      true,
    ),
  )
  const reports = 'kravhantering.governance.export'
  setPrivateGeneratedOutputTracer(reportTraces.getTracer(reports))
  setPrivateCapacityOtelRecorder(
    createCapacityOtelRecorder(
      reportTraces.getTracer(reports),
      meters.getMeter(reports),
      logs.getLogger(reports),
      { restrictedReports: true },
    ),
  )
  const delivery = 'kravhantering.delivery'
  setTelemetryDeliverySignals(
    createDeliverySignals(
      meters.getMeter(delivery),
      traces.getTracer(delivery),
      logs.getLogger(delivery),
      instance,
      () =>
        Promise.allSettled([
          meters.forceFlush(),
          traces.forceFlush(),
          logs.forceFlush(),
        ]),
      'private',
    ),
    'private',
  )
  runtime.kravGovernanceProviders = [traces, meters, logs]
  startOtlpExportProbes(probes)
}
