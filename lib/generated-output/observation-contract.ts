import type {
  GeneratedOutputCapacityReason,
  GeneratedOutputKind,
} from './errors'

const outputOperations = {
  'admin.access_review_json_export': ['access_review', 'json', 'export'],
  'admin.access_review_pdf_export': ['access_review', 'pdf', 'export'],
  'admin.action_log_csv_export': ['action_log', 'csv', 'export'],
  'admin.archive_json_export': ['archive', 'json', 'export'],
  'privacy.data_subject_json_export': ['data_subject', 'json', 'export'],
  'privacy.data_subject_pdf_export': ['data_subject', 'pdf', 'export'],
  'requirements.combined_review_pdf_report': [
    'combined_review',
    'pdf',
    'report',
  ],
  'requirements.deviation_review_pdf_report': [
    'deviation_review',
    'pdf',
    'report',
  ],
  'requirements.history_pdf_report': ['requirement_history', 'pdf', 'report'],
  'requirements.library_csv_export': ['library_requirements', 'csv', 'export'],
  'requirements.list_pdf_report': ['requirements_list', 'pdf', 'report'],
  'requirements.review_pdf_report': ['requirement_review', 'pdf', 'report'],
  'requirements.rfi_list_csv_export': ['rfi_list', 'csv', 'export'],
  'requirements.rfi_list_pdf_export': ['rfi_list', 'pdf', 'export'],
  'requirements.specification_csv_export': [
    'specification_requirements',
    'csv',
    'export',
  ],
  'requirements.specification_procurement_json': [
    'procurement',
    'json',
    'report',
  ],
  'requirements.specification_procurement_pdf': [
    'procurement',
    'pdf',
    'report',
  ],
  'requirements.specification_progress_json': ['progress', 'json', 'report'],
  'requirements.specification_progress_pdf': ['progress', 'pdf', 'report'],
  'requirements.specification_management_json': [
    'management',
    'json',
    'report',
  ],
  'requirements.specification_management_pdf': ['management', 'pdf', 'report'],
  'requirements.specification_traceability_pdf': [
    'traceability',
    'pdf',
    'report',
  ],
  'requirements.suggestion_history_pdf_report': [
    'suggestion_history',
    'pdf',
    'report',
  ],
} as const satisfies Record<
  string,
  readonly [string, GeneratedOutputKind, 'report' | 'export']
>

export type GeneratedOutputOperation = keyof typeof outputOperations

export function requestedReportDelivery(
  body: unknown,
): 'json' | 'pdf' | undefined {
  if (!body || typeof body !== 'object' || !('delivery' in body))
    return undefined
  return body.delivery === 'json' || body.delivery === 'pdf'
    ? body.delivery
    : undefined
}

export function isRestrictedReportFamily(family: ReportFamily): boolean {
  return (
    family === 'access_review' ||
    family === 'archive' ||
    family === 'data_subject'
  )
}

export type ReportFamily =
  (typeof outputOperations)[GeneratedOutputOperation][0]

export function generatedOutputDefinition(
  operation: GeneratedOutputOperation,
): (typeof outputOperations)[GeneratedOutputOperation] {
  return outputOperations[operation]
}

interface ReportPopulation {
  operation: string
  output_format: GeneratedOutputKind
  report_family: ReportFamily
}

export function reportPopulations(restricted: boolean): ReportPopulation[] {
  return Object.entries(outputOperations)
    .filter(([, [family]]) => isRestrictedReportFamily(family) === restricted)
    .map(([operation, [report_family, output_format]]) => ({
      operation,
      report_family,
      output_format,
    }))
}

export type GeneratedOutputStage =
  | 'admission'
  | 'data'
  | 'generation'
  | 'pdf_worker'
  | 'transfer'
export type ReportOutcome =
  | 'success'
  | 'rejected'
  | 'cancelled'
  | 'technical_error'
export type ReportReason =
  | GeneratedOutputCapacityReason
  | 'none'
  | 'sql_lock_timeout'
  | 'request_rejected'
  | 'transfer_failed'
  | 'unexpected_failure'
export type ServerTransfer =
  | 'not_started'
  | 'completed'
  | 'cancelled'
  | 'failed'

export interface GeneratedOutputObservation {
  client_receipt: 'unknown'
  generated_file: 'ready' | 'not_ready'
  output_format: GeneratedOutputKind
  output_outcome: ReportOutcome
  output_reason: ReportReason
  output_stage: GeneratedOutputStage
  report_family: ReportFamily
  server_transfer: ServerTransfer
}
