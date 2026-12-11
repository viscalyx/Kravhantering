import {
  type AdminApplicationSettings,
  APPLICATION_SETTING_CONSTRAINTS,
  type ApplicationSettingField,
  type ApplicationSettings,
  isValidApplicationSetting,
} from '@/lib/application-settings'
import type { SqlServerDatabase } from '@/lib/db'
import { validationError } from '@/lib/requirements/errors'
import { toIsoString } from '@/lib/typeorm/value-mappers'
import {
  markAdministrationWrite,
  observedAdministrationTransaction,
} from './observed-administration-write'

interface ApplicationSettingsRow {
  createdAt: Date | string
  cspViolationLoggingEnabled: boolean
  csvExportConcurrencyPerNode: number | string
  csvExportMaxFileBytes: number | string
  csvExportMaxItems: number | string
  csvExportTimeoutSeconds: number | string
  exportActorConcurrency: number | string
  exportActorStartsPerMinute: number | string
  id: number | string
  pdfReportConcurrencyPerNode: number | string
  pdfReportMaxFileBytes: number | string
  pdfReportMaxRequirements: number | string
  pdfReportTimeoutSeconds: number | string
  pdfWorkerMemoryMib: number | string
  requirementImportMaxJsonDepth: number | string
  requirementImportMaxNestedItems: number | string
  requirementImportMaxProposedNeedsReferences: number | string
  requirementImportMaxProposedNormReferences: number | string
  requirementImportMaxRows: number | string
  updatedAt: Date | string
}

interface QueryExecutor {
  query<T = unknown[]>(sql: string, parameters?: unknown[]): Promise<T>
}

interface ApplicationSettingChange {
  field: ApplicationSettingField
  newValue: number | boolean
  oldValue: number | boolean
}

interface ApplicationSettingsWriteOptions {
  audit?: (
    executor: QueryExecutor,
    change: ApplicationSettingChange,
  ) => Promise<void>
}

export interface ApplicationSettingUpdate {
  field: ApplicationSettingField
  updatedAt: string
  value: number | boolean
}

const COLUMN_BY_FIELD: Readonly<Record<ApplicationSettingField, string>> =
  Object.freeze({
    cspViolationLoggingEnabled: 'is_csp_violation_logging_enabled',
    exportActorStartsPerMinute: 'export_actor_starts_per_minute',
    exportActorConcurrency: 'export_actor_concurrency',
    csvExportConcurrencyPerNode: 'csv_export_concurrency_per_node',
    csvExportMaxFileBytes: 'csv_export_max_file_bytes',
    csvExportMaxItems: 'csv_export_max_items',
    csvExportTimeoutSeconds: 'csv_export_timeout_seconds',
    pdfReportConcurrencyPerNode: 'pdf_report_concurrency_per_node',
    pdfReportMaxFileBytes: 'pdf_report_max_file_bytes',
    pdfReportMaxRequirements: 'pdf_report_max_requirements',
    pdfReportTimeoutSeconds: 'pdf_report_timeout_seconds',
    pdfWorkerMemoryMib: 'pdf_worker_memory_mib',
    requirementImportMaxJsonDepth: 'requirement_import_max_json_depth',
    requirementImportMaxNestedItems: 'requirement_import_max_nested_items',
    requirementImportMaxProposedNeedsReferences:
      'requirement_import_max_proposed_needs_references',
    requirementImportMaxProposedNormReferences:
      'requirement_import_max_proposed_norm_references',
    requirementImportMaxRows: 'requirement_import_max_rows',
  })

const APPLICATION_SETTINGS_SELECT = `
  SELECT
    [id],
    [is_csp_violation_logging_enabled] AS [cspViolationLoggingEnabled],
    [export_actor_starts_per_minute] AS [exportActorStartsPerMinute],
    [export_actor_concurrency] AS [exportActorConcurrency],
    [csv_export_max_items] AS [csvExportMaxItems],
    [csv_export_max_file_bytes] AS [csvExportMaxFileBytes],
    [csv_export_concurrency_per_node] AS [csvExportConcurrencyPerNode],
    [csv_export_timeout_seconds] AS [csvExportTimeoutSeconds],
    [pdf_report_max_requirements] AS [pdfReportMaxRequirements],
    [pdf_report_max_file_bytes] AS [pdfReportMaxFileBytes],
    [pdf_report_concurrency_per_node] AS [pdfReportConcurrencyPerNode],
    [pdf_report_timeout_seconds] AS [pdfReportTimeoutSeconds],
    [pdf_worker_memory_mib] AS [pdfWorkerMemoryMib],
    [requirement_import_max_rows] AS [requirementImportMaxRows],
    [requirement_import_max_proposed_norm_references] AS [requirementImportMaxProposedNormReferences],
    [requirement_import_max_proposed_needs_references] AS [requirementImportMaxProposedNeedsReferences],
    [requirement_import_max_nested_items] AS [requirementImportMaxNestedItems],
    [requirement_import_max_json_depth] AS [requirementImportMaxJsonDepth],
    [created_at] AS [createdAt],
    [updated_at] AS [updatedAt]
  FROM [application_settings]
  WHERE [id] = 1
`

function rowToSettings(row: ApplicationSettingsRow): ApplicationSettings {
  return {
    cspViolationLoggingEnabled: row.cspViolationLoggingEnabled,
    exportActorStartsPerMinute: Number(row.exportActorStartsPerMinute),
    exportActorConcurrency: Number(row.exportActorConcurrency),
    csvExportConcurrencyPerNode: Number(row.csvExportConcurrencyPerNode),
    csvExportMaxFileBytes: Number(row.csvExportMaxFileBytes),
    csvExportMaxItems: Number(row.csvExportMaxItems),
    csvExportTimeoutSeconds: Number(row.csvExportTimeoutSeconds),
    pdfReportConcurrencyPerNode: Number(row.pdfReportConcurrencyPerNode),
    pdfReportMaxFileBytes: Number(row.pdfReportMaxFileBytes),
    pdfReportMaxRequirements: Number(row.pdfReportMaxRequirements),
    pdfReportTimeoutSeconds: Number(row.pdfReportTimeoutSeconds),
    pdfWorkerMemoryMib: Number(row.pdfWorkerMemoryMib),
    requirementImportMaxJsonDepth: Number(row.requirementImportMaxJsonDepth),
    requirementImportMaxNestedItems: Number(
      row.requirementImportMaxNestedItems,
    ),
    requirementImportMaxProposedNeedsReferences: Number(
      row.requirementImportMaxProposedNeedsReferences,
    ),
    requirementImportMaxProposedNormReferences: Number(
      row.requirementImportMaxProposedNormReferences,
    ),
    requirementImportMaxRows: Number(row.requirementImportMaxRows),
  }
}

function assertSettings(settings: ApplicationSettings): void {
  for (const [field, value] of Object.entries(settings) as [
    ApplicationSettingField,
    number | boolean,
  ][]) {
    if (!isValidApplicationSetting(field, value)) {
      throw new Error(`Invalid persisted application setting: ${field}`)
    }
  }
}

async function readSingleton(
  executor: QueryExecutor,
  lock = false,
): Promise<ApplicationSettingsRow> {
  const query = lock
    ? APPLICATION_SETTINGS_SELECT.replace(
        'FROM [application_settings]',
        'FROM [application_settings] WITH (UPDLOCK, HOLDLOCK)',
      )
    : APPLICATION_SETTINGS_SELECT
  const rows = await executor.query<ApplicationSettingsRow[]>(query)
  const row = rows[0]
  if (!row) {
    throw new Error('Application settings singleton row is missing.')
  }
  return row
}

export async function getApplicationSettings(
  db: QueryExecutor,
): Promise<ApplicationSettings> {
  const settings = rowToSettings(await readSingleton(db))
  assertSettings(settings)
  return Object.freeze(settings)
}

export async function getApplicationSettingsForUpdate(
  executor: QueryExecutor,
): Promise<ApplicationSettings> {
  const settings = rowToSettings(await readSingleton(executor, true))
  assertSettings(settings)
  return Object.freeze(settings)
}

export async function getAdminApplicationSettings(
  db: QueryExecutor,
): Promise<AdminApplicationSettings> {
  const row = await readSingleton(db)
  const settings = rowToSettings(row)
  assertSettings(settings)
  return {
    ...settings,
    constraints: APPLICATION_SETTING_CONSTRAINTS,
    updatedAt: toIsoString(row.updatedAt),
  }
}

export async function updateApplicationSetting(
  db: SqlServerDatabase,
  field: ApplicationSettingField,
  value: number | boolean,
  options: ApplicationSettingsWriteOptions = {},
): Promise<ApplicationSettingUpdate> {
  if (!isValidApplicationSetting(field, value)) {
    throw validationError('Invalid application setting value', {
      field,
      value,
    })
  }
  const column = COLUMN_BY_FIELD[field]
  const now = new Date().toISOString()

  await observedAdministrationTransaction(db, async manager => {
    const current = rowToSettings(await readSingleton(manager, true))
    const change = { field, newValue: value, oldValue: current[field] }
    markAdministrationWrite()
    await manager.query(
      `UPDATE [application_settings]
       SET [${column}] = @0, [updated_at] = @1
       WHERE [id] = 1`,
      [value, now],
    )
    if (field === 'requirementImportMaxRows') {
      await manager.query(
        `UPDATE [ai_settings]
         SET [mcp_import_max_rows] = @0, [updated_at] = @1
         WHERE [id] = 1 AND [mcp_import_max_rows] > @0`,
        [value, now],
      )
    }
    await options.audit?.(manager, change)
  })

  return { field, updatedAt: now, value }
}
