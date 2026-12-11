import { NextResponse } from 'next/server'
import {
  authenticatedMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { getOpenTelemetryEnvironment } from '@/lib/observability/otel-config'
import { bulkDeviationReportSchema } from '@/lib/observability/specification-bulk-contract'
import { specificationOperations } from '@/lib/observability/specification-operations'
import {
  emitWriteObservation,
  type TerminalWriteObservation,
} from '@/lib/observability/write-attempt'

export const POST = secureMutationRoute({
  policy: authenticatedMutationPolicy('telemetry.specification_deviations'),
  bodySchema: bulkDeviationReportSchema,
  maxBodyBytes: 512,
  handler: ({ body, request }) => {
    const { coverage, confirmed, rejected, uncertain, refresh, sent } = body
    const complete = coverage === 'complete'
    const technicalFailure = uncertain > 0 || refresh === 'failed'
    const bulkOutcome: TerminalWriteObservation['bulk_outcome'] = !complete
      ? 'unknown'
      : sent === 0
        ? 'no_requests'
        : confirmed === sent
          ? 'confirmed'
          : rejected === sent
            ? 'rejected'
            : confirmed > 0 && rejected > 0
              ? 'mixed'
              : 'unknown'

    emitWriteObservation(
      {
        channel: 'write-observability',
        duration_ms: body.durationMs,
        environment: getOpenTelemetryEnvironment(),
        event: 'write.attempt.completed',
        method: 'browser',
        operation: specificationOperations.bulkDeviations,
        reason: !complete
          ? 'observation_incomplete'
          : technicalFailure
            ? 'operation_failed'
            : rejected > 0
              ? 'request_rejected'
              : 'completed',
        response_outcome: !complete
          ? 'unknown'
          : technicalFailure
            ? 'technical_error'
            : rejected > 0
              ? 'rejected'
              : 'success',
        source: 'browser',
        stage: 'refresh',
        timestamp: new Date().toISOString(),
        write_outcome:
          !complete || uncertain > 0
            ? 'unknown'
            : confirmed > 0 && rejected === 0
              ? 'committed'
              : sent === 0
                ? 'not_started'
                : 'unknown',
        bulk_outcome: bulkOutcome,
        refresh_outcome: refresh,
        requests_sent: sent,
        requests_confirmed: confirmed,
        requests_rejected: rejected,
        requests_uncertain: uncertain,
      },
      [],
      request.headers.get('traceparent'),
    )
    return new NextResponse(null, { status: 204 })
  },
})
