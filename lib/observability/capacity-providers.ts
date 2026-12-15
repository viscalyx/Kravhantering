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
import { getApplicationSettings } from '@/lib/dal/application-settings'
import { getSqlServerDataSource } from '@/lib/db'
import { setGeneratedOutputTracer } from '@/lib/generated-output/observation-context'
import { setAccessOtelRecorder } from './access-observation'
import { createAccessOtelRecorder } from './access-signals'
import { setAiControlRecorder } from './ai-control-observation'
import { createAiControlRecorder } from './ai-control-signals'
import { createAiRunOtelRecorder } from './ai-run-signals'
import { setAiRunOtelRecorder } from './ai-runs'
import {
  hasCapacityOtelRecorder,
  setCapacityOtelRecorder,
} from './capacity-otel'
import { createCapacityOtelRecorder } from './capacity-signals'
import {
  createCspCollectorRecorder,
  setCspCollectorRecorder,
  startCspConfigurationWatch,
} from './csp-collector'
import { setHsaVerificationRecorder } from './hsa-verification'
import { createHsaVerificationRecorder } from './hsa-verification-signals'
import { setLoginRecorder } from './interactive-login'
import { createInteractiveLoginSignals } from './interactive-login-signals'
import { startLoginObservationSweep } from './interactive-login-store'
import { setLibraryRecorder } from './library-observation'
import { createLibraryOtelRecorder } from './library-signals'
import { setMcpToolRecorder } from './mcp-tool-observation'
import { createMcpToolRecorder } from './mcp-tool-signals'
import { getOpenTelemetryServiceName } from './otel-config'
import {
  observeOtlpExporter,
  startOtlpExportProbes,
} from './otlp-export-handoff'
import { startSecurityDeliveryWatch } from './telemetry-delivery'
import {
  createDeliverySignals,
  setTelemetryDeliverySignals,
} from './telemetry-delivery-signals'
import { setWriteOtelRecorder } from './write-attempt'
import { createWriteOtelRecorder } from './write-signals'

// Match the recorder's process-wide lifetime across Next.js module graphs.
const runtime = globalThis as typeof globalThis & {
  kravCapacityProviders?: {
    traces: BasicTracerProvider
    meters: MeterProvider
    logs: LoggerProvider
    cspConfigurationTimer?: NodeJS.Timeout
    loginObservationTimer?: NodeJS.Timeout
    probeTimer?: NodeJS.Timeout
    securityProbeTimer?: NodeJS.Timeout
    shutdown?: Promise<void>
  }
}

export function shutdownCapacityProviders(): Promise<void> {
  const providers = runtime.kravCapacityProviders
  if (!providers) return Promise.resolve()
  if (providers.shutdown) return providers.shutdown

  clearInterval(providers.loginObservationTimer)
  clearInterval(providers.cspConfigurationTimer)
  clearInterval(providers.probeTimer)
  clearInterval(providers.securityProbeTimer)
  setTelemetryDeliverySignals(undefined)
  setCapacityOtelRecorder(undefined)
  setCspCollectorRecorder(undefined)
  setGeneratedOutputTracer(undefined)
  setWriteOtelRecorder(undefined)
  setLibraryRecorder(undefined)
  setAccessOtelRecorder(undefined)
  setAiControlRecorder(undefined)
  setAiRunOtelRecorder(undefined)
  setHsaVerificationRecorder(undefined)
  setLoginRecorder(undefined)
  setMcpToolRecorder(undefined)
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
  const instance = randomUUID()
  const resource = resourceFromAttributes({
    'service.name': getOpenTelemetryServiceName(),
    'service.instance.id': instance,
  })
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim()
  const traceExporter =
    endpoint || process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT?.trim()
      ? new OTLPTraceExporter()
      : undefined
  const metricExporter =
    endpoint || process.env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT?.trim()
      ? new OTLPMetricExporter()
      : undefined
  const logExporter =
    endpoint || process.env.OTEL_EXPORTER_OTLP_LOGS_ENDPOINT?.trim()
      ? new OTLPLogExporter()
      : undefined
  const probes: (() => void)[] = []
  if (traceExporter) {
    probes.push(observeOtlpExporter(traceExporter, 'traces', []))
  }
  if (metricExporter) {
    probes.push(
      observeOtlpExporter(metricExporter, 'metrics', {
        resource,
        scopeMetrics: [],
      }),
    )
  }
  if (logExporter) {
    probes.push(observeOtlpExporter(logExporter, 'logs', []))
  }

  const traces = new BasicTracerProvider({
    resource,
    spanProcessors: traceExporter
      ? [new BatchSpanProcessor(traceExporter)]
      : [],
  })
  const meters = new MeterProvider({
    resource,
    readers: metricExporter
      ? [new PeriodicExportingMetricReader({ exporter: metricExporter })]
      : [],
  })
  const logs = new LoggerProvider({
    resource,
    processors: logExporter
      ? [new BatchLogRecordProcessor({ exporter: logExporter })]
      : [],
  })
  setGeneratedOutputTracer(traces.getTracer('kravhantering.generated-output'))
  const scope = 'kravhantering.capacity'
  setCapacityOtelRecorder(
    createCapacityOtelRecorder(
      traces.getTracer(scope),
      meters.getMeter(scope),
      logs.getLogger(scope),
    ),
  )
  const accessScope = 'kravhantering.access'
  setAccessOtelRecorder(
    createAccessOtelRecorder(
      traces.getTracer(accessScope),
      meters.getMeter(accessScope),
      logs.getLogger(accessScope),
    ),
  )
  const writeScope = 'kravhantering.write'
  const aiRunScope = 'kravhantering.ai.run'
  setAiRunOtelRecorder(
    createAiRunOtelRecorder(
      traces.getTracer(aiRunScope),
      meters.getMeter(aiRunScope),
      logs.getLogger(aiRunScope),
    ),
  )
  setWriteOtelRecorder(
    createWriteOtelRecorder(
      traces.getTracer(writeScope),
      meters.getMeter(writeScope),
      logs.getLogger(writeScope),
    ),
  )
  const aiControl = 'kravhantering.ai_control'
  setAiControlRecorder(
    createAiControlRecorder(
      meters.getMeter(aiControl),
      logs.getLogger(aiControl),
    ),
  )
  const hsaScope = 'kravhantering.hsa'
  setHsaVerificationRecorder(
    createHsaVerificationRecorder(
      traces.getTracer(hsaScope),
      meters.getMeter(hsaScope),
      logs.getLogger(hsaScope),
    ),
  )
  const libraryScope = 'kravhantering.library'
  setLibraryRecorder(
    createLibraryOtelRecorder(
      traces.getTracer(libraryScope),
      meters.getMeter(libraryScope),
      logs.getLogger(libraryScope),
    ),
  )
  setCspCollectorRecorder(
    createCspCollectorRecorder(meters.getMeter('kravhantering.csp')),
  )
  const loginScope = 'kravhantering.login'
  const login = createInteractiveLoginSignals(
    traces.getTracer(loginScope),
    meters.getMeter(loginScope),
    logs.getLogger(loginScope),
  )
  setLoginRecorder(login.record)
  const mcpToolScope = 'kravhantering.mcp_tool'
  setMcpToolRecorder(
    createMcpToolRecorder(
      traces.getTracer(mcpToolScope),
      meters.getMeter(mcpToolScope),
      logs.getLogger(mcpToolScope),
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
    ),
  )
  runtime.kravCapacityProviders = {
    traces,
    meters,
    logs,
    loginObservationTimer: startLoginObservationSweep(login.markSweep),
    cspConfigurationTimer: metricExporter
      ? startCspConfigurationWatch(async () => {
          const db = await getSqlServerDataSource()
          return (await getApplicationSettings(db)).cspViolationLoggingEnabled
        })
      : undefined,
    probeTimer: startOtlpExportProbes(probes),
    securityProbeTimer: startSecurityDeliveryWatch(),
  }
}
