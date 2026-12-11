import type { ApplicationSettings } from '@/lib/application-settings'
import { getApplicationSettings } from '@/lib/dal/application-settings'
import type { SqlServerDatabase } from '@/lib/db'
import { observeGeneratedOutputStage } from './observation-context'
import { acquireGeneratedOutputSpool, type GeneratedOutputSpool } from './spool'

export type StructuredOutputSettings = Pick<
  ApplicationSettings,
  | 'csvExportConcurrencyPerNode'
  | 'csvExportMaxFileBytes'
  | 'csvExportMaxItems'
  | 'csvExportTimeoutSeconds'
>

export function admitStructuredOutput(
  db: SqlServerDatabase,
  output: 'csv' | 'json',
  onSettingsLoaded?: (settings: StructuredOutputSettings) => void,
): Promise<{
  settings: StructuredOutputSettings
  spool: GeneratedOutputSpool
}> {
  return observeGeneratedOutputStage('admission', async () => {
    const settings = await getApplicationSettings(db)
    onSettingsLoaded?.(settings)
    const spool = await acquireGeneratedOutputSpool({
      concurrencyLimit: settings.csvExportConcurrencyPerNode,
      maxFileBytes: settings.csvExportMaxFileBytes,
      output,
    })
    return { settings, spool }
  })
}
