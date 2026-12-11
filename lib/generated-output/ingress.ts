import { SpanStatusCode } from '@opentelemetry/api'
import type { ResolvedRestPolicy } from '@/lib/http/route-security-policy'
import type { RequestCorrelationIds } from '@/lib/observability/request-ids'
import {
  parseSpecificationReportProfile,
  type SpecificationReportProfile,
} from '@/lib/reports/specification-profiles'
import {
  createGeneratedOutputAttempt,
  generatedOutputAttempts,
  startGeneratedOutputStage,
} from './observation-context'
import type { GeneratedOutputOperation } from './observation-contract'

export const generatedOutputIngressStartedAtHeader =
  'x-kravhantering-generated-output-started-at'

export function readGeneratedOutputIngressStart(
  request: Pick<Request, 'headers'>,
): number | undefined {
  const startedAt = Number(
    request.headers.get(generatedOutputIngressStartedAtHeader),
  )
  // The proxy replaces this header before forwarding the request.
  const now = performance.timeOrigin + performance.now()
  return Number.isFinite(startedAt) && startedAt > 0 && startedAt <= now
    ? startedAt
    : undefined
}

function readUniqueQueryValue(
  searchParams: URLSearchParams,
  name: string,
): string | null | undefined {
  const values = searchParams.getAll(name)
  return values.length > 1 ? null : values[0]
}

export function actionLogOutputOperation(
  searchParams: URLSearchParams,
): 'admin.action_log_csv_export' | undefined {
  return readUniqueQueryValue(searchParams, 'format') === 'csv'
    ? 'admin.action_log_csv_export'
    : undefined
}

export function rfiListOutputOperation(
  searchParams: URLSearchParams,
):
  | 'requirements.rfi_list_csv_export'
  | 'requirements.rfi_list_pdf_export'
  | undefined {
  const format = readUniqueQueryValue(searchParams, 'format')
  switch (format) {
    case undefined:
    case 'csv':
      return 'requirements.rfi_list_csv_export'
    case 'pdf':
      return 'requirements.rfi_list_pdf_export'
  }
}

export function specificationJsonOutputOperation(
  searchParams: URLSearchParams,
): `requirements.specification_${SpecificationReportProfile}_json` | undefined {
  const profile = parseSpecificationReportProfile(
    readUniqueQueryValue(searchParams, 'profile'),
  )
  return profile ? `requirements.specification_${profile}_json` : undefined
}

/** Body-selected formats are identified by the authorized route handler. */
export function restGeneratedOutputIngress(
  policy: ResolvedRestPolicy,
  searchParams: URLSearchParams,
): GeneratedOutputOperation | 'body' | undefined {
  if (policy.method === 'POST') {
    switch (policy.template) {
      case '/api/admin/archiving/exports':
        return 'admin.archive_json_export'
      case '/api/admin/access-reviews/[id]/export':
      case '/api/privacy/data-subject-export':
        return 'body'
    }
  }
  // Next.js runs the same GET route handler for an implicit HEAD request.
  if (policy.method !== 'GET' && policy.method !== 'HEAD') return undefined
  switch (policy.template) {
    case '/api/requirements/export':
      return 'requirements.library_csv_export'
    case '/api/admin/audit-events':
      return actionLogOutputOperation(searchParams)
    case '/api/requirements-specifications/[id]/exports':
      return 'requirements.specification_csv_export'
    case '/api/requirements-specifications/[id]/report-output':
      return specificationJsonOutputOperation(searchParams)
    case '/api/requirements-specifications/[id]/rfi-list/export':
      return rfiListOutputOperation(searchParams)
  }
}

export function pageGeneratedOutputIngress(
  method: string,
  pathWithoutLocale: string,
): GeneratedOutputOperation | undefined {
  if (method !== 'GET' && method !== 'HEAD') return undefined
  switch (pathWithoutLocale) {
    case '/requirements/reports/pdf/list':
      return 'requirements.list_pdf_report'
    case '/requirements/reports/pdf/review-combined':
      return 'requirements.combined_review_pdf_report'
  }

  const requirement = pathWithoutLocale.match(
    /^\/requirements\/reports\/pdf\/(deviation-review|history|review|suggestion-history)\/[^/]+$/,
  )
  if (requirement) {
    switch (requirement[1]) {
      case 'deviation-review':
        return 'requirements.deviation_review_pdf_report'
      case 'history':
        return 'requirements.history_pdf_report'
      case 'review':
        return 'requirements.review_pdf_report'
      case 'suggestion-history':
        return 'requirements.suggestion_history_pdf_report'
    }
  }

  const specification = pathWithoutLocale.match(
    /^\/specifications\/[^/]+\/reports\/pdf\/([^/]+)$/,
  )
  if (!specification) return undefined
  if (specification[1] === 'traceability')
    return 'requirements.specification_traceability_pdf'
  let value: string
  try {
    value = decodeURIComponent(specification[1])
  } catch {
    return undefined
  }
  const profile = parseSpecificationReportProfile(value)
  return profile ? `requirements.specification_${profile}_pdf` : undefined
}

export function recordGeneratedOutputAdmissionFailure(
  operation: GeneratedOutputOperation,
  ids: RequestCorrelationIds,
  startedAt: number,
  status: number,
): void {
  const { attempt, span, terminal } = createGeneratedOutputAttempt(
    ids,
    operation,
    startedAt,
  )
  generatedOutputAttempts.run(attempt, () => {
    startGeneratedOutputStage('admission', startedAt)(true)
  })
  span?.setStatus({ code: SpanStatusCode.ERROR })
  terminal.failed(undefined, undefined, status)
  span?.end()
}
