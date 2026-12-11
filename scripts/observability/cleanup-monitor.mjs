import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { promisify } from 'node:util'
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-proto'
import { resourceFromAttributes } from '@opentelemetry/resources'
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from '@opentelemetry/sdk-metrics'
import { registerCleanupMetrics } from './cleanup-metrics.mjs'
import {
  parseMonitorConfig,
  readCleanupObservation,
} from './cleanup-observation.mjs'

const intervalMs = 10_000
const exec = promisify(execFile)
const sourceOptions = {
  timeout: 4_000,
  maxBuffer: 8 * 1024 * 1024,
  env: { ...process.env, LC_ALL: 'C', SYSTEMD_COLORS: '0', TZ: 'UTC' },
}
const journalFields = [
  'MESSAGE',
  'MESSAGE_ID',
  'USER_UNIT',
  'USER_INVOCATION_ID',
  '_COMM',
  '_TRANSPORT',
  '_SYSTEMD_USER_UNIT',
  '_SYSTEMD_INVOCATION_ID',
  'JOB_TYPE',
  'JOB_RESULT',
  'EXIT_CODE',
  'EXIT_STATUS',
]

async function observe(config) {
  const now = Date.now()
  const since =
    Math.floor(now / 1000) - config.windowSeconds - config.intervalSeconds
  const [timer, journal] = await Promise.all([
    exec(
      'systemctl',
      [
        '--user',
        '--timestamp=unix',
        'show',
        config.timer,
        '--property=LoadState,ActiveState,Unit,LastTriggerUSec,NextElapseUSecRealtime',
      ],
      sourceOptions,
    ),
    exec(
      'journalctl',
      [
        '--user',
        '--no-pager',
        '--output=json',
        `--since=@${since}`,
        `--output-fields=${journalFields.join(',')}`,
        '--unit',
        config.service,
      ],
      sourceOptions,
    ),
  ])
  if (journal.stderr.trim()) {
    throw new Error('Cleanup journal read was incomplete')
  }
  return readCleanupObservation(
    config,
    timer.stdout,
    journal.stdout,
    Date.now(),
  )
}

function startExport(config, latest) {
  const provider = new MeterProvider({
    resource: resourceFromAttributes({
      'service.name': 'kravhantering-cleanup-monitor',
      'service.instance.id': `${config.environment}.${config.host}`,
    }),
    readers: [
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter(),
        exportIntervalMillis: intervalMs,
      }),
    ],
  })
  const meter = provider.getMeter('kravhantering.cleanup')
  registerCleanupMetrics(meter, config, latest)
  return provider
}

async function run(config, signal) {
  let latest = null
  let sourceFailed = false
  const provider = startExport(config, () => latest)
  try {
    while (!signal.aborted) {
      try {
        latest = { ...(await observe(config)), checkedAt: Date.now() }
        if (sourceFailed) console.info('Cleanup monitor source recovered')
        sourceFailed = false
      } catch {
        latest = null
        if (!sourceFailed)
          console.warn('Cleanup monitor cannot read the timer or journal')
        sourceFailed = true
      }
      await delay(intervalMs, undefined, { signal }).catch(error => {
        if (!signal.aborted) throw error
      })
    }
  } finally {
    await provider.shutdown()
  }
}

try {
  if (process.argv.length !== 3 || !process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    throw new Error(
      'Set OTEL_EXPORTER_OTLP_ENDPOINT and pass the configuration file',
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
    'Cleanup monitor failed. Check configuration and OTLP exporter.',
  )
  process.exitCode = 1
}
