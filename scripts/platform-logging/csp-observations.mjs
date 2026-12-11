import {
  cspCategory,
  cspDirectives,
  cspEnvironments,
  cspResourceTypes,
  cspSurfaces,
  cspViolationEvent,
} from '../../lib/security/csp-report-categories.ts'

export const cspWindowMs = 15 * 60_000
const maxWindowRecords = 50_000
const serverVersion = /^\d{1,5}\.\d{1,5}\.\d{1,5}(?:[-+][\dA-Za-z.-]{1,40})?$/u

export function cspReportDetail(detail) {
  return {
    directive: cspCategory(detail?.directive, cspDirectives),
    blockedResource: cspCategory(detail?.blockedResource, cspResourceTypes),
    surface: cspCategory(detail?.surface, cspSurfaces),
    environment: cspCategory(detail?.environment, cspEnvironments),
    version:
      typeof detail?.version === 'string' && serverVersion.test(detail.version)
        ? detail.version
        : 'unknown',
  }
}

export function cspEdgeOutcome(record) {
  if (
    typeof record.status !== 'string' ||
    !/^[1-5]\d\d$/u.test(record.status) ||
    typeof record.forwarded !== 'boolean'
  )
    return 'unknown'
  const status = Number(record.status)
  if (status === 499) return 'cancelled'
  if (status >= 500) return 'technical_error'
  if (status >= 400)
    return record.forwarded ? 'upstream_rejected' : 'edge_rejected'
  return status === 204 && record.forwarded ? 'no_content' : 'other'
}

const edgeOutcomes = new Set([
  'cancelled',
  'technical_error',
  'upstream_rejected',
  'edge_rejected',
  'no_content',
  'other',
  'unknown',
])

function observationLabels(kind, row, environment) {
  if (kind === 'edge') {
    return edgeOutcomes.has(row.payload?.outcome)
      ? { environment, outcome: row.payload.outcome }
      : undefined
  }
  if (row.payload?.event !== cspViolationEvent) return
  const {
    directive,
    blockedResource,
    surface,
    environment: recordedEnvironment,
    version,
  } = cspReportDetail(row.payload.detail)
  return {
    environment: recordedEnvironment,
    event: cspViolationEvent,
    directive,
    blocked_resource: blockedResource,
    surface,
    version,
  }
}

export async function cspMetrics(kind, rows, configuredEnvironment) {
  const environment = cspCategory(configuredEnvironment, cspEnvironments)
  const seen = new Set()
  const counts = new Map()
  let latest = 0
  for await (const row of rows) {
    const labels = observationLabels(kind, row, environment)
    if (!labels || seen.has(row.id)) continue
    seen.add(row.id)
    if (seen.size > maxWindowRecords) return ''
    latest = Math.max(latest, Date.parse(row.time) / 1000)
    const key = Object.entries(labels)
      .map(([name, value]) => `${name}="${value}"`)
      .join(',')
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  if (!counts.size) return ''
  const metric =
    kind === 'edge' ? 'csp_edge_requests_15m' : 'csp_security_reports_15m'
  return [
    `# TYPE kravhantering_${metric} gauge`,
    ...Array.from(
      counts,
      ([labels, count]) => `kravhantering_${metric}{${labels}} ${count}`,
    ),
    `kravhantering_${metric}_last_observation_timestamp{environment="${environment}"} ${latest}`,
    '',
  ].join('\n')
}
