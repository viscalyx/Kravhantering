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
import {
  cleanupTargets,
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
const timestampInSeconds = timestamp => (timestamp ?? 0) / 1000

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
  const labels = {
    environment: config.environment,
    cleanup_host: config.host,
    operation: 'transient_state_cleanup',
  }
  function gauge(name, value) {
    meter
      .createObservableGauge(`kravhantering_cleanup_${name}`)
      .addCallback(result => {
        const sample = latest()
        if (sample === null) return
        result.observe(value(sample), labels)
      })
  }
  gauge('observed_at_seconds', sample => timestampInSeconds(sample.checkedAt))
  gauge('expected_start_seconds', sample =>
    timestampInSeconds(sample.expectedAt),
  )
  gauge('actual_start_seconds', sample =>
    timestampInSeconds(sample.actualStartAt),
  )
  gauge('last_trigger_seconds', sample =>
    timestampInSeconds(sample.lastTriggerAt),
  )
  gauge('next_trigger_seconds', sample =>
    timestampInSeconds(sample.nextTriggerAt),
  )
  gauge('completed_at_seconds', sample =>
    timestampInSeconds(sample.completedAt),
  )
  gauge('exit_status', sample => sample.exitStatus ?? -1)
  gauge(
    'schedule_state',
    sample => ({ unknown: -1, missed: 0, observed: 1 })[sample.schedule],
  )
  gauge('timer_active', sample =>
    sample.timerActive === null ? -1 : Number(sample.timerActive),
  )
  gauge(
    'result',
    sample => ({ unknown: -1, failure: 0, success: 1 })[sample.outcome],
  )
  gauge('window_seconds', () => config.windowSeconds)
  gauge('completed_count', sample => sample.completedCount)
  gauge('failed_count', sample => sample.failedCount)

  for (const [name, value] of [
    ['remaining_expired_count', target => target?.count ?? -1],
    [
      'remaining_oldest_age_seconds',
      target => {
        if (target?.count === 0) return 0
        return target?.oldestAgeMs == null ? -1 : target.oldestAgeMs / 1000
      },
    ],
  ]) {
    meter
      .createObservableGauge(`kravhantering_cleanup_${name}`)
      .addCallback(result => {
        const sample = latest()
        if (sample === null) return
        const targets = new Map(
          sample.backlog.map(target => [target.kind, target]),
        )
        for (const cleanupTarget of cleanupTargets) {
          result.observe(value(targets.get(cleanupTarget)), {
            ...labels,
            cleanup_target: cleanupTarget,
          })
        }
      })
  }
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
