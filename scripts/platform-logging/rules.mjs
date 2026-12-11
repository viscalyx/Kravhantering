import { cspViolationEvent } from '../../lib/security/csp-report-categories.ts'
import { cspEdgeOutcome, cspReportDetail } from './csp-observations.mjs'

const operationFields = [
  'event',
  'level',
  'operation',
  'outcome',
  'duration_ms',
]
const otlpHandoffFields = [
  ...operationFields,
  'kind',
  'environment',
  'signal',
  'route',
  'receiver',
  'notice',
  'service',
  'reason',
]

const rules = {
  'security-audit': {
    receiver: 'security-log',
    role: 'Security log reader',
    fields: [
      'event',
      'outcome',
      'actor.source',
      'actor.sub',
      'actor.hsaId',
      'actor.clientId',
      'request.method',
      'request.requestId',
      'detail.operation',
      'detail.reason',
      'detail.stage',
      'detail.directive',
      'detail.blockedResource',
      'detail.surface',
      'detail.environment',
      'detail.version',
    ],
  },
  'csp-edge': {
    receiver: 'operations',
    role: 'Operations log reader',
    fields: ['outcome'],
  },
  'capacity-observability': {
    receiver: 'operations',
    role: 'Operations log reader',
    fields: [
      ...operationFields,
      'event_id',
      'source',
      'status_code',
      'capacity_reason',
      'cursor_failure_category',
      'surface',
      'tool_name',
      'retry_after_seconds',
      'active_count',
      'byte_count',
      'byte_limit',
      'concurrency_limit',
      'item_count',
      'item_limit',
      'returned_count',
      'image_bytes',
      'image_count',
      'timeout_ms',
      'token_count',
      'cost',
      'throttled',
    ],
  },
  'restricted-governance-diagnostics': {
    fields: [
      'event',
      'level',
      'operation',
      'stage',
      'code',
      'correlation_id',
      'write_outcome',
      'error.message',
      'error.sql.code',
      'error.sql.number',
    ],
  },
  'restricted-report-observability': {
    fields: [
      ...operationFields,
      'event_id',
      'report_family',
      'output_format',
      'output_stage',
      'output_outcome',
      'output_reason',
      'generated_file',
      'server_transfer',
      'client_receipt',
      'admission_ms',
      'data_ms',
      'generation_ms',
      'pdf_worker_ms',
      'transfer_ms',
      'byte_count',
    ],
  },
  'ai-run-observability': {
    receiver: 'operations',
    role: 'Operations log reader',
    fields: [
      ...operationFields,
      'event_id',
      'trace_id',
      'run_type',
      'adapter_type',
      'adapter_version',
      'failure_category',
      'cancellation_reason',
      'probe_kind',
      'breaker_status',
      'health_status',
      'attempt',
      'retry_count',
      'queue_depth',
      'queue_wait_ms',
      'active_concurrency',
      'input_tokens',
      'output_tokens',
      'analysis_tokens',
      'total_tokens',
      'cost_amount',
      'cost_currency',
      'time_to_first_delta_ms',
      'time_to_first_analysis_delta_ms',
      'time_to_first_output_delta_ms',
    ],
  },
  'transient-cleanup': {
    receiver: 'operations',
    protectedReceiver: 'service-journal',
    protectedReaderRole: 'Service journal reader',
    role: 'Operations log reader',
    fields: [
      ...operationFields,
      'kind',
      'failure_code',
      'deleted_rows',
      'deletion_count_status',
      'expired_row_count',
      'expired_stored_bytes',
      'oldest_expired_age_ms',
      'remaining_expired_row_count',
      'remaining_oldest_expired_age_ms',
      'reporting_outcome',
    ],
  },
  'write-observability': {
    receiver: 'operations',
    role: 'Operations log reader',
    fields: [
      ...operationFields,
      'source',
      'stage',
      'reason',
      'method',
      'response_outcome',
      'write_outcome',
      'status_code',
      'bulk_outcome',
      'refresh_outcome',
      'requests_sent',
      'requests_confirmed',
      'requests_rejected',
      'requests_uncertain',
    ],
  },
  'otlp-export': { fields: otlpHandoffFields },
  'restricted-otlp-export': { fields: otlpHandoffFields },
}

const category = /^[A-Za-z][A-Za-z0-9_.:-]{0,127}$/u
const boundedValue = /^[A-Za-z0-9][A-Za-z0-9_.:@/-]{0,159}$/u
const eventTimestamp =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u

export function timestamp(value) {
  if (typeof value !== 'string' || !eventTimestamp.test(value)) return
  const day = value.slice(0, 10)
  // Check the source calendar day before applying the offset. Date rolls some
  // impossible dates into the next month.
  const calendarDay = new Date(`${day}T00:00:00Z`).toJSON()
  if (calendarDay?.slice(0, day.length) !== day) return
  const normalized = new Date(value).toJSON()
  // Retention and cursors use fixed-width UTC timestamps.
  if (normalized?.length === 24) return normalized
}

export const privateJournal = 'private-journal'

export function isRestrictedChannel(channel) {
  return channel?.toLowerCase().startsWith('restricted-') ?? false
}

export function sourceRules(sources, privateSources = []) {
  if (
    !Array.isArray(privateSources) ||
    privateSources.some(
      source => typeof source !== 'string' || !Object.hasOwn(sources, source),
    )
  ) {
    throw new Error('Invalid private platform log source configuration')
  }
  const restrictedChannels = Object.keys(rules).filter(isRestrictedChannel)
  const result = []
  for (const [source, channels] of Object.entries(sources)) {
    if (!category.test(source) || !Array.isArray(channels)) {
      throw new Error('Invalid platform log source configuration')
    }
    const privateSource = privateSources.includes(source)
    for (const channel of new Set([...channels, ...restrictedChannels])) {
      if (!Object.hasOwn(rules, channel))
        throw new Error('Invalid platform log channel')
      const rule = rules[channel]
      const restricted = privateSource || isRestrictedChannel(channel)
      result.push({
        id: `${source}~${channel}`,
        source,
        channel,
        destinations: restricted
          ? [privateJournal]
          : ['protected-journal', rule.protectedReceiver, rule.receiver].filter(
              Boolean,
            ),
        allowedFields: ['time', ...rule.fields],
        readerRoles: restricted
          ? ['Private journal operator']
          : [
              'Platform log operator',
              rule.protectedReaderRole,
              rule.role,
            ].filter(Boolean),
      })
    }
    result.push({
      id: `${source}~unclassified`,
      source,
      channel: null,
      destinations: [privateSource ? privateJournal : 'protected-journal'],
      allowedFields: ['time', 'protected source record'],
      readerRoles: [
        privateSource ? 'Private journal operator' : 'Platform log operator',
      ],
    })
    result.push({
      id: `${source}~private-unclassified`,
      source,
      channel: null,
      destinations: [privateJournal],
      allowedFields: ['time', 'protected source record'],
      readerRoles: ['Private journal operator'],
    })
  }
  return result
}

export function parseSourceRecord(message) {
  try {
    const value = JSON.parse(message)
    if (value !== null && typeof value === 'object' && !Array.isArray(value))
      return value
  } catch {
    // Journals also contain plain text records.
  }
  return null
}

export function recordChannel(record) {
  const value = record?.channel
  if (typeof value !== 'string') return null
  return (
    value
      .replace(/\p{Cc}/gu, ' ')
      .trim()
      .slice(0, 128) || null
  )
}

function approvedValue(value) {
  if (value === null || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  return typeof value === 'string' && boundedValue.test(value)
}

export function approvedRecord(record, channel) {
  if (channel === 'csp-edge') return { outcome: cspEdgeOutcome(record) }
  if (channel === 'security-audit' && record.event === cspViolationEvent)
    return {
      event: cspViolationEvent,
      outcome: 'success',
      actor: { source: 'anonymous' },
      request: { method: 'POST' },
      detail: cspReportDetail(record.detail),
    }
  const approved = {}
  for (const field of rules[channel].fields) {
    const [key, nested] = field.split('.')
    if (key === 'detail' && record.event !== 'auth.access.observed') continue
    if (!nested) {
      if (Object.hasOwn(record, key) && approvedValue(record[key]))
        approved[key] = record[key]
      continue
    }
    const group = record[key]
    if (group && Object.hasOwn(group, nested) && approvedValue(group[nested])) {
      approved[key] ??= {}
      approved[key][nested] = group[nested]
    }
  }
  return approved
}
