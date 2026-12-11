import type { SqlServerDatabase } from '@/lib/db'
import { escapeCsvField } from '@/lib/export-csv'
import {
  GeneratedOutputError,
  generatedOutputErrorResponse,
  isGeneratedOutputError,
} from '@/lib/generated-output/errors'
import { createGeneratedOutputStageTotals } from '@/lib/generated-output/observation-context'
import {
  observeGeneratedOutputError,
  runObservedGeneratedOutput,
  setGeneratedOutputMetrics,
} from '@/lib/generated-output/observe'
import {
  ClientCancelledGeneratedOutputError,
  createGenerationDeadline,
  type GeneratedOutputOperation,
  GeneratedOutputTimeoutError,
  generatedOutputErrorFromTimeout,
  throwIfGenerationAborted,
} from '@/lib/generated-output/operation'
import {
  BoundedGeneratedOutputWriter,
  createGeneratedOutputFileResponse,
  type GeneratedOutputSpool,
  generatedOutputCapacitySnapshot,
} from '@/lib/generated-output/spool'
import {
  admitStructuredOutput,
  type StructuredOutputSettings,
} from '@/lib/generated-output/structured-admission'
import type { RequestContext } from '@/lib/requirements/auth'

export interface BoundedCsvRowWriter {
  maxItems: number
  signal: AbortSignal
  writeRow: (serializeRow: () => string) => Promise<void>
}

export interface RunBoundedCsvOutputOptions {
  context: RequestContext
  db: SqlServerDatabase
  generateRows: (output: BoundedCsvRowWriter) => Promise<void>
  headers: readonly string[]
  operation: Extract<GeneratedOutputOperation, `${string}_csv_export`>
  requestSignal?: AbortSignal
  responseHeaders: HeadersInit
}

async function generateBoundedCsvOutput(
  options: RunBoundedCsvOutputOptions,
): Promise<Response> {
  let loadedSettings: StructuredOutputSettings | undefined
  let spool: GeneratedOutputSpool | undefined
  let deadline: ReturnType<typeof createGenerationDeadline> | undefined
  let writer: BoundedGeneratedOutputWriter | undefined
  let itemCount = 0
  let byteCount = 0
  const stages = createGeneratedOutputStageTotals()
  const terminalMetrics = () => ({
    activeCount: generatedOutputCapacitySnapshot().activeCsv,
    byteCount,
    concurrencyLimit: loadedSettings?.csvExportConcurrencyPerNode,
    itemCount,
    itemLimit: loadedSettings?.csvExportMaxItems,
    timeoutMs:
      loadedSettings == null
        ? undefined
        : loadedSettings.csvExportTimeoutSeconds * 1000,
  })

  setGeneratedOutputMetrics(terminalMetrics)
  try {
    const { settings, spool: admittedSpool } = await admitStructuredOutput(
      options.db,
      'csv',
      configuredSettings => {
        // A failed spool admission still reports the configured limits.
        loadedSettings = configuredSettings
      },
    )
    spool = admittedSpool
    const generationDeadline = createGenerationDeadline(
      settings.csvExportTimeoutSeconds,
      options.requestSignal,
    )
    deadline = generationDeadline
    const generationSignal = generationDeadline.signal
    const csvWriter = await stages.measure('generation', async () => {
      throwIfGenerationAborted(generationSignal)
      const openedWriter = await BoundedGeneratedOutputWriter.open(
        admittedSpool.filePath,
        settings.csvExportMaxFileBytes,
        'csv',
      )
      writer = openedWriter
      await openedWriter.write('\uFEFF')
      await openedWriter.write(
        options.headers.map(header => escapeCsvField(header)).join(';'),
      )
      throwIfGenerationAborted(generationSignal)
      return openedWriter
    })

    const maxItems = settings.csvExportMaxItems
    await stages.measure('data', () =>
      options.generateRows({
        maxItems,
        signal: generationSignal,
        writeRow: async serializeRow => {
          throwIfGenerationAborted(generationSignal)
          if (itemCount >= maxItems) {
            throw itemLimitError(maxItems)
          }
          await stages.measure('generation', async () => {
            await csvWriter.write(`\r\n${serializeRow()}`)
            itemCount += 1
            throwIfGenerationAborted(generationSignal)
          })
        },
      }),
    )

    const response = await stages.measure('generation', async () => {
      byteCount = await csvWriter.close()
      writer = undefined
      throwIfGenerationAborted(generationSignal)
      generationDeadline.dispose()
      deadline = undefined
      return createGeneratedOutputFileResponse(
        admittedSpool,
        options.responseHeaders,
      )
    })
    spool = undefined
    return response
  } catch (error) {
    deadline?.dispose()
    deadline = undefined
    byteCount = writer?.byteCount ?? byteCount
    if (
      isGeneratedOutputError(error) &&
      error.capacityReason === 'item_limit_exceeded' &&
      error.details.limit != null
    ) {
      itemCount = Math.max(itemCount, error.details.limit + 1)
    }
    await ignoreCleanupFailure(writer?.close())
    writer = undefined
    spool?.releaseGeneration()
    await ignoreCleanupFailure(spool?.releaseSpool())
    spool = undefined
    throw error
  } finally {
    stages.finish()
    deadline?.dispose()
    await ignoreCleanupFailure(writer?.close())
    spool?.releaseGeneration()
    await ignoreCleanupFailure(spool?.releaseSpool())
  }
}

export function createCsvItemLimitError(limit: number): GeneratedOutputError {
  return itemLimitError(limit)
}

function itemLimitError(limit: number): GeneratedOutputError {
  return new GeneratedOutputError(
    'output_limit_exceeded',
    'item_limit_exceeded',
    { limit, limitKind: 'items', output: 'csv' },
  )
}

async function ignoreCleanupFailure(
  operation: Promise<unknown> | undefined,
): Promise<void> {
  try {
    await operation
  } catch {
    // The primary generated-output response or error remains authoritative.
  }
}

export async function runBoundedCsvOutput(
  options: RunBoundedCsvOutputOptions,
): Promise<Response> {
  try {
    return await runObservedGeneratedOutput(
      options.db,
      options.context,
      options.operation,
      options.requestSignal,
      signal => generateBoundedCsvOutput({ ...options, requestSignal: signal }),
    )
  } catch (error) {
    if (error instanceof GeneratedOutputTimeoutError) {
      return observeGeneratedOutputError(
        error,
        generatedOutputErrorResponse(
          generatedOutputErrorFromTimeout('csv', error),
        ),
      )
    }
    if (isGeneratedOutputError(error))
      return observeGeneratedOutputError(
        error,
        generatedOutputErrorResponse(error),
      )
    if (error instanceof ClientCancelledGeneratedOutputError) {
      return observeGeneratedOutputError(
        error,
        new Response(null, {
          headers: { 'Cache-Control': 'no-store' },
          status: 499,
        }),
      )
    }
    throw error
  }
}
