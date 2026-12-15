import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-proto'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'
import {
  BatchLogRecordProcessor,
  LoggerProvider,
} from '@opentelemetry/sdk-logs'
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'

import { observeReadiness, parseMonitorConfig } from './readiness-probe.mjs'
import {
  createReadinessAttemptRecorder,
  registerReadinessMetrics,
} from './readiness-signals.mjs'

const PROBE_INTERVAL_MS = 15_000

function createSignals(config, snapshot) {
  const resource = resourceFromAttributes({
    'service.name': 'kravhantering-readiness-monitor',
    'service.instance.id': `${config.environment}.${config.pool}`,
  })
  const metrics = new MeterProvider({
    resource,
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: PROBE_INTERVAL_MS,
      }),
    ],
  })
  const logs = new LoggerProvider({
    resource,
    processors: [
      new BatchLogRecordProcessor({ exporter: new OTLPLogExporter() }),
    ],
  })
  const meter = metrics.getMeter('kravhantering.readiness')
  const logger = logs.getLogger('kravhantering.readiness')
  registerReadinessMetrics(meter, config, snapshot)
  return {
    onAttempt: createReadinessAttemptRecorder(logger, config),
    shutdown() {
      return Promise.all([metrics.shutdown(), logs.shutdown()])
    },
  }
}

async function run(config, signal) {
  const snapshot = new Map()
  const signals = createSignals(config, snapshot)
  try {
    while (!signal.aborted) {
      await Promise.all(
        config.targets.map(async target => {
          const result = await observeReadiness(target, signals)
          snapshot.set(target, { ...result, checkedAt: Date.now() })
        }),
      )
      await delay(PROBE_INTERVAL_MS, undefined, { signal }).catch(error => {
        if (!signal.aborted) throw error
      })
    }
  } finally {
    await signals.shutdown()
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    if (process.argv.length !== 3 || !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
      throw new Error(
        'Set OTEL_EXPORTER_OTLP_ENDPOINT and pass one readiness monitor configuration file',
      )
    }
    const config = parseMonitorConfig(
      JSON.parse(await readFile(process.argv[2], 'utf8')),
    )
    const controller = new AbortController()
    process.once('SIGINT', () => controller.abort())
    process.once('SIGTERM', () => controller.abort())
    await run(config, controller.signal)
  } catch {
    console.error(
      'Readiness monitor failed. Check the configuration and OTLP exporter.',
    )
    process.exitCode = 1
  }
}
