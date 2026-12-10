import { sendBrowserObservation } from './send-browser-observation'
import type {
  BulkDeviationReport,
  BulkRefreshOutcome,
  DeviationBatchObservation,
} from './specification-bulk-contract'

export function beginDeviationBatchObservation():
  | DeviationBatchObservation
  | undefined {
  if (typeof window === 'undefined') return
  const started = performance.now()
  if (typeof crypto?.randomUUID !== 'function') return
  const traceId = crypto.randomUUID().replaceAll('-', '')
  const parentId = crypto.randomUUID().replaceAll('-', '').slice(0, 16)
  const traceParent = `00-${traceId}-${parentId}-01`
  const counts = { sent: 0, confirmed: 0, rejected: 0, uncertain: 0 }
  let finished = false

  const interrupted = () => finish('unknown')
  const finish = (refresh: BulkRefreshOutcome) => {
    if (finished) return
    finished = true
    window.removeEventListener('pagehide', interrupted)
    const report: BulkDeviationReport = {
      ...counts,
      uncertain: counts.sent - counts.confirmed - counts.rejected,
      coverage: refresh === 'unknown' ? 'incomplete' : 'complete',
      refresh,
      durationMs: Math.min(600_000, Math.round(performance.now() - started)),
    }
    sendBrowserObservation('/api/telemetry/specification-deviations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        traceparent: traceParent,
      },
      body: JSON.stringify(report),
    })
  }
  window.addEventListener('pagehide', interrupted)
  return {
    traceParent,
    sent: () => {
      counts.sent += 1
    },
    settle: outcome => {
      counts[outcome] += 1
    },
    finish,
  }
}
