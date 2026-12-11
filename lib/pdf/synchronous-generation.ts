import { getApplicationSettings } from '@/lib/dal/application-settings'
import type { SqlServerDatabase } from '@/lib/db'
import {
  type GeneratedOutputCapacity,
  runWithGeneratedOutputCapacity,
} from '@/lib/generated-output/capacity'
import { synchronousGeneratedOutputErrorResponse } from '@/lib/generated-output/error-response'
import { GeneratedOutputError } from '@/lib/generated-output/errors'
import {
  observeGeneratedOutputStage,
  runObservedGeneratedOutput,
  setGeneratedOutputMetrics,
} from '@/lib/generated-output/observe'
import {
  createGenerationDeadline,
  type GeneratedOutputOperation,
  throwIfGenerationAborted,
} from '@/lib/generated-output/operation'
import type { RequestContext } from '@/lib/requirements/auth'

export { synchronousGeneratedOutputErrorResponse } from '@/lib/generated-output/error-response'

export interface SynchronousPdfGenerationContext {
  capacity: GeneratedOutputCapacity
  itemLimit: number
  signal: AbortSignal
}

export function createPdfItemLimitError(limit: number): GeneratedOutputError {
  return new GeneratedOutputError(
    'output_limit_exceeded',
    'item_limit_exceeded',
    { limit, limitKind: 'items', output: 'pdf' },
  )
}

export function assertPdfItemLimit(count: number, limit: number): void {
  if (count > limit) throw createPdfItemLimitError(limit)
}

async function generateSynchronousPdf<T>(
  db: SqlServerDatabase,
  requestSignal: AbortSignal | undefined,
  work: (context: SynchronousPdfGenerationContext) => Promise<T>,
): Promise<T> {
  const settings = await observeGeneratedOutputStage('admission', () =>
    getApplicationSettings(db),
  )
  setGeneratedOutputMetrics(() => ({
    itemLimit: settings.pdfReportMaxRequirements,
    concurrencyLimit: settings.pdfReportConcurrencyPerNode,
    timeoutMs: settings.pdfReportTimeoutSeconds * 1000,
  }))
  const deadline = createGenerationDeadline(
    settings.pdfReportTimeoutSeconds,
    requestSignal,
  )

  try {
    return await runWithGeneratedOutputCapacity(
      {
        concurrencyLimit: settings.pdfReportConcurrencyPerNode,
        output: 'pdf',
      },
      async capacity => {
        throwIfGenerationAborted(deadline.signal)
        const result = await work({
          capacity,
          itemLimit: settings.pdfReportMaxRequirements,
          signal: deadline.signal,
        })
        throwIfGenerationAborted(deadline.signal)
        return result
      },
    )
  } finally {
    deadline.dispose()
  }
}

export function synchronousPdfErrorResponse(
  error: unknown,
  request?: Request,
): Response | undefined {
  return synchronousGeneratedOutputErrorResponse('pdf', error, request)
}

export async function runSynchronousPdfGeneration(
  db: SqlServerDatabase,
  context: RequestContext,
  operation: GeneratedOutputOperation,
  requestSignal: AbortSignal | undefined,
  work: (context: SynchronousPdfGenerationContext) => Promise<Response>,
): Promise<Response> {
  return runObservedGeneratedOutput(
    db,
    context,
    operation,
    requestSignal,
    signal => generateSynchronousPdf(db, signal, work),
  )
}
