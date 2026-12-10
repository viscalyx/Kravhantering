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
} from '@opentelemetry/sdk-trace-base'
import {
  hasCapacityOtelRecorder,
  setCapacityOtelRecorder,
} from './capacity-otel'
import { createCapacityOtelRecorder } from './capacity-signals'
import { getOpenTelemetryServiceName } from './otel-config'
import { setWriteOtelRecorder } from './write-attempt'
import { createWriteOtelRecorder } from './write-signals'

// Match the recorder's process-wide lifetime across Next.js module graphs.
const runtime = globalThis as typeof globalThis & {
  kravCapacityProviders?: {
    traces: BasicTracerProvider
    meters: MeterProvider
    logs: LoggerProvider
    shutdown?: Promise<void>
  }
}

export function shutdownCapacityProviders(): Promise<void> {
  const providers = runtime.kravCapacityProviders
  if (!providers) return Promise.resolve()
  if (providers.shutdown) return providers.shutdown

  setCapacityOtelRecorder(undefined)
  setWriteOtelRecorder(undefined)
  const handles = [providers.traces, providers.meters, providers.logs]
  providers.shutdown = Promise.allSettled(
    handles.map(async provider => provider.shutdown()),
  ).then(results => {
    delete runtime.kravCapacityProviders
    const failures = results.filter(result => result.status === 'rejected')
    if (failures.length) {
      throw new AggregateError(
        failures.map(result => result.reason),
        'Capacity provider shutdown failed',
      )
    }
  })
  return providers.shutdown
}

export function registerCapacityProviders(): void {
  if (runtime.kravCapacityProviders || hasCapacityOtelRecorder()) return

  // Private providers export only approved application events. Framework
  // spans can include request URLs, query parameters or other user input.
  const resource = resourceFromAttributes({
    'service.name': getOpenTelemetryServiceName(),
    'service.instance.id': randomUUID(),
  })
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()
  const traces = new BasicTracerProvider({
    resource,
    spanProcessors:
      endpoint || process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim()
        ? [new BatchSpanProcessor(new OTLPTraceExporter())]
        : [],
  })
  const meters = new MeterProvider({
    resource,
    readers:
      endpoint || process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT?.trim()
        ? [
            new PeriodicExportingMetricReader({
              exporter: new OTLPMetricExporter(),
            }),
          ]
        : [],
  })
  const logs = new LoggerProvider({
    resource,
    processors:
      endpoint || process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?.trim()
        ? [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() })]
        : [],
  })
  const scope = 'kravhantering.capacity'
  setCapacityOtelRecorder(
    createCapacityOtelRecorder(
      traces.getTracer(scope),
      meters.getMeter(scope),
      logs.getLogger(scope),
    ),
  )
  const writeScope = 'kravhantering.write'
  setWriteOtelRecorder(
    createWriteOtelRecorder(
      traces.getTracer(writeScope),
      meters.getMeter(writeScope),
      logs.getLogger(writeScope),
    ),
  )
  runtime.kravCapacityProviders = { traces, meters, logs }
}
