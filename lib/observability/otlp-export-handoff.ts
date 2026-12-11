import { type ExportResult, ExportResultCode } from '@opentelemetry/core'
import {
  getOpenTelemetryEnvironment,
  getOpenTelemetryServiceName,
} from './otel-config'
import type { OtlpRoute, OtlpSignal } from './telemetry-delivery-contract'

type ExportCallback = (result: ExportResult) => void
type Exporter<Batch> = { export: (items: Batch, done: ExportCallback) => void }

const probeIntervalMs = 60_000
const outageReminderMs = 300_000

export function observeOtlpExporter<Batch>(
  exporter: Exporter<Batch>,
  signal: OtlpSignal,
  emptyBatch: Batch,
  route: OtlpRoute = 'shared',
): () => void {
  const prefix =
    route === 'private' ? 'OTEL_GOVERNANCE_OTLP' : 'OTEL_EXPORTER_OTLP'
  const configuredReceiver =
    process.env[`${prefix}_${signal.toUpperCase()}_RECEIVER`]?.trim()
  const service = getOpenTelemetryServiceName()
  const identity = {
    environment: getOpenTelemetryEnvironment(),
    event: 'otlp.export.completed',
    receiver:
      configuredReceiver && /^[a-zA-Z0-9_-]{1,40}$/.test(configuredReceiver)
        ? configuredReceiver
        : route === 'private'
          ? 'private-otlp-collector'
          : 'otlp-collector',
    route,
    service: /^[a-zA-Z0-9_.-]{1,80}$/.test(service) ? service : 'kravhantering',
    signal,
  }
  const send = exporter.export.bind(exporter)
  let lastOutageNotice: number | undefined
  let probing = false

  function handoff(
    items: Batch,
    kind: 'probe' | 'batch',
    done: ExportCallback,
  ) {
    const started = performance.now()
    const restricted = route === 'private' && kind === 'batch'
    let finished = false

    const complete: ExportCallback = ({ code, error }) => {
      if (finished) return
      finished = true

      const acknowledged = code === ExportResultCode.SUCCESS
      const now = Date.now()
      let notice: 'first_failure' | 'outage_reminder' | 'recovered' | undefined
      if (!restricted) {
        if (acknowledged) {
          if (lastOutageNotice !== undefined) notice = 'recovered'
          lastOutageNotice = undefined
        } else if (lastOutageNotice === undefined) {
          notice = 'first_failure'
          lastOutageNotice = now
        } else if (now - lastOutageNotice >= outageReminderMs) {
          notice = 'outage_reminder'
          lastOutageNotice = now
        }
      }

      const warn = notice === 'first_failure' || notice === 'outage_reminder'
      const responseCode = error && 'code' in error ? error.code : undefined
      const receiverRejected =
        typeof responseCode === 'number' &&
        responseCode >= 300 &&
        responseCode <= 599
      const entry = JSON.stringify({
        ...identity,
        channel: restricted ? 'restricted-otlp-export' : 'otlp-export',
        duration_ms: Math.round(performance.now() - started),
        kind,
        level: warn ? 'warn' : 'info',
        notice,
        outcome: acknowledged ? 'acknowledged' : 'failed',
        reason: acknowledged
          ? 'receiver_acknowledged'
          : receiverRejected
            ? 'receiver_rejected'
            : 'export_failed',
        ts: new Date(now).toISOString(),
      })
      try {
        if (warn) console.warn(entry)
        else console.info(entry)
      } catch {
        // The local journal and exporter run independently.
      }
      // Transport diagnostic details may contain receiver URLs or response bodies.
      done({ code })
    }

    try {
      send(items, complete)
    } catch {
      complete({ code: ExportResultCode.FAILED })
    }
  }

  exporter.export = (items, done) => handoff(items, 'batch', done)

  return () => {
    if (probing) return
    probing = true
    // OTLP supports empty requests. A probe checks the handoff without
    // inserting observations into the receiver's metrics, logs or traces.
    handoff(emptyBatch, 'probe', () => {
      probing = false
    })
  }
}

export function startOtlpExportProbes(
  probes: readonly (() => void)[],
): NodeJS.Timeout | undefined {
  if (!probes.length) return
  const probe = () => {
    for (const run of probes) run()
  }
  probe()
  return setInterval(probe, probeIntervalMs).unref()
}
