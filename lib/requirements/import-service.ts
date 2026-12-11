import { createHash, randomBytes } from 'node:crypto'
import {
  buildRequirementImportAiRequestTemplate,
  buildRequirementImportInstruction,
  type RequirementImportDestinationKind,
} from '@/lib/ai/requirement-prompt'
import {
  getMcpRuntimeSettings,
  type McpRuntimeSettings,
} from '@/lib/dal/ai-settings'
import {
  getApplicationSettings,
  getApplicationSettingsForUpdate,
} from '@/lib/dal/application-settings'
import { listNormReferences } from '@/lib/dal/norm-references'
import { observedWriteTransaction } from '@/lib/dal/observed-write-transaction'
import { listPriorityLevels } from '@/lib/dal/priority-levels'
import {
  getAreaById,
  listAreasActorCanAuthor,
  type RequirementAreaRow,
} from '@/lib/dal/requirement-areas'
import { listCategories } from '@/lib/dal/requirement-categories'
import {
  checkRequirementImportValidationSessionQuotaAdvisory,
  createRequirementImportValidationSessionAtomically,
  getOwnedRequirementImportValidationSession,
  purgeExpiredRequirementImportValidationSessions,
  type RequirementImportValidationSessionQuotaRejection,
  type RequirementImportValidationSessionRecord,
  updateRequirementImportValidationSessionExecutionResult,
} from '@/lib/dal/requirement-import-validation-sessions'
import { listRequirementPackages } from '@/lib/dal/requirement-packages'
import {
  listTypes,
  type QualityCharacteristicRow,
} from '@/lib/dal/requirement-types'
import {
  createRequirementsBatchWithExecutor,
  type RequirementMutationData,
} from '@/lib/dal/requirements'
import {
  createSpecificationLocalRequirementsBatchWithExecutor,
  getSpecificationById,
  listSpecificationNeedsReferences,
  listSpecificationsForActor,
  type SpecificationLocalRequirementMutationInput,
  type SpecificationNeedsReferenceSummary,
} from '@/lib/dal/requirements-specifications'
import type { SqlServerDatabase } from '@/lib/db'
import {
  mcpImportValidationDestinationFingerprint,
  mcpImportValidationPrincipalFingerprint,
} from '@/lib/mcp/import-validation-principal'
import {
  calculateMcpImportValidationSessionReservedBytes,
  MCP_IMPORT_VALIDATION_MINIMUM_RESERVED_BYTES,
  maximumMcpImportExecutionReceiptBytes,
} from '@/lib/mcp/import-validation-storage'
import {
  importDestination,
  importOperations,
} from '@/lib/observability/import-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import {
  type AuthorizationService,
  type RequestContext,
  requireHumanActorSnapshot,
} from '@/lib/requirements/auth'
import {
  conflictError,
  isRequirementsServiceError,
  notFoundError,
  validationError,
} from '@/lib/requirements/errors'
import {
  REQUIREMENT_IMPORT_CONTENT_MAX_BYTES,
  REQUIREMENT_IMPORT_DATABASE_BATCH_SIZE,
  type RequirementImportBudget,
  requirementImportBudgetFingerprint,
  requirementImportBudgetFromSettings,
  validateImportContentBudget,
} from '@/lib/requirements/import-budget'
import { withRequirementImportCapacity } from '@/lib/requirements/import-capacity'
import {
  buildRequirementImportReferenceDataFile,
  type RequirementImportReferenceDataFile,
  type RequirementImportReferenceDataFileDestination,
} from '@/lib/requirements/import-reference-data-file'
import {
  buildRequirementsImportJsonSchema,
  buildRequirementsImportPayloadSchema,
  type ImportExecuteBody,
  type ImportRequirement,
  type ImportRequirementsPayload,
  type ImportReviewRowInput,
  type JsonSchema,
  REQUIREMENTS_IMPORT_SCHEMA_VERSION,
} from '@/lib/requirements/import-schema'
import {
  createRequirementsLogger,
  type RequirementsLogger,
} from '@/lib/requirements/logging'
import {
  compareMcpSearchMatches,
  findMcpSearchMatch,
  type McpSearchMatch,
} from '@/lib/requirements/mcp-search'
import { withSensitiveMutationAudit } from '@/lib/requirements/security-audit'
import type { RequirementsService } from '@/lib/requirements/service'
import { authorize, withLogging } from '@/lib/requirements/service-shared'

export type RequirementsImportMode = 'library' | 'specification-local'

interface ImportReferenceData {
  categories: Awaited<ReturnType<typeof listCategories>>
  needsReferences: SpecificationNeedsReferenceSummary[]
  normReferences: Awaited<ReturnType<typeof listNormReferences>>
  priorityLevels: Awaited<ReturnType<typeof listPriorityLevels>>
  qualityCharacteristics: QualityCharacteristicRow[]
  requirementPackages: Awaited<ReturnType<typeof listRequirementPackages>>
  types: Awaited<ReturnType<typeof listTypes>>
}

export interface ImportMessage {
  code: McpImportIssueCode
  field?: string
  level: 'error' | 'info' | 'warning'
  message: string
  originalValue?: string
}

export interface RequirementsImportPreviewRow {
  errors: ImportMessage[]
  infos: ImportMessage[]
  labels: {
    category: string | null
    priorityLevel: string | null
    qualityCharacteristic: string | null
    type: string | null
  }
  proposedNeedsReferenceKey: string | null
  proposedNormReferenceKeys: string[]
  resolvedPriorityLevel?: {
    code: string
    color: string
    iconName: string | null
    name: string
  }
  reviewRowId: string
  selected: boolean
  sourceIndex: number
  values: {
    acceptanceCriteria: string | null
    categoryId: number | null
    description: string
    needsReferenceId: number | null
    normReferenceIds: number[]
    qualityCharacteristicId: number | null
    requirementPackageIds: number[]
    verifiable: boolean
    priorityLevelId: number | null
    typeId: number | null
    verificationMethod: string | null
  }
  warnings: ImportMessage[]
}

export interface RequirementsImportProposalPreview {
  issuer: string
  key: string
  name: string
  normReferenceId: string | null
  reference: string
  referencedCount: number
  resolvedIsArchived: boolean
  resolvedNormReferenceDbId: number | null
  type: string
  uri: string | null
  version: string | null
  warnings: ImportMessage[]
}

export interface RequirementsImportNeedsReferenceProposalPreview {
  description: string | null
  key: string
  referencedCount: number
  resolvedNeedsReferenceId: number | null
  text: string
  warnings: ImportMessage[]
}

export interface RequirementsImportPreview {
  mode: RequirementsImportMode
  needsReferenceProposals: RequirementsImportNeedsReferenceProposalPreview[]
  previewToken: string
  proposals: RequirementsImportProposalPreview[]
  rows: RequirementsImportPreviewRow[]
  summary: {
    errorCount: number
    rowCount: number
    warningCount: number
  }
}

export interface RequirementsImportReceiptRow {
  acceptanceCriteria: string | null
  categoryId: number | null
  categoryName: string | null
  createdDatabaseId: number
  createdVisibleId: string
  description: string
  importMode: RequirementsImportMode
  needsReferenceId: number | null
  normReferences: string[]
  priorityLevelId: number | null
  priorityLevelName: string | null
  qualityCharacteristicId: number | null
  qualityCharacteristicName: string | null
  requirementPackageIds: number[]
  requirementPackageNames: string[]
  sourceIndex: number
  targetAreaId: number | null
  targetSpecificationId: number | null
  typeId: number | null
  typeName: string | null
  verifiable: boolean
  verificationMethod: string | null
}

export interface RequirementsImportExecuteResult {
  createdRows: RequirementsImportReceiptRow[]
  mode: RequirementsImportMode
  summary: {
    createdCount: number
  }
}

export type McpImportDestination =
  | {
      areaId: number
      kind: 'requirements_library'
      name: string
      prefix: string
    }
  | {
      kind: 'requirements_specification'
      name: string
      specificationCode: string
      specificationId: number
    }

export type McpImportDestinationRef =
  | {
      areaId: number
      kind: 'requirements_library'
    }
  | {
      kind: 'requirements_specification'
      specificationId: number
    }

export type McpImportInstructionDestinationRef =
  | {
      kind: 'requirements_library'
    }
  | {
      kind: 'requirements_specification'
      specificationId: number
    }

export const MCP_IMPORT_ISSUE_CODES = [
  'import_destination_invalid',
  'import_validation_principal_session_quota_exceeded',
  'import_validation_creation_rate_exceeded',
  'import_validation_destination_session_quota_exceeded',
  'import_validation_storage_quota_exceeded',
  'import_duplicate_norm_references_collapsed',
  'import_duplicate_requirement_packages_collapsed',
  'import_invalid_id_name_used',
  'import_invalid_id_omitted',
  'import_invalid_requirement_package_id',
  'import_name_ambiguous',
  'import_name_disagrees_with_id',
  'import_name_ignored',
  'import_name_unresolved',
  'import_norm_reference_archived',
  'import_norm_reference_unresolved',
  'import_needs_reference_id_invalid',
  'import_needs_reference_key_ignored_for_id',
  'import_needs_reference_key_missing',
  'import_needs_reference_unresolved',
  'import_needs_references_ignored_for_library',
  'import_payload_size_cap_exceeded',
  'import_json_depth_cap_exceeded',
  'import_nested_collection_cap_exceeded',
  'import_proposed_needs_reference_count_cap_exceeded',
  'import_proposed_norm_reference_count_cap_exceeded',
  'import_budget_stale',
  'import_proposed_needs_reference_unused',
  'import_proposed_norm_reference_archived',
  'import_proposed_norm_reference_business_id_unresolved',
  'import_proposed_norm_reference_key_missing',
  'import_proposed_norm_reference_unresolved',
  'import_proposed_norm_reference_unused',
  'import_quality_characteristic_type_mismatch',
  'import_reference_data_stale',
  'import_requirement_package_name_ambiguous',
  'import_requirement_package_name_unresolved',
  'import_requirement_packages_ignored_for_specification_local',
  'import_row_count_cap_exceeded',
  'import_schema_invalid',
  'import_schema_invalid_enum',
  'import_schema_invalid_type',
  'import_schema_missing_required',
  'import_schema_unrecognized_field',
  'import_verification_method_ignored_for_non_verifiable',
  'import_verification_method_required',
] as const

export type McpImportIssueCode = (typeof MCP_IMPORT_ISSUE_CODES)[number]

const MCP_IMPORT_ISSUE_CODE_SET = new Set<string>(MCP_IMPORT_ISSUE_CODES)

function assertMcpImportIssueCode(code: string): McpImportIssueCode {
  if (MCP_IMPORT_ISSUE_CODE_SET.has(code)) {
    return code as McpImportIssueCode
  }

  throw validationError('Unknown MCP import issue code', {
    issueCode: code,
    reason: 'unknown_mcp_import_issue_code',
  })
}

export interface McpImportIssue {
  code: McpImportIssueCode
  details?: Record<string, unknown>
  message: string
  path: string
  severity: 'error' | 'warning'
}

export type McpImportDestinationRow = McpImportDestination & {
  match?: McpSearchMatch
}

interface McpResolvedImportRow {
  acceptanceCriteria?: string | null
  categoryId?: number | null
  description?: string
  needsReferenceId?: number | null
  normReferenceIds?: string[]
  priorityLevelId?: number | null
  qualityCharacteristicId?: number | null
  requirementPackageIds?: number[]
  typeId?: number | null
  verifiable?: boolean
  verificationMethod?: string
}

interface McpValidatedImportRow {
  issues: McpImportIssue[]
  resolvedRow: McpResolvedImportRow
  reviewRowId: string
  sourceIndex: number
}

interface McpValidatedImportProposal {
  issues: McpImportIssue[]
  key: string
  path: string
  proposalIndex: number
  referencedSourceIndexes: number[]
}

interface McpValidatedNeedsReferenceProposal {
  issues: McpImportIssue[]
  key: string
  path: string
  proposalIndex: number
  referencedSourceIndexes: number[]
  resolvedNeedsReferenceId: number | null
}

interface McpImportValidationSessionJson {
  budgetFingerprint: string
  needsReferenceProposals: McpValidatedNeedsReferenceProposal[]
  proposals: McpValidatedImportProposal[]
  referenceData: {
    includes: string[]
  }
  rows: McpValidatedImportRow[]
  schemaVersion: 'mcp-requirement-import-validation.v1'
}

interface McpImportedSessionRow {
  importedAt: string
  kravId?: string
  localKravId?: string
  reviewRowId: string
  sourceIndex: number
  uniqueId: string
}

interface McpImportExecutionSessionJson {
  importedRows: McpImportedSessionRow[]
  schemaVersion: 'mcp-requirement-import-execution.v1'
}

export type ManageImportInput =
  | {
      kind?: McpImportDestination['kind']
      operation: 'list_destinations'
    }
  | {
      kind?: McpImportDestination['kind']
      operation: 'search_destinations'
      search: string
    }
  | {
      destination: McpImportDestinationRef
      operation: 'validate'
      payload: unknown
    }
  | {
      operation: 'execute'
      validationToken: string
    }
  | {
      operation: 'inspect_validation'
      validationToken: string
    }

export type ManageImportOutput =
  | {
      result: McpImportDestinationRow[]
    }
  | {
      expiresAt?: string
      hasErrors: boolean
      hasWarnings: boolean
      issues: McpImportIssue[]
      validationToken?: string
    }
  | {
      destination: McpImportDestination
      importedRows: McpImportedSessionRow[]
      notImportedRows: Array<{
        issues: McpImportIssue[]
        reviewRowId: string
        sourceIndex: number
      }>
      summary: {
        importedCount: number
        notImportedCount: number
        totalRowCount: number
      }
    }
  | {
      destination: McpImportDestination
      expiresAt: string
      payloadHash: string
      needsReferenceProposals: McpValidatedNeedsReferenceProposal[]
      proposals: McpValidatedImportProposal[]
      referenceData: {
        currentFingerprint: string
        includes: Record<string, number>
        isStale: boolean
        storedFingerprint: string
      }
      rows: Array<
        McpValidatedImportRow & {
          imported: boolean
          importedAt?: string
          kravId?: string
          localKravId?: string
          uniqueId?: string
        }
      >
      submittedPayload: ImportRequirementsPayload
    }

export interface ImportWorkflowOptions {
  authorization: AuthorizationService
  db: SqlServerDatabase
  logger?: RequirementsLogger
  transactionalAuthorizationFactory?: (
    executor: Pick<SqlServerDatabase, 'query'>,
  ) => AuthorizationService
}

type RequirementsImportWorkflow = Pick<
  RequirementsService,
  | 'buildImportInstruction'
  | 'executeLibraryImport'
  | 'executeSpecificationLocalImport'
  | 'getImportAiRequestTemplate'
  | 'getImportInstruction'
  | 'getImportReferenceDataFile'
  | 'getImportSchema'
  | 'manageImport'
  | 'previewLibraryImport'
  | 'previewSpecificationLocalImport'
>

function compactText(value: string | null | undefined): string | null {
  if (value == null) return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson)
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, nested]) => [key, canonicalizeJson(nested)]),
    )
  }
  return value
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalizeJson(value))
}

function hashString(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function uniqueNumbers(values: number[]): number[] {
  const seen = new Set<number>()
  const out: number[] = []
  for (const value of values) {
    if (!seen.has(value)) {
      seen.add(value)
      out.push(value)
    }
  }
  return out
}

function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase('sv')
}

function hashStable(value: unknown): string {
  return hashString(canonicalJson(value))
}

async function loadRequirementImportBudget(
  db: Pick<SqlServerDatabase, 'query'>,
): Promise<RequirementImportBudget> {
  return requirementImportBudgetFromSettings(await getApplicationSettings(db))
}

async function loadMcpImportBudget(
  executor: Pick<SqlServerDatabase, 'query'>,
  logger: RequirementsLogger,
  context: RequestContext,
  phase: 'preflight' | 'admission' | 'execution',
): Promise<{ budget: RequirementImportBudget; settings: McpRuntimeSettings }> {
  const startedAt = Date.now()
  const fields = {
    operation: phase === 'execution' ? 'execute' : 'validate',
    phase,
    request_id: context.requestId,
    source: 'database',
  }
  try {
    // Match the admin update lock before reading AI settings to avoid upgrades.
    const globalBudget =
      phase === 'preflight'
        ? await loadRequirementImportBudget(executor)
        : requirementImportBudgetFromSettings(
            await getApplicationSettingsForUpdate(executor),
          )
    const settings = await getMcpRuntimeSettings(executor)
    const budget = {
      ...globalBudget,
      maxRows: Math.min(globalBudget.maxRows, settings.mcpImportMaxRows),
    }
    logger.info('requirements.manage_import.budget_resolution', {
      ...fields,
      ai_max_rows: settings.mcpImportMaxRows,
      duration_ms: Date.now() - startedAt,
      effective_max_rows: budget.maxRows,
      global_max_rows: globalBudget.maxRows,
      outcome: 'resolved',
    })
    return { budget, settings }
  } catch (error) {
    logger.error('requirements.manage_import.budget_resolution', {
      ...fields,
      duration_ms: Date.now() - startedAt,
      outcome: 'failed',
    })
    throw error
  }
}

async function assertCurrentImportBudgetForWrite(
  executor: Pick<SqlServerDatabase, 'query'>,
  expectedBudget: RequirementImportBudget,
  content: unknown,
): Promise<void> {
  const lockedBudget = requirementImportBudgetFromSettings(
    await getApplicationSettingsForUpdate(executor),
  )
  if (
    requirementImportBudgetFingerprint(lockedBudget) !==
    requirementImportBudgetFingerprint(expectedBudget)
  ) {
    throw conflictError('Import preview is stale', {
      reason: 'stale_requirement_import_preview',
    })
  }
  assertWithinImportBudget(content, lockedBudget)
}

function assertWithinImportBudget(
  content: unknown,
  budget: RequirementImportBudget,
): void {
  const [issue] = validateImportContentBudget(content, budget)
  if (!issue) return
  throw validationError('Requirement import exceeds the allowed budget', {
    actual: issue.actual,
    limit: issue.limit,
    path: issue.path,
    reason: issue.code,
  })
}

function importDatabaseGroups<T>(rows: readonly T[]): T[][] {
  const groups: T[][] = []
  for (
    let index = 0;
    index < rows.length;
    index += REQUIREMENT_IMPORT_DATABASE_BATCH_SIZE
  ) {
    groups.push(
      rows.slice(index, index + REQUIREMENT_IMPORT_DATABASE_BATCH_SIZE),
    )
  }
  return groups
}

function createReviewToken(args: {
  budgetFingerprint: string
  destinationId: number
  mode: RequirementsImportMode
  referenceDataFingerprint: string
}) {
  return hashStable({
    budgetFingerprint: args.budgetFingerprint,
    destinationId: args.destinationId,
    mode: args.mode,
    referenceDataFingerprint: args.referenceDataFingerprint,
    schemaVersion: REQUIREMENTS_IMPORT_SCHEMA_VERSION,
  })
}

async function loadImportReferenceData(
  db: SqlServerDatabase,
  options: {
    includeArchivedNormReferences?: boolean
    specificationId?: number
  } = {},
): Promise<ImportReferenceData> {
  const [
    categories,
    types,
    priorityLevels,
    requirementPackages,
    normReferences,
    needsReferences,
  ] = await Promise.all([
    listCategories(db),
    listTypes(db),
    listPriorityLevels(db),
    listRequirementPackages(db),
    listNormReferences(db, {
      includeArchived: options.includeArchivedNormReferences ?? false,
    }),
    options.specificationId == null
      ? Promise.resolve([])
      : listSpecificationNeedsReferences(db, options.specificationId),
  ])

  return {
    categories,
    needsReferences,
    normReferences,
    qualityCharacteristics: types.flatMap(type => type.qualityCharacteristics),
    requirementPackages,
    priorityLevels,
    types,
  }
}

async function loadImportReferenceDataForDestination(
  db: SqlServerDatabase,
  destination: McpImportDestinationRef | McpImportInstructionDestinationRef,
  options: { includeArchivedNormReferences?: boolean } = {},
): Promise<ImportReferenceData> {
  return loadImportReferenceData(db, {
    ...options,
    specificationId:
      destination.kind === 'requirements_specification'
        ? destination.specificationId
        : undefined,
  })
}

function referenceDataFingerprint(referenceData: ImportReferenceData): string {
  return hashStable({
    categories: referenceData.categories.map(item => ({
      id: item.id,
      nameEn: item.nameEn,
      nameSv: item.nameSv,
    })),
    needsReferences: referenceData.needsReferences.map(item => ({
      description: item.description,
      id: item.id,
      text: item.text,
      updatedAt: item.updatedAt,
    })),
    normReferences: referenceData.normReferences.map(item => ({
      id: item.id,
      isArchived: item.isArchived,
      name: item.name,
      normReferenceId: item.normReferenceId,
      updatedAt: item.updatedAt,
    })),
    qualityCharacteristics: referenceData.qualityCharacteristics.map(item => ({
      id: item.id,
      nameEn: item.nameEn,
      nameSv: item.nameSv,
      parentId: item.parentId,
      requirementTypeId: item.requirementTypeId,
    })),
    requirementPackages: referenceData.requirementPackages.map(item => ({
      id: item.id,
      name: item.name,
      purposeAndScope: item.purposeAndScope,
      updatedAt: item.updatedAt,
    })),
    priorityLevels: referenceData.priorityLevels.map(item => ({
      assessmentCriteriaEn: item.assessmentCriteriaEn,
      assessmentCriteriaSv: item.assessmentCriteriaSv,
      code: item.code,
      descriptionEn: item.descriptionEn,
      descriptionSv: item.descriptionSv,
      id: item.id,
      nameEn: item.nameEn,
      nameSv: item.nameSv,
      sortOrder: item.sortOrder,
    })),
    types: referenceData.types.map(item => ({
      id: item.id,
      nameEn: item.nameEn,
      nameSv: item.nameSv,
    })),
  })
}

type ImportPromptLocale = 'en' | 'sv'

function localizedReferenceName(
  item: { nameEn: string; nameSv: string },
  locale: ImportPromptLocale,
) {
  return locale === 'sv' ? item.nameSv : item.nameEn
}

function importPromptCategories(
  referenceData: ImportReferenceData,
  locale: ImportPromptLocale,
) {
  return referenceData.categories.map(item => ({
    id: item.id,
    name: localizedReferenceName(item, locale),
  }))
}

function importPromptQualityCharacteristicsForType(
  type: { qualityCharacteristics: QualityCharacteristicRow[] },
  locale: ImportPromptLocale,
) {
  return type.qualityCharacteristics
    .filter(item => item.parentId != null)
    .map(item => ({
      chapterId: item.chapterId,
      id: item.id,
      name: localizedReferenceName(item, locale),
    }))
}

function importPromptPriorityLevels(
  referenceData: ImportReferenceData,
  locale: ImportPromptLocale,
) {
  const descriptionKey = locale === 'sv' ? 'descriptionSv' : 'descriptionEn'
  const assessmentCriteriaKey =
    locale === 'sv' ? 'assessmentCriteriaSv' : 'assessmentCriteriaEn'
  return referenceData.priorityLevels.map(item => ({
    assessmentCriteria: item[assessmentCriteriaKey],
    code: item.code,
    description: item[descriptionKey],
    id: item.id,
    name: localizedReferenceName(item, locale),
  }))
}

function importPromptTypes(
  referenceData: ImportReferenceData,
  locale: ImportPromptLocale,
) {
  return referenceData.types.map(item => ({
    id: item.id,
    name: localizedReferenceName(item, locale),
    qualityCharacteristics: importPromptQualityCharacteristicsForType(
      item,
      locale,
    ),
  }))
}

/**
 * The reference data object that the import instruction embeds for one
 * destination and locale.
 */
function importPromptReferenceData(
  referenceData: ImportReferenceData,
  locale: ImportPromptLocale,
  destinationKind: RequirementImportDestinationKind,
): Record<string, unknown> {
  return {
    categories: importPromptCategories(referenceData, locale),
    ...(destinationKind === 'requirements_specification'
      ? {
          needsReferences: referenceData.needsReferences.map(item => ({
            description: item.description,
            id: item.id,
            text: item.text,
          })),
        }
      : {}),
    normReferences: referenceData.normReferences.map(item => ({
      issuer: item.issuer,
      name: item.name,
      normReferenceId: item.normReferenceId,
      reference: item.reference,
      type: item.type,
      version: item.version,
    })),
    requirementPackages: referenceData.requirementPackages.map(item => ({
      id: item.id,
      name: item.name,
      purposeAndScope: item.purposeAndScope,
    })),
    priorityLevels: importPromptPriorityLevels(referenceData, locale),
    types: importPromptTypes(referenceData, locale),
  }
}

/**
 * Loads the reference data object for one destination and locale. The import
 * instruction and the reference data file both use it, so they stay equal.
 */
async function loadImportPromptReferenceData(
  db: SqlServerDatabase,
  locale: ImportPromptLocale,
  destination: McpImportInstructionDestinationRef,
): Promise<Record<string, unknown>> {
  return importPromptReferenceData(
    await loadImportReferenceDataForDestination(db, destination),
    locale,
    destination.kind,
  )
}

function warning(
  code: McpImportIssueCode,
  message: string,
  options: { field?: string; originalValue?: string } = {},
): ImportMessage {
  return { code, level: 'warning', message, ...options }
}

function info(
  code: McpImportIssueCode,
  message: string,
  options: { field?: string; originalValue?: string } = {},
): ImportMessage {
  return { code, level: 'info', message, ...options }
}

function error(
  code: McpImportIssueCode,
  message: string,
  options: { field?: string; originalValue?: string } = {},
): ImportMessage {
  return { code, level: 'error', message, ...options }
}

function createNameMatcher<
  T extends { id: number; nameEn: string; nameSv: string },
>(items: T[]) {
  return (name: string | null | undefined): T[] => {
    const normalized = compactText(name)
    if (!normalized) return []
    const target = normalizeName(normalized)
    return items.filter(
      item =>
        normalizeName(item.nameEn) === target ||
        normalizeName(item.nameSv) === target,
    )
  }
}

function createPriorityLevelMatcher(
  items: ImportReferenceData['priorityLevels'],
) {
  return (value: string | null | undefined) => {
    const normalized = compactText(value)
    if (!normalized) return []
    const target = normalizeName(normalized)
    return items.filter(
      item =>
        normalizeName(item.code) === target ||
        normalizeName(item.nameEn) === target ||
        normalizeName(item.nameSv) === target,
    )
  }
}

function resolveScalarReference<T extends { id: number }>(args: {
  field: string
  id: number | null | undefined
  items: T[]
  label: string
  name?: string | null
  nameMatches: (name: string | null | undefined) => T[]
  warnings: ImportMessage[]
}): number | null {
  const validId =
    args.id == null ? null : args.items.find(item => item.id === args.id)
  const name = compactText(args.name)
  const matches = args.nameMatches(name)
  const nameMatch = matches.length === 1 ? matches[0] : null

  if (validId) {
    if (name && nameMatch && nameMatch.id !== validId.id) {
      args.warnings.push(
        warning(
          'import_name_disagrees_with_id',
          `${args.field} name points to another ${args.label}; the numeric ID was used.`,
          { field: args.field, originalValue: name },
        ),
      )
    } else if (name && matches.length !== 1) {
      args.warnings.push(
        warning(
          'import_name_ignored',
          `${args.field} name could not be resolved; the numeric ID was used.`,
          { field: args.field, originalValue: name },
        ),
      )
    }
    return validId.id
  }

  if (args.id != null && nameMatch) {
    args.warnings.push(
      warning(
        'import_invalid_id_name_used',
        `${args.field} ID was not found; the matching name was used.`,
        { field: args.field, originalValue: String(args.id) },
      ),
    )
    return nameMatch.id
  }

  if (args.id != null && !nameMatch) {
    args.warnings.push(
      warning(
        'import_invalid_id_omitted',
        `${args.field} ID was not found and will not be saved.`,
        { field: args.field, originalValue: String(args.id) },
      ),
    )
    return null
  }

  if (!name) return null
  if (nameMatch) return nameMatch.id

  args.warnings.push(
    warning(
      matches.length > 1 ? 'import_name_ambiguous' : 'import_name_unresolved',
      `${args.field} name could not be resolved uniquely and will not be saved.`,
      { field: args.field, originalValue: name },
    ),
  )
  return null
}

function resolvePackageIds(
  row: ImportRequirement,
  referenceData: ImportReferenceData,
  warnings: ImportMessage[],
): number[] {
  const ids: number[] = []
  const validPackages = referenceData.requirementPackages
  const packageById = new Map(validPackages.map(item => [item.id, item]))
  for (const id of row.requirementPackageIds ?? []) {
    if (packageById.has(id)) {
      ids.push(id)
    } else {
      warnings.push(
        warning(
          'import_invalid_requirement_package_id',
          'Requirement package ID was not found and will not be saved.',
          { field: 'requirementPackageIds', originalValue: String(id) },
        ),
      )
    }
  }

  for (const rawName of row.requirementPackageNames ?? []) {
    const name = rawName.trim()
    const matches = validPackages.filter(
      item => normalizeName(item.name) === normalizeName(name),
    )
    if (matches.length === 1) {
      ids.push(matches[0].id)
    } else {
      warnings.push(
        warning(
          matches.length > 1
            ? 'import_requirement_package_name_ambiguous'
            : 'import_requirement_package_name_unresolved',
          'Requirement package name could not be resolved uniquely and will not be saved.',
          { field: 'requirementPackageNames', originalValue: name },
        ),
      )
    }
  }

  const unique = uniqueNumbers(ids)
  if (unique.length !== ids.length) {
    warnings.push(
      warning(
        'import_duplicate_requirement_packages_collapsed',
        'Duplicate requirement package links were collapsed.',
        { field: 'requirementPackageIds' },
      ),
    )
  }
  return unique
}

function hasRequirementPackageInput(row: ImportRequirement): boolean {
  return (
    (row.requirementPackageIds?.length ?? 0) > 0 ||
    (row.requirementPackageNames?.some(name => compactText(name) != null) ??
      false)
  )
}

function hasNeedsReferenceInput(row: ImportRequirement): boolean {
  return (
    row.needsReferenceId != null || compactText(row.needsReferenceKey) != null
  )
}

function previewNeedsReferenceProposals(
  payload: ImportRequirementsPayload,
  referenceData: ImportReferenceData,
  mode: RequirementsImportMode,
): RequirementsImportNeedsReferenceProposalPreview[] {
  if (mode === 'library') return []

  const referencedCounts = new Map<string, number>()
  for (const row of payload.requirements) {
    const key = compactText(row.needsReferenceKey)
    if (!key) continue
    referencedCounts.set(key, (referencedCounts.get(key) ?? 0) + 1)
  }

  const needsReferenceByText = new Map(
    referenceData.needsReferences.map(item => [normalizeName(item.text), item]),
  )

  return (payload.proposedNeedsReferences ?? []).map(proposal => {
    const referencedCount = referencedCounts.get(proposal.key) ?? 0
    const warnings: ImportMessage[] = []
    if (mode === 'specification-local' && referencedCount === 0) {
      warnings.push(
        warning(
          'import_proposed_needs_reference_unused',
          'Proposed needs reference is not used by any imported row.',
          { originalValue: proposal.key },
        ),
      )
    }
    const resolved = needsReferenceByText.get(normalizeName(proposal.text))
    return {
      description: compactText(proposal.description),
      key: proposal.key,
      referencedCount,
      resolvedNeedsReferenceId: resolved?.id ?? null,
      text: proposal.text,
      warnings,
    }
  })
}

function resolveNeedsReferenceId(args: {
  errors: ImportMessage[]
  infos: ImportMessage[]
  mode: RequirementsImportMode
  needsReferenceProposalsByKey: Map<
    string,
    RequirementsImportNeedsReferenceProposalPreview
  >
  referenceData: ImportReferenceData
  row: ImportRequirement
}): number | null {
  const key = compactText(args.row.needsReferenceKey)
  if (args.mode === 'library') {
    if (hasNeedsReferenceInput(args.row)) {
      args.infos.push(
        info(
          'import_needs_references_ignored_for_library',
          'Needs reference fields in the import file are not used for requirements-library import.',
          { field: 'needsReferenceId' },
        ),
      )
    }
    return null
  }

  if (args.row.needsReferenceId != null) {
    if (key != null) {
      args.infos.push(
        info(
          'import_needs_reference_key_ignored_for_id',
          'needsReferenceKey is ignored because needsReferenceId was supplied.',
          { field: 'needsReferenceKey', originalValue: key },
        ),
      )
    }
    const match = args.referenceData.needsReferences.find(
      item => item.id === args.row.needsReferenceId,
    )
    if (match) {
      return match.id
    }
    args.errors.push(
      error(
        'import_needs_reference_id_invalid',
        'needsReferenceId does not belong to the selected requirements specification.',
        {
          field: 'needsReferenceId',
          originalValue: String(args.row.needsReferenceId),
        },
      ),
    )
    return null
  }

  if (key == null) return null

  const proposal = args.needsReferenceProposalsByKey.get(key)
  if (!proposal) {
    args.errors.push(
      error(
        'import_needs_reference_key_missing',
        'needsReferenceKey does not match proposedNeedsReferences.',
        { field: 'needsReferenceKey', originalValue: key },
      ),
    )
    return null
  }

  if (proposal.resolvedNeedsReferenceId != null) {
    return proposal.resolvedNeedsReferenceId
  }

  args.errors.push(
    error(
      'import_needs_reference_unresolved',
      'Proposed needs reference must be linked to an existing needs reference or created before import.',
      { field: 'needsReferenceKey', originalValue: key },
    ),
  )
  return null
}

function resolveNormReferenceIds(
  row: ImportRequirement,
  proposalsByKey: Map<string, RequirementsImportProposalPreview>,
  referenceData: ImportReferenceData,
  warnings: ImportMessage[],
): number[] {
  const ids: number[] = []
  const normRefByBusinessId = new Map(
    referenceData.normReferences.map(item => [item.normReferenceId, item]),
  )

  for (const rawBusinessId of row.normReferenceIds ?? []) {
    const businessId = rawBusinessId.trim()
    const match = normRefByBusinessId.get(businessId)
    if (match && !match.isArchived) {
      ids.push(match.id)
    } else if (match?.isArchived) {
      warnings.push(
        warning(
          'import_norm_reference_archived',
          'Norm reference ID is archived and will not be saved.',
          { field: 'normReferenceIds', originalValue: businessId },
        ),
      )
    } else {
      warnings.push(
        warning(
          'import_norm_reference_unresolved',
          'Norm reference ID was not found and will not be saved.',
          { field: 'normReferenceIds', originalValue: businessId },
        ),
      )
    }
  }

  for (const rawKey of row.proposedNormReferenceKeys ?? []) {
    const key = rawKey.trim()
    const proposal = proposalsByKey.get(key)
    if (!proposal) {
      warnings.push(
        warning(
          'import_proposed_norm_reference_key_missing',
          'Proposed norm reference key was not found and will not be saved.',
          { field: 'proposedNormReferenceKeys', originalValue: key },
        ),
      )
      continue
    }
    if (proposal.resolvedIsArchived) {
      warnings.push(
        warning(
          'import_proposed_norm_reference_archived',
          'Proposed norm reference resolves to an archived norm reference and will not be saved.',
          { field: 'proposedNormReferenceKeys', originalValue: key },
        ),
      )
    } else if (proposal.resolvedNormReferenceDbId != null) {
      const match = referenceData.normReferences.find(
        item => item.id === proposal.resolvedNormReferenceDbId,
      )
      if (match && !match.isArchived) {
        ids.push(proposal.resolvedNormReferenceDbId)
      } else {
        warnings.push(
          warning(
            'import_proposed_norm_reference_archived',
            'Proposed norm reference resolves to an archived norm reference and will not be saved.',
            { field: 'proposedNormReferenceKeys', originalValue: key },
          ),
        )
      }
    } else {
      warnings.push(
        warning(
          'import_proposed_norm_reference_unresolved',
          'Proposed norm reference is unresolved and will not be saved.',
          { field: 'proposedNormReferenceKeys', originalValue: key },
        ),
      )
    }
  }

  const unique = uniqueNumbers(ids)
  if (unique.length !== ids.length) {
    warnings.push(
      warning(
        'import_duplicate_norm_references_collapsed',
        'Duplicate norm reference links were collapsed.',
        { field: 'normReferenceIds' },
      ),
    )
  }
  return unique
}

function previewProposals(
  payload: ImportRequirementsPayload,
  referenceData: ImportReferenceData,
): RequirementsImportProposalPreview[] {
  const referencedCounts = new Map<string, number>()
  for (const row of payload.requirements) {
    const seenInRow = new Set<string>()
    for (const rawKey of row.proposedNormReferenceKeys ?? []) {
      const key = rawKey.trim()
      if (seenInRow.has(key)) continue
      seenInRow.add(key)
      referencedCounts.set(key, (referencedCounts.get(key) ?? 0) + 1)
    }
  }

  const normRefByBusinessId = new Map(
    referenceData.normReferences.map(item => [item.normReferenceId, item]),
  )

  return (payload.proposedNormReferences ?? []).map(proposal => {
    const explicitNormReferenceId = compactText(proposal.normReferenceId)
    const resolutionBusinessId = explicitNormReferenceId ?? proposal.key
    const resolved = normRefByBusinessId.get(resolutionBusinessId)
    const resolvedIsArchived = resolved?.isArchived ?? false
    const referencedCount = referencedCounts.get(proposal.key) ?? 0
    const warnings: ImportMessage[] = []
    if (referencedCount === 0) {
      warnings.push(
        warning(
          'import_proposed_norm_reference_unused',
          'Proposed norm reference is not used by any imported row.',
          { originalValue: proposal.key },
        ),
      )
    }
    if (explicitNormReferenceId && !resolved) {
      warnings.push(
        warning(
          'import_proposed_norm_reference_business_id_unresolved',
          'Proposed norm reference business ID was not found.',
          {
            field: 'proposedNormReferences.normReferenceId',
            originalValue: explicitNormReferenceId,
          },
        ),
      )
    }
    if (resolvedIsArchived) {
      warnings.push(
        warning(
          'import_proposed_norm_reference_archived',
          'Proposed norm reference resolves to an archived norm reference.',
          {
            field: 'proposedNormReferences.normReferenceId',
            originalValue: resolutionBusinessId,
          },
        ),
      )
    }
    return {
      issuer: proposal.issuer,
      key: proposal.key,
      name: proposal.name,
      normReferenceId: explicitNormReferenceId,
      reference: proposal.reference,
      referencedCount,
      resolvedNormReferenceDbId:
        resolved && !resolved.isArchived ? resolved.id : null,
      resolvedIsArchived,
      type: proposal.type,
      uri: compactText(proposal.uri),
      version: compactText(proposal.version),
      warnings,
    }
  })
}

function previewRows(args: {
  locale: 'en' | 'sv'
  mode: RequirementsImportMode
  needsReferenceProposals: RequirementsImportNeedsReferenceProposalPreview[]
  payload: ImportRequirementsPayload
  proposals: RequirementsImportProposalPreview[]
  referenceData: ImportReferenceData
}): RequirementsImportPreviewRow[] {
  const categoryMatches = createNameMatcher(args.referenceData.categories)
  const typeMatches = createNameMatcher(args.referenceData.types)
  const priorityLevelMatches = createPriorityLevelMatcher(
    args.referenceData.priorityLevels,
  )
  const proposalsByKey = new Map(args.proposals.map(item => [item.key, item]))
  const needsReferenceProposalsByKey = new Map(
    args.needsReferenceProposals.map(item => [item.key, item]),
  )

  return args.payload.requirements.map((row, sourceIndex) => {
    const warnings: ImportMessage[] = []
    const errors: ImportMessage[] = []
    const infos: ImportMessage[] = []
    const description = row.description.trim()
    const acceptanceCriteria = compactText(row.acceptanceCriteria)
    const explicitVerifiable = row.verifiable
    const verificationMethod = compactText(row.verificationMethod)
    const verifiable =
      explicitVerifiable == null
        ? verificationMethod != null
        : explicitVerifiable
    if (explicitVerifiable === false && verificationMethod != null) {
      warnings.push(
        warning(
          'import_verification_method_ignored_for_non_verifiable',
          'verificationMethod is ignored because verifiable is false.',
          { field: 'verificationMethod' },
        ),
      )
    }

    const typeId = resolveScalarReference({
      field: 'typeId',
      id: row.typeId,
      items: args.referenceData.types,
      label: 'requirement type',
      name: row.typeName,
      nameMatches: typeMatches,
      warnings,
    })
    const qualityCharacteristicMatches = (
      name: string | null | undefined,
    ): QualityCharacteristicRow[] => {
      const normalized = compactText(name)
      if (!normalized) return []
      const target = normalizeName(normalized)
      const matches = args.referenceData.qualityCharacteristics.filter(
        item =>
          normalizeName(item.nameEn) === target ||
          normalizeName(item.nameSv) === target,
      )
      return typeId == null
        ? matches
        : matches.filter(item => item.requirementTypeId === typeId)
    }

    const requirementPackageIds =
      args.mode === 'library'
        ? resolvePackageIds(row, args.referenceData, warnings)
        : []
    if (
      args.mode === 'specification-local' &&
      hasRequirementPackageInput(row)
    ) {
      infos.push(
        info(
          'import_requirement_packages_ignored_for_specification_local',
          'Requirement packages in the import file are not used for specification-local requirements.',
          { field: 'requirementPackageIds' },
        ),
      )
    }

    const values = {
      acceptanceCriteria,
      categoryId: resolveScalarReference({
        field: 'categoryId',
        id: row.categoryId,
        items: args.referenceData.categories,
        label: 'requirement category',
        name: row.categoryName,
        nameMatches: categoryMatches,
        warnings,
      }),
      description,
      needsReferenceId: resolveNeedsReferenceId({
        errors,
        infos,
        mode: args.mode,
        needsReferenceProposalsByKey,
        referenceData: args.referenceData,
        row,
      }),
      normReferenceIds: resolveNormReferenceIds(
        row,
        proposalsByKey,
        args.referenceData,
        warnings,
      ),
      qualityCharacteristicId: resolveScalarReference({
        field: 'qualityCharacteristicId',
        id: row.qualityCharacteristicId,
        items: args.referenceData.qualityCharacteristics,
        label: 'quality characteristic',
        name: row.qualityCharacteristicName,
        nameMatches: qualityCharacteristicMatches,
        warnings,
      }),
      requirementPackageIds,
      verifiable,
      priorityLevelId: resolveScalarReference({
        field: 'priorityLevelId',
        id: row.priorityLevelId,
        items: args.referenceData.priorityLevels,
        label: 'priority level',
        name: row.priorityLevelCode ?? row.priorityLevelName,
        nameMatches: priorityLevelMatches,
        warnings,
      }),
      typeId,
      verificationMethod: verifiable ? verificationMethod : null,
    }
    const selectedQualityCharacteristic =
      values.qualityCharacteristicId == null
        ? null
        : args.referenceData.qualityCharacteristics.find(
            item => item.id === values.qualityCharacteristicId,
          )
    if (
      values.typeId != null &&
      selectedQualityCharacteristic &&
      selectedQualityCharacteristic.requirementTypeId !== values.typeId
    ) {
      errors.push(
        error(
          'import_quality_characteristic_type_mismatch',
          'qualityCharacteristicId must belong to the selected typeId. Search quality_characteristics filtered by typeId and update the row.',
          {
            field: 'qualityCharacteristicId',
            originalValue: String(values.qualityCharacteristicId),
          },
        ),
      )
    }
    const labels = {
      category: receiptName(
        args.referenceData.categories,
        values.categoryId,
        args.locale,
      ),
      priorityLevel: receiptPriorityName(
        args.referenceData.priorityLevels,
        values.priorityLevelId,
        args.locale,
      ),
      qualityCharacteristic: receiptName(
        args.referenceData.qualityCharacteristics,
        values.qualityCharacteristicId,
        args.locale,
      ),
      type: receiptName(args.referenceData.types, values.typeId, args.locale),
    }
    const selectedPriorityLevel =
      values.priorityLevelId == null
        ? undefined
        : args.referenceData.priorityLevels.find(
            item => item.id === values.priorityLevelId,
          )

    if (values.verifiable && !values.verificationMethod) {
      errors.push(
        error(
          'import_verification_method_required',
          'Verification method is required when verifiable is true.',
          { field: 'verificationMethod' },
        ),
      )
    }

    return {
      errors,
      infos,
      labels,
      proposedNormReferenceKeys: [
        ...new Set(
          (row.proposedNormReferenceKeys ?? []).map(key => key.trim()),
        ),
      ],
      proposedNeedsReferenceKey: compactText(row.needsReferenceKey),
      resolvedPriorityLevel: selectedPriorityLevel
        ? {
            code: selectedPriorityLevel.code,
            color: selectedPriorityLevel.color,
            iconName: selectedPriorityLevel.iconName,
            name:
              args.locale === 'sv'
                ? selectedPriorityLevel.nameSv
                : selectedPriorityLevel.nameEn,
          }
        : undefined,
      reviewRowId: `row-${sourceIndex}`,
      selected: true,
      sourceIndex,
      values,
      warnings,
    }
  })
}

function validateExecuteRows(args: {
  mode: RequirementsImportMode
  referenceData: ImportReferenceData
  rows: ImportReviewRowInput[]
}) {
  const categories = new Set(args.referenceData.categories.map(item => item.id))
  const needsReferences = new Set(
    args.referenceData.needsReferences.map(item => item.id),
  )
  const normReferences = new Set(
    args.referenceData.normReferences.map(item => item.id),
  )
  const priorityLevels = new Set(
    args.referenceData.priorityLevels.map(item => item.id),
  )
  const requirementPackages = new Set(
    args.referenceData.requirementPackages.map(item => item.id),
  )
  const types = new Set(args.referenceData.types.map(item => item.id))
  const qualityCharacteristics = new Map(
    args.referenceData.qualityCharacteristics.map(item => [item.id, item]),
  )

  const assertScalar = (
    field: string,
    id: number | null | undefined,
    knownIds: Set<number>,
  ) => {
    if (id != null && !knownIds.has(id)) {
      throw validationError(
        `${field} references unknown import reference id ${id}`,
      )
    }
  }

  const assertArray = (field: string, ids: number[], knownIds: Set<number>) => {
    for (const id of ids) {
      if (!knownIds.has(id)) {
        throw validationError(
          `${field} references unknown import reference id ${id}`,
        )
      }
    }
  }

  for (const row of args.rows) {
    assertScalar('categoryId', row.categoryId, categories)
    assertScalar('priorityLevelId', row.priorityLevelId, priorityLevels)
    assertScalar('typeId', row.typeId, types)
    assertArray('normReferenceIds', row.normReferenceIds, normReferences)
    if (args.mode === 'specification-local') {
      assertScalar('needsReferenceId', row.needsReferenceId, needsReferences)
    }
    if (args.mode === 'library') {
      assertArray(
        'requirementPackageIds',
        row.requirementPackageIds,
        requirementPackages,
      )
    }

    const qualityCharacteristic =
      row.qualityCharacteristicId == null
        ? null
        : qualityCharacteristics.get(row.qualityCharacteristicId)
    if (row.qualityCharacteristicId != null && !qualityCharacteristic) {
      throw validationError(
        `qualityCharacteristicId references unknown import reference id ${row.qualityCharacteristicId}`,
      )
    }
    if (
      row.typeId != null &&
      qualityCharacteristic &&
      qualityCharacteristic.requirementTypeId !== row.typeId
    ) {
      throw validationError(
        'qualityCharacteristicId must belong to the selected typeId',
      )
    }
    if (row.verifiable && !compactText(row.verificationMethod)) {
      throw validationError(
        'verificationMethod is required when verifiable is true',
      )
    }
  }
}

function previewFromReferenceData(args: {
  budgetFingerprint: string
  destinationId: number
  locale: 'en' | 'sv'
  mode: RequirementsImportMode
  payload: ImportRequirementsPayload
  referenceData: ImportReferenceData
}): RequirementsImportPreview {
  const proposals = previewProposals(args.payload, args.referenceData)
  const needsReferenceProposals = previewNeedsReferenceProposals(
    args.payload,
    args.referenceData,
    args.mode,
  )
  const rows = previewRows({
    locale: args.locale,
    mode: args.mode,
    needsReferenceProposals,
    payload: args.payload,
    proposals,
    referenceData: args.referenceData,
  })
  const proposalWarningCount = proposals.reduce(
    (count, proposal) => count + proposal.warnings.length,
    0,
  )
  const rowWarningCount = rows.reduce(
    (count, row) => count + row.warnings.length,
    0,
  )
  const needsReferenceProposalWarningCount = needsReferenceProposals.reduce(
    (count, proposal) => count + proposal.warnings.length,
    0,
  )
  const errorCount = rows.reduce((count, row) => count + row.errors.length, 0)
  return {
    needsReferenceProposals,
    mode: args.mode,
    previewToken: createReviewToken({
      budgetFingerprint: args.budgetFingerprint,
      destinationId: args.destinationId,
      mode: args.mode,
      referenceDataFingerprint: referenceDataFingerprint(args.referenceData),
    }),
    proposals,
    rows,
    summary: {
      errorCount,
      rowCount: rows.length,
      warningCount:
        proposalWarningCount +
        rowWarningCount +
        needsReferenceProposalWarningCount,
    },
  }
}

async function assertSpecificationExists(
  db: SqlServerDatabase,
  specificationId: number,
): Promise<number> {
  const specification = await getSpecificationById(db, specificationId)
  if (!specification) {
    throw validationError('Specification was not found', {
      reason: 'specification_not_found',
      specificationId,
    })
  }
  return specification.id
}

function receiptName<
  T extends { id: number; nameEn?: string; nameSv?: string; name?: string },
>(
  items: T[],
  id: number | null | undefined,
  locale: 'en' | 'sv',
): string | null {
  if (id == null) return null
  const item = items.find(candidate => candidate.id === id)
  if (!item) return null
  if ('name' in item && item.name) return item.name
  return locale === 'sv' ? (item.nameSv ?? null) : (item.nameEn ?? null)
}

function receiptPriorityName(
  items: ImportReferenceData['priorityLevels'],
  id: number | null | undefined,
  locale: 'en' | 'sv',
): string | null {
  if (id == null) return null
  const item = items.find(candidate => candidate.id === id)
  if (!item) return null
  const name = locale === 'sv' ? item.nameSv : item.nameEn
  return `${item.code} – ${name}`
}

function receiptRowsForInputs(args: {
  created: Array<{ id: number; uniqueId: string }>
  destinationId: number
  inputs: ImportReviewRowInput[]
  locale: 'en' | 'sv'
  mode: RequirementsImportMode
  referenceData: ImportReferenceData
}): RequirementsImportReceiptRow[] {
  if (
    args.created.length !== args.inputs.length ||
    args.created.some(
      row => !Number.isInteger(row.id) || row.id <= 0 || !row.uniqueId,
    )
  ) {
    throw validationError(
      'Import receipt does not identify every created requirement',
      {
        reason: 'invalid_import_receipt',
      },
    )
  }
  const normReferenceById = new Map(
    args.referenceData.normReferences.map(item => [item.id, item]),
  )
  const packageById = new Map(
    args.referenceData.requirementPackages.map(item => [item.id, item]),
  )
  return args.inputs.map((input, index) => {
    const requirementPackageIds =
      args.mode === 'library' ? input.requirementPackageIds : []
    return {
      acceptanceCriteria: compactText(input.acceptanceCriteria),
      categoryId: input.categoryId ?? null,
      categoryName: receiptName(
        args.referenceData.categories,
        input.categoryId,
        args.locale,
      ),
      createdDatabaseId: args.created[index]?.id ?? 0,
      createdVisibleId: args.created[index]?.uniqueId ?? '',
      description: input.description.trim(),
      importMode: args.mode,
      needsReferenceId: input.needsReferenceId ?? null,
      normReferences: input.normReferenceIds
        .map(id => normReferenceById.get(id)?.normReferenceId)
        .filter((value): value is string => Boolean(value)),
      qualityCharacteristicId: input.qualityCharacteristicId ?? null,
      qualityCharacteristicName: receiptName(
        args.referenceData.qualityCharacteristics,
        input.qualityCharacteristicId,
        args.locale,
      ),
      requirementPackageIds,
      requirementPackageNames: requirementPackageIds
        .map(id => packageById.get(id)?.name)
        .filter((value): value is string => Boolean(value)),
      verifiable: input.verifiable,
      priorityLevelId: input.priorityLevelId ?? null,
      priorityLevelName: receiptPriorityName(
        args.referenceData.priorityLevels,
        input.priorityLevelId,
        args.locale,
      ),
      sourceIndex: input.sourceIndex,
      targetAreaId: args.mode === 'library' ? args.destinationId : null,
      targetSpecificationId:
        args.mode === 'specification-local' ? args.destinationId : null,
      typeId: input.typeId ?? null,
      typeName: receiptName(
        args.referenceData.types,
        input.typeId,
        args.locale,
      ),
      verificationMethod: input.verifiable
        ? compactText(input.verificationMethod)
        : null,
    }
  })
}

function toRequirementMutationInput(
  row: ImportReviewRowInput,
  areaId: number,
  actor: { displayName: string; hsaId: string },
): RequirementMutationData {
  return {
    acceptanceCriteria: compactText(row.acceptanceCriteria) ?? undefined,
    createdBy: actor.displayName,
    createdByHsaId: actor.hsaId,
    description: row.description.trim(),
    normReferenceIds: row.normReferenceIds,
    qualityCharacteristicId: row.qualityCharacteristicId ?? undefined,
    requirementAreaId: areaId,
    requirementCategoryId: row.categoryId ?? undefined,
    requirementPackageIds: row.requirementPackageIds,
    requirementTypeId: row.typeId ?? undefined,
    verifiable: row.verifiable,
    priorityLevelId: row.priorityLevelId ?? undefined,
    verificationMethod: row.verifiable
      ? (compactText(row.verificationMethod) ?? null)
      : null,
  }
}

function toLocalRequirementMutationInput(
  row: ImportReviewRowInput,
): SpecificationLocalRequirementMutationInput {
  return {
    acceptanceCriteria: compactText(row.acceptanceCriteria),
    description: row.description.trim(),
    needsReferenceId: row.needsReferenceId ?? null,
    normReferenceIds: row.normReferenceIds,
    qualityCharacteristicId: row.qualityCharacteristicId ?? null,
    requirementCategoryId: row.categoryId ?? null,
    requirementTypeId: row.typeId ?? null,
    verifiable: row.verifiable,
    priorityLevelId: row.priorityLevelId ?? null,
    verificationMethod: row.verifiable
      ? (compactText(row.verificationMethod) ?? null)
      : null,
  }
}

function isAdminActor(context: RequestContext): boolean {
  return context.actor.roles.includes('Admin')
}

function destinationMode(destination: McpImportDestinationRef) {
  return destination.kind === 'requirements_library'
    ? 'library'
    : 'specification-local'
}

function destinationId(destination: McpImportDestinationRef): number {
  return destination.kind === 'requirements_library'
    ? destination.areaId
    : destination.specificationId
}

function destinationKindMatches(
  destination: McpImportDestination,
  kind?: McpImportDestination['kind'],
): boolean {
  return kind == null || destination.kind === kind
}

function areaToDestination(area: RequirementAreaRow): McpImportDestination {
  return {
    areaId: area.id,
    kind: 'requirements_library',
    name: area.name,
    prefix: area.prefix,
  }
}

function specificationToDestination(specification: {
  id: number
  name: string
  specificationCode: string
}): McpImportDestination {
  return {
    kind: 'requirements_specification',
    name: specification.name,
    specificationCode: specification.specificationCode,
    specificationId: specification.id,
  }
}

function compareMcpImportDestinations(
  left: McpImportDestination,
  right: McpImportDestination,
): number {
  const leftKindRank = left.kind === 'requirements_specification' ? 0 : 1
  const rightKindRank = right.kind === 'requirements_specification' ? 0 : 1
  return (
    leftKindRank - rightKindRank ||
    left.name.localeCompare(right.name, 'sv') ||
    ('specificationCode' in left
      ? left.specificationCode
      : left.prefix
    ).localeCompare(
      'specificationCode' in right ? right.specificationCode : right.prefix,
      'sv',
    )
  )
}

async function listMcpImportDestinations(
  db: SqlServerDatabase,
  context: RequestContext,
  kind?: McpImportDestination['kind'],
): Promise<McpImportDestination[]> {
  const actorHsaId = context.actor.hsaId
  const isAdmin = isAdminActor(context)
  const destinations: McpImportDestination[] = []

  if (kind == null || kind === 'requirements_specification') {
    const specifications = await listSpecificationsForActor(db, {
      actorHsaId,
      canReadAll: isAdmin,
    })
    destinations.push(...specifications.map(specificationToDestination))
  }

  if (kind == null || kind === 'requirements_library') {
    const areas = await listAreasActorCanAuthor(db, actorHsaId, isAdmin)
    destinations.push(...areas.map(areaToDestination))
  }

  return destinations
    .filter(destination => destinationKindMatches(destination, kind))
    .sort(compareMcpImportDestinations)
}

function findDestinationMatch(
  destination: McpImportDestination,
  search: string,
): McpSearchMatch | null {
  if (destination.kind === 'requirements_library') {
    return findMcpSearchMatch(
      {
        areaId: destination.areaId,
        kind: destination.kind,
        name: destination.name,
        prefix: destination.prefix,
      },
      search,
    )
  }

  return findMcpSearchMatch(
    {
      kind: destination.kind,
      name: destination.name,
      specificationCode: destination.specificationCode,
      specificationId: destination.specificationId,
    },
    search,
  )
}

async function resolveDestinationSnapshot(
  db: Pick<SqlServerDatabase, 'query'>,
  destination: McpImportDestinationRef,
): Promise<McpImportDestination> {
  if (destination.kind === 'requirements_library') {
    const area = await getAreaById(db as SqlServerDatabase, destination.areaId)
    if (!area) {
      throw notFoundError('Requirement area not found', {
        areaId: destination.areaId,
      })
    }
    return areaToDestination(area)
  }

  const specification = await getSpecificationById(
    db as SqlServerDatabase,
    destination.specificationId,
  )
  if (!specification) {
    throw notFoundError('Requirements specification not found', {
      specificationId: destination.specificationId,
    })
  }
  return specificationToDestination(specification)
}

/** Names the destination in a reference data file's metadata. */
async function referenceDataFileDestination(
  db: SqlServerDatabase,
  destination: McpImportInstructionDestinationRef,
): Promise<RequirementImportReferenceDataFileDestination> {
  if (destination.kind === 'requirements_library') {
    return { kind: destination.kind }
  }
  const snapshot = await resolveDestinationSnapshot(db, destination)
  return {
    kind: destination.kind,
    id: destination.specificationId,
    name: snapshot.name,
  }
}

function destinationRefFromSnapshot(
  destination: McpImportDestination,
): McpImportDestinationRef {
  return destination.kind === 'requirements_library'
    ? { areaId: destination.areaId, kind: destination.kind }
    : {
        kind: destination.kind,
        specificationId: destination.specificationId,
      }
}

async function assertMcpImportDestinationAuthorized(
  authorization: AuthorizationService,
  context: RequestContext,
  destination: McpImportDestinationRef,
): Promise<void> {
  if (destination.kind === 'requirements_library') {
    await authorize(
      authorization,
      {
        areaId: destination.areaId,
        kind: 'manage_requirement',
        operation: 'create',
      },
      context,
    )
    return
  }

  await authorize(
    authorization,
    {
      kind: 'manage_specification_local_requirement',
      operation: 'create',
      specificationId: destination.specificationId,
    },
    context,
  )
}

/**
 * Authorizes reading the import instruction or reference data file for a
 * destination. A requirements specification destination also needs the right
 * to import into that specification.
 *
 * The reference data file reuses the `get_import_instruction` permission on
 * purpose: Spec #1559 requires the same permission as the instruction route.
 */
async function authorizeImportInstructionDestination(
  authorization: AuthorizationService,
  context: RequestContext,
  destination: McpImportInstructionDestinationRef,
): Promise<void> {
  await authorize(authorization, { kind: 'get_import_instruction' }, context)
  if (destination.kind === 'requirements_specification') {
    await assertMcpImportDestinationAuthorized(
      authorization,
      context,
      destination,
    )
  }
}

function createValidationToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url')
  return {
    token,
    tokenHash: hashString(token),
  }
}

function validationTokenHash(token: string): string {
  return hashString(token.trim())
}

function pointerSegment(value: string | number): string {
  return String(value).replaceAll('~', '~0').replaceAll('/', '~1')
}

function jsonPointer(segments: Array<string | number>): string {
  return segments.length === 0
    ? ''
    : `/${segments.map(pointerSegment).join('/')}`
}

function fieldPointer(
  root: 'proposedNeedsReferences' | 'proposedNormReferences' | 'requirements',
  index: number,
  field?: string,
): string {
  const fieldSegments =
    field
      ?.split('.')
      .map(segment => segment.trim())
      .filter(Boolean) ?? []
  return jsonPointer([root, index, ...fieldSegments])
}

function schemaIssuePath(path: readonly (string | number | symbol)[]): string {
  return jsonPointer(path.map(segment => String(segment)))
}

function valueAtSchemaPath(
  input: unknown,
  path: readonly (string | number | symbol)[],
): unknown {
  let current = input
  for (const segment of path) {
    if (typeof segment === 'symbol') return undefined
    if (current == null) return undefined
    if (typeof current !== 'object') return undefined
    current = (current as Record<string | number, unknown>)[segment]
  }
  return current
}

function schemaIssueCode(issue: {
  code: string
  input?: unknown
  message: string
  path: readonly (string | number | symbol)[]
  rootInput?: unknown
}): McpImportIssueCode {
  if (issue.code === 'unrecognized_keys') {
    return 'import_schema_unrecognized_field'
  }
  if (issue.code === 'invalid_value') {
    return 'import_schema_invalid_enum'
  }
  if (issue.code === 'invalid_type') {
    return ('input' in issue
      ? issue.input
      : valueAtSchemaPath(issue.rootInput, issue.path)) === undefined
      ? 'import_schema_missing_required'
      : 'import_schema_invalid_type'
  }
  return 'import_schema_invalid'
}

function schemaIssueToMcpIssue(
  issue: {
    code: string
    input?: unknown
    message: string
    path: readonly (string | number | symbol)[]
  },
  rootInput?: unknown,
): McpImportIssue {
  return {
    code: schemaIssueCode({ ...issue, rootInput }),
    message: issue.message,
    path: schemaIssuePath(issue.path),
    severity: 'error',
  }
}

function messageToMcpIssue(args: {
  message: ImportMessage
  path: string
  severity?: McpImportIssue['severity']
  sourceIndex?: number
}): McpImportIssue {
  const severity =
    args.severity ?? (args.message.level === 'error' ? 'error' : 'warning')
  const details: Record<string, unknown> = {
    level: args.message.level,
  }
  if (args.message.originalValue != null) {
    details.originalValue = args.message.originalValue
  }
  if (args.sourceIndex != null) {
    details.sourceIndex = args.sourceIndex
  }

  return {
    code: assertMcpImportIssueCode(args.message.code),
    details,
    message: args.message.message,
    path: args.path,
    severity,
  }
}

function normReferenceBusinessIds(
  referenceData: ImportReferenceData,
  dbIds: number[],
): string[] {
  const byId = new Map(referenceData.normReferences.map(row => [row.id, row]))
  return dbIds
    .map(id => byId.get(id)?.normReferenceId)
    .filter((value): value is string => Boolean(value))
}

const OMIT_RESOLVED_FIELD_CODES = new Set<McpImportIssueCode>([
  'import_invalid_id_omitted',
  'import_name_ambiguous',
  'import_name_unresolved',
  'import_needs_reference_id_invalid',
  'import_needs_reference_key_missing',
  'import_needs_reference_unresolved',
  'import_quality_characteristic_type_mismatch',
  'import_verification_method_ignored_for_non_verifiable',
])

function hasOmittingIssue(
  row: RequirementsImportPreviewRow,
  field: string,
): boolean {
  return [...row.errors, ...row.warnings, ...row.infos].some(
    issue => issue.field === field && OMIT_RESOLVED_FIELD_CODES.has(issue.code),
  )
}

function resolvedRowFromPreviewRow(
  row: RequirementsImportPreviewRow,
  referenceData: ImportReferenceData,
): McpResolvedImportRow {
  const resolvedRow: McpResolvedImportRow = {
    acceptanceCriteria: row.values.acceptanceCriteria,
    description: row.values.description,
    needsReferenceId:
      !hasOmittingIssue(row, 'needsReferenceId') &&
      !hasOmittingIssue(row, 'needsReferenceKey')
        ? row.values.needsReferenceId
        : null,
    normReferenceIds: normReferenceBusinessIds(
      referenceData,
      row.values.normReferenceIds,
    ),
    requirementPackageIds: row.values.requirementPackageIds,
    verifiable: row.values.verifiable,
  }
  if (!hasOmittingIssue(row, 'categoryId')) {
    resolvedRow.categoryId = row.values.categoryId
  }
  if (!hasOmittingIssue(row, 'priorityLevelId')) {
    resolvedRow.priorityLevelId = row.values.priorityLevelId
  }
  if (!hasOmittingIssue(row, 'qualityCharacteristicId')) {
    resolvedRow.qualityCharacteristicId = row.values.qualityCharacteristicId
  }
  if (!hasOmittingIssue(row, 'typeId')) {
    resolvedRow.typeId = row.values.typeId
  }
  if (
    row.values.verifiable &&
    row.values.verificationMethod != null &&
    !hasOmittingIssue(row, 'verificationMethod')
  ) {
    resolvedRow.verificationMethod = row.values.verificationMethod
  }
  return resolvedRow
}

function proposalReferencedSourceIndexes(
  payload: ImportRequirementsPayload,
  key: string,
): number[] {
  return payload.requirements.flatMap((row, sourceIndex) =>
    (row.proposedNormReferenceKeys ?? [])
      .map(value => value.trim())
      .includes(key)
      ? [sourceIndex]
      : [],
  )
}

function needsReferenceProposalReferencedSourceIndexes(
  payload: ImportRequirementsPayload,
  key: string,
): number[] {
  return payload.requirements.flatMap((row, sourceIndex) =>
    compactText(row.needsReferenceKey) === key ? [sourceIndex] : [],
  )
}

function validationJsonFromPreview(args: {
  budgetFingerprint: string
  payload: ImportRequirementsPayload
  preview: RequirementsImportPreview
  referenceData: ImportReferenceData
}): McpImportValidationSessionJson {
  const rows = args.preview.rows.map(row => {
    const rowIssues = [
      ...row.errors.map(message =>
        messageToMcpIssue({
          message,
          path: fieldPointer('requirements', row.sourceIndex, message.field),
          sourceIndex: row.sourceIndex,
        }),
      ),
      ...row.warnings.map(message =>
        messageToMcpIssue({
          message,
          path: fieldPointer('requirements', row.sourceIndex, message.field),
          sourceIndex: row.sourceIndex,
        }),
      ),
      ...row.infos.map(message =>
        messageToMcpIssue({
          message,
          path: fieldPointer('requirements', row.sourceIndex, message.field),
          severity: 'warning',
          sourceIndex: row.sourceIndex,
        }),
      ),
    ]

    return {
      issues: rowIssues,
      resolvedRow: resolvedRowFromPreviewRow(row, args.referenceData),
      reviewRowId: row.reviewRowId,
      sourceIndex: row.sourceIndex,
    }
  })

  const proposals = args.preview.proposals.map((proposal, proposalIndex) => ({
    issues: proposal.warnings.map(message =>
      messageToMcpIssue({
        message,
        path: fieldPointer(
          'proposedNormReferences',
          proposalIndex,
          message.field,
        ),
      }),
    ),
    key: proposal.key,
    path: fieldPointer('proposedNormReferences', proposalIndex),
    proposalIndex,
    referencedSourceIndexes: proposalReferencedSourceIndexes(
      args.payload,
      proposal.key,
    ),
  }))

  const needsReferenceProposals = args.preview.needsReferenceProposals.map(
    (proposal, proposalIndex) => ({
      issues: proposal.warnings.map(message =>
        messageToMcpIssue({
          message,
          path: fieldPointer(
            'proposedNeedsReferences',
            proposalIndex,
            message.field,
          ),
        }),
      ),
      key: proposal.key,
      path: fieldPointer('proposedNeedsReferences', proposalIndex),
      proposalIndex,
      referencedSourceIndexes: needsReferenceProposalReferencedSourceIndexes(
        args.payload,
        proposal.key,
      ),
      resolvedNeedsReferenceId: proposal.resolvedNeedsReferenceId,
    }),
  )

  return {
    budgetFingerprint: args.budgetFingerprint,
    needsReferenceProposals,
    proposals,
    referenceData: {
      includes: Object.keys(currentReferenceDataIncludes(args.referenceData)),
    },
    rows,
    schemaVersion: 'mcp-requirement-import-validation.v1',
  }
}

function validationIssues(
  validation: McpImportValidationSessionJson,
): McpImportIssue[] {
  return [
    ...validation.rows.flatMap(row => row.issues),
    ...validation.needsReferenceProposals.flatMap(proposal => proposal.issues),
    ...validation.proposals.flatMap(proposal => proposal.issues),
  ].sort((left, right) => left.path.localeCompare(right.path, 'sv'))
}

function issueResponse(issue: McpImportIssue): ManageImportOutput {
  return {
    hasErrors: issue.severity === 'error',
    hasWarnings: issue.severity === 'warning',
    issues: [issue],
  }
}

function errorIssueResponse(issue: Omit<McpImportIssue, 'severity'>) {
  return issueResponse({ ...issue, severity: 'error' })
}

function quotaIssueResponse(
  rejection: RequirementImportValidationSessionQuotaRejection,
): ManageImportOutput {
  return errorIssueResponse({
    code: rejection.code,
    ...(rejection.retryAfterSeconds != null
      ? { details: { retryAfterSeconds: rejection.retryAfterSeconds } }
      : {}),
    message: 'MCP import-validation session quota exceeded.',
    path: '',
  })
}

function currentReferenceDataIncludes(
  referenceData: ImportReferenceData,
): Record<string, number> {
  return {
    categories: referenceData.categories.length,
    needsReferences: referenceData.needsReferences.length,
    normReferences: referenceData.normReferences.length,
    priorityLevels: referenceData.priorityLevels.length,
    qualityCharacteristics: referenceData.qualityCharacteristics.length,
    requirementPackages: referenceData.requirementPackages.length,
    types: referenceData.types.length,
  }
}

function fingerprintPrefix(value: string | null | undefined): string | null {
  return value ? value.slice(0, 16) : null
}

function validationSessionDiagnosticFields(args: {
  creatorPrincipalFingerprint: string
  execution: McpImportExecutionSessionJson
  reason: string
  session: RequirementImportValidationSessionRecord
  validation: McpImportValidationSessionJson
}): Record<string, string | number | boolean | null | undefined> {
  const errorRowCount = args.validation.rows.filter(row =>
    row.issues.some(issue => issue.severity === 'error'),
  ).length
  const warningRowCount = args.validation.rows.filter(row =>
    row.issues.some(issue => issue.severity === 'warning'),
  ).length

  return {
    consumed_row_count: args.execution.importedRows.length,
    created_at: args.session.createdAt,
    destination_fingerprint_prefix: fingerprintPrefix(
      mcpImportValidationDestinationFingerprint(
        args.session.destinationKind as
          | 'requirements_library'
          | 'requirements_specification',
        args.session.destinationId,
      ),
    ),
    error_row_count: errorRowCount,
    expires_at: args.session.expiresAt,
    operation: 'execute',
    outcome: 'failure',
    principal_fingerprint_prefix: fingerprintPrefix(
      args.creatorPrincipalFingerprint,
    ),
    reason: args.reason,
    row_count: args.validation.rows.length,
    warning_row_count: warningRowCount,
  }
}

function parseSessionJson<T>(value: string, label: string): T {
  try {
    return JSON.parse(value) as T
  } catch {
    throw validationError(
      `Stored import validation session ${label} is invalid`,
    )
  }
}

function parseExecutionSession(
  session: RequirementImportValidationSessionRecord,
): McpImportExecutionSessionJson {
  if (!session.executionResultJson) {
    return {
      importedRows: [],
      schemaVersion: 'mcp-requirement-import-execution.v1',
    }
  }
  return parseSessionJson<McpImportExecutionSessionJson>(
    session.executionResultJson,
    'execution result',
  )
}

function persistedImportedRowsByReviewRowId(
  execution: McpImportExecutionSessionJson,
): Map<string, McpImportedSessionRow> {
  return new Map(execution.importedRows.map(row => [row.reviewRowId, row]))
}

function importReviewRowFromValidationRow(
  row: McpValidatedImportRow,
  referenceData: ImportReferenceData,
  mode: RequirementsImportMode,
): ImportReviewRowInput {
  const description = row.resolvedRow.description?.trim()
  if (!description) {
    throw validationError('Invalid import validation state', {
      reason: 'resolved_description_missing',
      reviewRowId: row.reviewRowId,
      sourceIndex: row.sourceIndex,
    })
  }
  const normReferenceByBusinessId = new Map(
    referenceData.normReferences.map(item => [item.normReferenceId, item.id]),
  )
  const normReferenceIds = (row.resolvedRow.normReferenceIds ?? [])
    .map(normReferenceId => normReferenceByBusinessId.get(normReferenceId))
    .filter((value): value is number => Number.isInteger(value))

  return {
    acceptanceCriteria: row.resolvedRow.acceptanceCriteria ?? null,
    categoryId: row.resolvedRow.categoryId ?? null,
    description,
    needsReferenceId:
      mode === 'specification-local'
        ? (row.resolvedRow.needsReferenceId ?? null)
        : null,
    normReferenceIds,
    priorityLevelId: row.resolvedRow.priorityLevelId ?? null,
    qualityCharacteristicId: row.resolvedRow.qualityCharacteristicId ?? null,
    requirementPackageIds:
      mode === 'library' ? (row.resolvedRow.requirementPackageIds ?? []) : [],
    reviewRowId: row.reviewRowId,
    sourceIndex: row.sourceIndex,
    typeId: row.resolvedRow.typeId ?? null,
    verifiable: row.resolvedRow.verifiable ?? false,
    verificationMethod: row.resolvedRow.verificationMethod ?? null,
  }
}

function rowHasBlockingErrors(row: McpValidatedImportRow): boolean {
  return row.issues.some(issue => issue.severity === 'error')
}

function notImportedRowsForValidation(
  rows: McpValidatedImportRow[],
  importedRows: Map<string, McpImportedSessionRow>,
) {
  return rows
    .filter(row => !importedRows.has(row.reviewRowId))
    .filter(row => rowHasBlockingErrors(row))
    .map(row => ({
      issues: row.issues.filter(issue => issue.severity === 'error'),
      reviewRowId: row.reviewRowId,
      sourceIndex: row.sourceIndex,
    }))
}

function sessionNotFoundError() {
  return notFoundError('Validation session not found or expired', {
    reason: 'validation_session_not_found_or_expired',
  })
}

function buildStaleReferenceDataIssue(): McpImportIssue {
  return {
    code: 'import_reference_data_stale',
    message:
      'Reference data changed since validation. Run validate again before executing.',
    path: '',
    severity: 'error',
  }
}

function buildDestinationInvalidIssue(
  destination: McpImportDestinationRef,
): McpImportIssue {
  return {
    code: 'import_destination_invalid',
    details: {
      destinationId: destinationId(destination),
      destinationKind: destination.kind,
    },
    message:
      'Import destination is no longer available for import. Choose a valid destination and run validate again.',
    path: '/destination',
    severity: 'error',
  }
}

function destinationFromSession(
  session: RequirementImportValidationSessionRecord,
): McpImportDestination {
  const destination = parseSessionJson<McpImportDestination>(
    session.destinationSnapshotJson,
    'destination snapshot',
  )
  if (
    destination.kind === 'requirements_library' &&
    session.destinationKind === 'requirements_library' &&
    destination.areaId === session.destinationId
  ) {
    return destination
  }
  if (
    destination.kind === 'requirements_specification' &&
    session.destinationKind === 'requirements_specification' &&
    destination.specificationId === session.destinationId
  ) {
    return destination
  }
  throw validationError(
    'Stored import validation session destination is invalid',
  )
}

async function resolveImportableDestinationSnapshot(
  db: Pick<SqlServerDatabase, 'query'>,
  destination: McpImportDestinationRef,
): Promise<McpImportDestination | McpImportIssue> {
  try {
    return await resolveDestinationSnapshot(db, destination)
  } catch (error) {
    if (isRequirementsServiceError(error) && error.code === 'not_found') {
      return buildDestinationInvalidIssue(destination)
    }
    throw error
  }
}

export function createRequirementsImportWorkflow({
  authorization,
  db,
  logger = createRequirementsLogger(),
  transactionalAuthorizationFactory = () => authorization,
}: ImportWorkflowOptions): RequirementsImportWorkflow {
  const workflow = {
    async manageImport(
      context: RequestContext,
      input: ManageImportInput,
    ): Promise<ManageImportOutput> {
      const attempt = getWriteAttempt()
      await authorize(
        authorization,
        { kind: 'manage_import', operation: input.operation },
        context,
      )

      return withLogging(
        logger,
        { ...context, protectedContent: true },
        'requirements.manage_import',
        { operation: input.operation },
        async (): Promise<ManageImportOutput> => {
          if (input.operation === 'list_destinations') {
            return {
              result: await listMcpImportDestinations(db, context, input.kind),
            }
          }

          if (input.operation === 'search_destinations') {
            const search = input.search.trim()
            if (!search) {
              throw validationError('Search text is required')
            }
            const destinations = await listMcpImportDestinations(
              db,
              context,
              input.kind,
            )
            const matched = destinations
              .flatMap(
                (
                  destination,
                ): Array<
                  McpImportDestinationRow & { match: McpSearchMatch }
                > => {
                  const match = findDestinationMatch(destination, search)
                  return match ? [{ ...destination, match }] : []
                },
              )
              .sort(
                (left, right) =>
                  compareMcpSearchMatches(left.match, right.match) ||
                  compareMcpImportDestinations(left, right),
              )
            return { result: matched }
          }

          const creatorPrincipalFingerprint =
            mcpImportValidationPrincipalFingerprint(
              context.actor.hsaId?.trim() ?? '',
            )

          if (input.operation === 'validate') {
            await purgeExpiredRequirementImportValidationSessions(db).catch(
              () => undefined,
            )
            await assertMcpImportDestinationAuthorized(
              authorization,
              context,
              input.destination,
            )
            attempt?.setTarget({ id: destinationId(input.destination) })
            attempt?.setStage('validation')
            const advisoryRejection =
              await checkRequirementImportValidationSessionQuotaAdvisory(db, {
                creatorPrincipalFingerprint,
                destinationId: destinationId(input.destination),
                destinationKind: input.destination.kind,
                requestedReservedBytes:
                  MCP_IMPORT_VALIDATION_MINIMUM_RESERVED_BYTES,
              })
            if (advisoryRejection) {
              logger.info(
                'requirements.manage_import.validation_session_quota',
                {
                  destination_fingerprint_prefix: fingerprintPrefix(
                    mcpImportValidationDestinationFingerprint(
                      input.destination.kind,
                      destinationId(input.destination),
                    ),
                  ),
                  operation: 'validate',
                  outcome: 'rejected',
                  principal_fingerprint_prefix: fingerprintPrefix(
                    creatorPrincipalFingerprint,
                  ),
                  reason: advisoryRejection.code,
                },
              )
              attempt?.setExpectedRejectionReason('import_quota_rejected')
              return quotaIssueResponse(advisoryRejection)
            }
            const destinationOrIssue =
              await resolveImportableDestinationSnapshot(db, input.destination)
            if ('code' in destinationOrIssue) {
              return issueResponse(destinationOrIssue)
            }
            const destination = destinationOrIssue

            const { budget: effectiveBudget, settings } =
              await loadMcpImportBudget(db, logger, context, 'preflight')
            const submittedPayloadJson = canonicalJson(input.payload)
            const submittedPayloadBytes = Buffer.byteLength(
              submittedPayloadJson,
              'utf8',
            )
            if (submittedPayloadBytes > REQUIREMENT_IMPORT_CONTENT_MAX_BYTES) {
              return errorIssueResponse({
                code: 'import_payload_size_cap_exceeded',
                details: {
                  maxBytes: REQUIREMENT_IMPORT_CONTENT_MAX_BYTES,
                  payloadBytes: submittedPayloadBytes,
                },
                message: 'Import payload exceeds the import content limit.',
                path: '',
              })
            }
            const [budgetIssue] = validateImportContentBudget(
              input.payload,
              effectiveBudget,
            )
            if (budgetIssue) {
              return errorIssueResponse({
                code: budgetIssue.code,
                details: {
                  actual: budgetIssue.actual,
                  limit: budgetIssue.limit,
                },
                message: `Import content exceeds ${budgetIssue.code}.`,
                path: budgetIssue.path,
              })
            }

            const parsed = buildRequirementsImportPayloadSchema(
              effectiveBudget,
            ).safeParse(input.payload)
            if (!parsed.success) {
              const issues = parsed.error.issues.map(issue =>
                schemaIssueToMcpIssue(issue, input.payload),
              )
              return {
                hasErrors: true,
                hasWarnings: false,
                issues,
              }
            }

            const payload = parsed.data
            attempt?.setImportRowCount('submitted', payload.requirements.length)
            return withRequirementImportCapacity(async () => {
              const referenceData = await loadImportReferenceDataForDestination(
                db,
                input.destination,
                {
                  includeArchivedNormReferences: true,
                },
              )
              const budgetFingerprint =
                requirementImportBudgetFingerprint(effectiveBudget)
              const preview = previewFromReferenceData({
                budgetFingerprint,
                destinationId: destinationId(input.destination),
                locale: 'en',
                mode: destinationMode(input.destination),
                payload,
                referenceData,
              })
              attempt?.setImportRowCount('reviewed', preview.summary.rowCount)
              const validation = validationJsonFromPreview({
                budgetFingerprint,
                payload,
                preview,
                referenceData,
              })
              const { token, tokenHash } = createValidationToken()
              const expiresAt = new Date(
                Date.now() + settings.mcpImportValidationTtlMinutes * 60 * 1000,
              )
              const destinationSnapshotJson = canonicalJson(destination)
              const payloadHash = hashString(submittedPayloadJson)
              const storedReferenceDataFingerprint =
                referenceDataFingerprint(referenceData)
              const validationResultJson = canonicalJson(validation)
              const reservedBytes =
                calculateMcpImportValidationSessionReservedBytes({
                  creatorPrincipalFingerprint,
                  destinationKind: input.destination.kind,
                  destinationSnapshotJson,
                  payloadHash,
                  referenceDataFingerprint: storedReferenceDataFingerprint,
                  submittedPayloadJson,
                  tokenHash,
                  validatedRowCount: validation.rows.length,
                  validationResultJson,
                })
              const creation =
                await createRequirementImportValidationSessionAtomically(
                  db,
                  {
                    creatorPrincipalFingerprint,
                    destinationId: destinationId(input.destination),
                    destinationKind: input.destination.kind,
                    destinationSnapshotJson,
                    expiresAt,
                    payloadHash,
                    referenceDataFingerprint: storedReferenceDataFingerprint,
                    reservedBytes,
                    submittedPayloadJson,
                    tokenHash,
                    validationResultJson,
                  },
                  async executor => {
                    const { budget: currentBudget } = await loadMcpImportBudget(
                      executor,
                      logger,
                      context,
                      'admission',
                    )
                    if (
                      budgetFingerprint !==
                      requirementImportBudgetFingerprint(currentBudget)
                    ) {
                      logger.info('requirements.manage_import.budget_stale', {
                        operation: 'validate',
                        request_id: context.requestId,
                      })
                      throw conflictError(
                        'The import budget changed. Run validate again.',
                        {
                          reason: 'import_budget_stale',
                        },
                      )
                    }
                  },
                  attempt,
                )
              if ('rejection' in creation) {
                logger.info(
                  'requirements.manage_import.validation_session_quota',
                  {
                    destination_fingerprint_prefix: fingerprintPrefix(
                      mcpImportValidationDestinationFingerprint(
                        input.destination.kind,
                        destinationId(input.destination),
                      ),
                    ),
                    operation: 'validate',
                    outcome: 'rejected',
                    principal_fingerprint_prefix: fingerprintPrefix(
                      creatorPrincipalFingerprint,
                    ),
                    reason: creation.rejection.code,
                  },
                )
                attempt?.setExpectedRejectionReason('import_quota_rejected')
                return quotaIssueResponse(creation.rejection)
              }
              attempt?.setStage('receipt')
              const { session } = creation
              const issues = validationIssues(validation)

              return {
                expiresAt: session.expiresAt,
                hasErrors: issues.some(issue => issue.severity === 'error'),
                hasWarnings: issues.some(issue => issue.severity === 'warning'),
                issues,
                validationToken: token,
              }
            })
          }

          attempt?.setStage('read')
          const token = input.validationToken.trim()
          if (!token) {
            throw validationError('validationToken is required')
          }
          await purgeExpiredRequirementImportValidationSessions(db).catch(
            () => undefined,
          )
          const tokenHash = validationTokenHash(token)
          const session = await getOwnedRequirementImportValidationSession(
            db,
            tokenHash,
            creatorPrincipalFingerprint,
          )
          if (!session) {
            throw sessionNotFoundError()
          }
          const destination = destinationFromSession(session)
          if (input.operation === 'inspect_validation') {
            await assertMcpImportDestinationAuthorized(
              authorization,
              context,
              destinationRefFromSnapshot(destination),
            )
          }

          if (input.operation === 'inspect_validation') {
            const referenceData = await loadImportReferenceDataForDestination(
              db,
              destinationRefFromSnapshot(destination),
              {
                includeArchivedNormReferences: true,
              },
            )
            const currentFingerprint = referenceDataFingerprint(referenceData)
            const validation = parseSessionJson<McpImportValidationSessionJson>(
              session.validationResultJson,
              'validation result',
            )
            const execution = parseExecutionSession(session)
            const importedByReviewRowId =
              persistedImportedRowsByReviewRowId(execution)
            const submittedPayload =
              parseSessionJson<ImportRequirementsPayload>(
                session.submittedPayloadJson,
                'submitted payload',
              )

            return {
              destination,
              expiresAt: session.expiresAt,
              needsReferenceProposals: validation.needsReferenceProposals,
              payloadHash: session.payloadHash,
              proposals: validation.proposals,
              referenceData: {
                currentFingerprint,
                includes: currentReferenceDataIncludes(referenceData),
                isStale:
                  currentFingerprint !== session.referenceDataFingerprint,
                storedFingerprint: session.referenceDataFingerprint,
              },
              rows: validation.rows.map(row => {
                const imported = importedByReviewRowId.get(row.reviewRowId)
                return {
                  ...row,
                  imported: imported != null,
                  importedAt: imported?.importedAt,
                  kravId: imported?.kravId,
                  localKravId: imported?.localKravId,
                  uniqueId: imported?.uniqueId,
                }
              }),
              submittedPayload,
            }
          }

          attempt?.setOperation(
            importOperations[importDestination(destination.kind)].execute,
          )
          attempt?.setTarget({ id: destinationId(destination) })
          const diagnosticValidation =
            parseSessionJson<McpImportValidationSessionJson>(
              session.validationResultJson,
              'validation result',
            )
          const diagnosticExecution = parseExecutionSession(session)
          try {
            return await withRequirementImportCapacity(() =>
              withSensitiveMutationAudit(context, audit =>
                observedWriteTransaction(
                  db,
                  async (manager, markWriteStarted) => {
                    attempt?.setStage('validation')
                    const { budget: lockedEffectiveBudget } =
                      await loadMcpImportBudget(
                        manager,
                        logger,
                        context,
                        'execution',
                      )
                    const lockedSession =
                      await getOwnedRequirementImportValidationSession(
                        manager,
                        tokenHash,
                        creatorPrincipalFingerprint,
                        { lockForUpdate: true },
                      )
                    if (!lockedSession) {
                      throw sessionNotFoundError()
                    }

                    const lockedDestination =
                      destinationFromSession(lockedSession)
                    attempt?.setStage('authorization')
                    await assertMcpImportDestinationAuthorized(
                      transactionalAuthorizationFactory(manager),
                      context,
                      destinationRefFromSnapshot(lockedDestination),
                    )
                    attempt?.setStage('validation')
                    const validation =
                      parseSessionJson<McpImportValidationSessionJson>(
                        lockedSession.validationResultJson,
                        'validation result',
                      )
                    const execution = parseExecutionSession(lockedSession)
                    if (
                      validation.budgetFingerprint !==
                      requirementImportBudgetFingerprint(lockedEffectiveBudget)
                    ) {
                      logger.info('requirements.manage_import.budget_stale', {
                        operation: 'execute',
                        request_id: context.requestId,
                      })
                      attempt?.setExpectedRejectionReason('import_review_stale')
                      return errorIssueResponse({
                        code: 'import_budget_stale',
                        message:
                          'The import budget changed since validation. Run validate again before executing.',
                        path: '',
                      })
                    }
                    const referenceData =
                      await loadImportReferenceDataForDestination(
                        manager as unknown as SqlServerDatabase,
                        destinationRefFromSnapshot(lockedDestination),
                        {
                          includeArchivedNormReferences: true,
                        },
                      )
                    const currentFingerprint =
                      referenceDataFingerprint(referenceData)
                    if (
                      currentFingerprint !==
                      lockedSession.referenceDataFingerprint
                    ) {
                      logger.error(
                        'requirements.manage_import.validation_session_diagnostic',
                        validationSessionDiagnosticFields({
                          creatorPrincipalFingerprint,
                          execution,
                          reason: 'reference_data_stale',
                          session: lockedSession,
                          validation,
                        }),
                      )
                      attempt?.setExpectedRejectionReason('import_review_stale')
                      return issueResponse(buildStaleReferenceDataIssue())
                    }

                    const currentDestination =
                      await resolveImportableDestinationSnapshot(
                        manager,
                        destinationRefFromSnapshot(lockedDestination),
                      )
                    if ('code' in currentDestination) {
                      logger.error(
                        'requirements.manage_import.validation_session_diagnostic',
                        validationSessionDiagnosticFields({
                          creatorPrincipalFingerprint,
                          execution,
                          reason: 'destination_invalid',
                          session: lockedSession,
                          validation,
                        }),
                      )
                      return issueResponse(currentDestination)
                    }

                    const importedByReviewRowId =
                      persistedImportedRowsByReviewRowId(execution)
                    const mode = destinationMode(
                      destinationRefFromSnapshot(lockedDestination),
                    )
                    const eligibleRows = validation.rows.filter(
                      row =>
                        !importedByReviewRowId.has(row.reviewRowId) &&
                        !rowHasBlockingErrors(row),
                    )
                    const reviewRows = eligibleRows.map(row =>
                      importReviewRowFromValidationRow(
                        row,
                        referenceData,
                        mode,
                      ),
                    )
                    let importedRows: McpImportedSessionRow[] = []

                    attempt?.setImportRowCount('reviewed', reviewRows.length)
                    if (reviewRows.length > 0) {
                      const importedAt = new Date().toISOString()
                      if (lockedDestination.kind === 'requirements_library') {
                        const actor = requireHumanActorSnapshot(context)
                        markWriteStarted()
                        const created = []
                        for (const group of importDatabaseGroups(reviewRows)) {
                          created.push(
                            ...(await createRequirementsBatchWithExecutor(
                              manager,
                              group.map(row =>
                                toRequirementMutationInput(
                                  row,
                                  lockedDestination.areaId,
                                  actor,
                                ),
                              ),
                              {
                                audit: (executor, result) =>
                                  audit(executor, {
                                    action: 'requirement.create',
                                    operation: 'create',
                                    requirementId: result.requirement.id,
                                    requirementUniqueId:
                                      result.requirement.uniqueId,
                                    versionNumber: result.version.versionNumber,
                                  }),
                              },
                            )),
                          )
                        }
                        await audit(manager, {
                          action: 'requirement_import.execute',
                          operation: 'create',
                          requirementCount: created.length,
                          targetRequirementAreaId: lockedDestination.areaId,
                        })
                        importedRows = created.map((result, index) => {
                          const eligibleRow = eligibleRows[index]
                          if (!eligibleRow) {
                            throw validationError(
                              'Invalid import execution state',
                              {
                                index,
                                reason: 'eligible_row_missing',
                              },
                            )
                          }

                          return {
                            importedAt,
                            kravId: result.requirement.uniqueId,
                            reviewRowId: eligibleRow.reviewRowId,
                            sourceIndex: eligibleRow.sourceIndex,
                            uniqueId: result.requirement.uniqueId,
                          }
                        })
                      } else {
                        markWriteStarted()
                        const created = []
                        for (const group of importDatabaseGroups(reviewRows)) {
                          created.push(
                            ...(await createSpecificationLocalRequirementsBatchWithExecutor(
                              manager,
                              lockedDestination.specificationId,
                              group.map(toLocalRequirementMutationInput),
                            )),
                          )
                        }
                        for (const { id: localRequirementId } of created) {
                          await audit(manager, {
                            action: 'specification_local_requirement.create',
                            localRequirementId,
                            operation: 'create',
                            specificationId: lockedDestination.specificationId,
                          })
                        }
                        await audit(manager, {
                          action: 'requirement_import.execute',
                          operation: 'create',
                          requirementCount: created.length,
                          specificationId: lockedDestination.specificationId,
                        })
                        importedRows = created.map((result, index) => {
                          const eligibleRow = eligibleRows[index]
                          if (!eligibleRow) {
                            throw validationError(
                              'Invalid import execution state',
                              {
                                index,
                                reason: 'eligible_row_missing',
                              },
                            )
                          }

                          return {
                            importedAt,
                            localKravId: result.uniqueId,
                            reviewRowId: eligibleRow.reviewRowId,
                            sourceIndex: eligibleRow.sourceIndex,
                            uniqueId: result.uniqueId,
                          }
                        })
                      }
                    }

                    attempt?.setStage('receipt')
                    const nextExecution: McpImportExecutionSessionJson = {
                      importedRows: [
                        ...execution.importedRows,
                        ...importedRows,
                      ],
                      schemaVersion: 'mcp-requirement-import-execution.v1',
                    }
                    if (importedRows.length > 0) {
                      const executionResultJson = canonicalJson(nextExecution)
                      if (
                        Buffer.byteLength(executionResultJson, 'utf16le') >
                        maximumMcpImportExecutionReceiptBytes(
                          validation.rows.length,
                        )
                      ) {
                        throw validationError(
                          'Import execution receipt exceeded its reserved capacity',
                          { reason: 'execution_receipt_reservation_exceeded' },
                        )
                      }
                      await updateRequirementImportValidationSessionExecutionResult(
                        manager,
                        lockedSession.id,
                        executionResultJson,
                        new Date(),
                      )
                    }
                    const nextImportedByReviewRowId =
                      persistedImportedRowsByReviewRowId(nextExecution)
                    const notImportedRows = notImportedRowsForValidation(
                      validation.rows,
                      nextImportedByReviewRowId,
                    )

                    attempt?.setImportRowCount('committed', importedRows.length)
                    return {
                      destination: lockedDestination,
                      importedRows,
                      notImportedRows,
                      summary: {
                        importedCount: importedRows.length,
                        notImportedCount: notImportedRows.length,
                        totalRowCount: validation.rows.length,
                      },
                    }
                  },
                  { attempt, isolation: 'SERIALIZABLE' },
                ),
              ),
            )
          } catch (error) {
            logger.error(
              'requirements.manage_import.validation_session_diagnostic',
              {
                ...validationSessionDiagnosticFields({
                  creatorPrincipalFingerprint,
                  execution: diagnosticExecution,
                  reason: 'execution_failed',
                  session,
                  validation: diagnosticValidation,
                }),
              },
            )
            throw error
          }
        },
      )
    },

    async getImportSchema(
      context: RequestContext,
      input: { locale: 'en' | 'sv' },
    ): Promise<JsonSchema> {
      await authorize(authorization, { kind: 'get_import_schema' }, context)

      const budget = await loadRequirementImportBudget(db)
      return withLogging(
        logger,
        context,
        'requirements.get_import_schema',
        { locale: input.locale },
        async () => buildRequirementsImportJsonSchema(input.locale, budget),
      )
    },

    async getImportInstruction(
      context: RequestContext,
      input: {
        destination: McpImportInstructionDestinationRef
        locale: 'en' | 'sv'
      },
    ): Promise<{ importInstruction: string }> {
      await authorizeImportInstructionDestination(
        authorization,
        context,
        input.destination,
      )

      return withLogging(
        logger,
        context,
        'requirements.get_import_instruction',
        {
          destination_kind: input.destination.kind,
          locale: input.locale,
        },
        async () => ({
          importInstruction: await workflow.buildImportInstruction(
            input.locale,
            input.destination,
          ),
        }),
      )
    },

    async buildImportInstruction(
      locale: 'en' | 'sv',
      destination: McpImportInstructionDestinationRef,
    ) {
      const [referenceData, budget] = await Promise.all([
        loadImportPromptReferenceData(db, locale, destination),
        loadRequirementImportBudget(db),
      ])
      return buildRequirementImportInstruction({
        budget,
        destinationKind: destination.kind,
        locale,
        referenceData,
      })
    },

    async getImportAiRequestTemplate(
      context: RequestContext,
      input: {
        destinationKind: RequirementImportDestinationKind
        locale: 'en' | 'sv'
      },
    ): Promise<{ aiRequestTemplate: string }> {
      // The template reuses the `get_import_instruction` permission on
      // purpose: Spec #1559 requires the same permission as the instruction
      // route. The template has no destination id, so there is no
      // destination check.
      await authorize(
        authorization,
        { kind: 'get_import_instruction' },
        context,
      )

      const budget = await loadRequirementImportBudget(db)
      return withLogging(
        logger,
        context,
        'requirements.get_import_ai_request_template',
        {
          destination_kind: input.destinationKind,
          locale: input.locale,
        },
        async () => ({
          aiRequestTemplate: buildRequirementImportAiRequestTemplate({
            budget,
            destinationKind: input.destinationKind,
            locale: input.locale,
          }),
        }),
      )
    },

    async getImportReferenceDataFile(
      context: RequestContext,
      input: {
        destination: McpImportInstructionDestinationRef
        locale: 'en' | 'sv'
      },
    ): Promise<RequirementImportReferenceDataFile> {
      await authorizeImportInstructionDestination(
        authorization,
        context,
        input.destination,
      )

      return withLogging(
        logger,
        context,
        'requirements.get_import_reference_data',
        {
          destination_kind: input.destination.kind,
          locale: input.locale,
        },
        async () => {
          const [destination, referenceData] = await Promise.all([
            referenceDataFileDestination(db, input.destination),
            loadImportPromptReferenceData(db, input.locale, input.destination),
          ])
          return buildRequirementImportReferenceDataFile({
            destination,
            generatedAt: new Date(),
            locale: input.locale,
            referenceData,
          })
        },
      )
    },

    async executeLibraryImport(
      context: RequestContext,
      input: ImportExecuteBody & { areaId: number },
    ): Promise<RequirementsImportExecuteResult> {
      const attempt = getWriteAttempt()
      attempt?.setStage('authorization')
      await authorize(
        authorization,
        {
          areaId: input.areaId,
          kind: 'manage_requirement',
          operation: 'create',
        },
        context,
      )
      attempt?.setTarget({ id: input.areaId })
      attempt?.setStage('validation')
      const budget = await loadRequirementImportBudget(db)
      assertWithinImportBudget({ rows: input.rows }, budget)
      const rows = [...input.rows].sort(
        (left, right) => left.sourceIndex - right.sourceIndex,
      )
      return withRequirementImportCapacity(() =>
        withSensitiveMutationAudit(context, audit =>
          observedWriteTransaction(
            db,
            async (manager, markWriteStarted) => {
              const referenceData = await loadImportReferenceData(
                manager as unknown as SqlServerDatabase,
              )
              const expectedToken = createReviewToken({
                budgetFingerprint: requirementImportBudgetFingerprint(budget),
                destinationId: input.areaId,
                mode: 'library',
                referenceDataFingerprint:
                  referenceDataFingerprint(referenceData),
              })
              if (expectedToken !== input.previewToken) {
                attempt?.setExpectedRejectionReason('import_review_stale')
                throw conflictError('Import preview is stale', {
                  reason: 'stale_requirement_import_preview',
                })
              }

              validateExecuteRows({ mode: 'library', referenceData, rows })
              const actor = requireHumanActorSnapshot(context)
              await assertCurrentImportBudgetForWrite(manager, budget, { rows })
              attempt?.setImportRowCount('reviewed', rows.length)
              const created = []
              markWriteStarted()
              for (const group of importDatabaseGroups(rows)) {
                created.push(
                  ...(await createRequirementsBatchWithExecutor(
                    manager,
                    group.map(row =>
                      toRequirementMutationInput(row, input.areaId, actor),
                    ),
                    {
                      audit: (executor, result) =>
                        audit(executor, {
                          action: 'requirement.create',
                          operation: 'create',
                          requirementId: result.requirement.id,
                          requirementUniqueId: result.requirement.uniqueId,
                          versionNumber: result.version.versionNumber,
                        }),
                    },
                  )),
                )
              }
              await audit(manager, {
                action: 'requirement_import.execute',
                operation: 'create',
                requirementCount: created.length,
                targetRequirementAreaId: input.areaId,
              })
              attempt?.setStage('receipt')
              const createdRows = receiptRowsForInputs({
                created: created.map(result => ({
                  id: result.requirement.id,
                  uniqueId: result.requirement.uniqueId,
                })),
                destinationId: input.areaId,
                inputs: rows,
                locale: input.locale,
                mode: 'library',
                referenceData,
              })
              attempt?.setImportRowCount('committed', createdRows.length)
              return {
                createdRows,
                mode: 'library' as const,
                summary: { createdCount: createdRows.length },
              }
            },
            { attempt },
          ),
        ),
      )
    },

    async executeSpecificationLocalImport(
      context: RequestContext,
      input: Omit<ImportExecuteBody, 'areaId'> & {
        specificationId: number
        agreementId?: number
      },
    ): Promise<RequirementsImportExecuteResult> {
      const attempt = getWriteAttempt()
      attempt?.setStage('authorization')
      const specificationId = await assertSpecificationExists(
        db,
        input.specificationId,
      )
      await authorize(
        authorization,
        {
          kind: 'manage_specification_local_requirement',
          operation: 'create',
          specificationId,
        },
        context,
      )
      attempt?.setTarget({ id: specificationId })
      attempt?.setStage('validation')
      const budget = await loadRequirementImportBudget(db)
      assertWithinImportBudget({ rows: input.rows }, budget)
      const rows = [...input.rows].sort(
        (left, right) => left.sourceIndex - right.sourceIndex,
      )
      return withRequirementImportCapacity(() =>
        withSensitiveMutationAudit(context, audit =>
          observedWriteTransaction(
            db,
            async (manager, markWriteStarted) => {
              const referenceData = await loadImportReferenceData(
                manager as unknown as SqlServerDatabase,
                {
                  specificationId,
                },
              )
              const expectedToken = createReviewToken({
                budgetFingerprint: requirementImportBudgetFingerprint(budget),
                destinationId: specificationId,
                mode: 'specification-local',
                referenceDataFingerprint:
                  referenceDataFingerprint(referenceData),
              })
              if (expectedToken !== input.previewToken) {
                attempt?.setExpectedRejectionReason('import_review_stale')
                throw conflictError('Import preview is stale', {
                  reason: 'stale_requirement_import_preview',
                })
              }

              validateExecuteRows({
                mode: 'specification-local',
                referenceData,
                rows,
              })
              await assertCurrentImportBudgetForWrite(manager, budget, { rows })
              attempt?.setImportRowCount('reviewed', rows.length)
              const created = []
              markWriteStarted()
              for (const group of importDatabaseGroups(rows)) {
                created.push(
                  ...(await createSpecificationLocalRequirementsBatchWithExecutor(
                    manager,
                    specificationId,
                    group.map(toLocalRequirementMutationInput),
                    {
                      agreementId: input.agreementId,
                      actorHsaId: context.actor.hsaId,
                      batchAudit: async (executor, createdIds) => {
                        for (const localRequirementId of createdIds) {
                          await audit(executor, {
                            action: 'specification_local_requirement.create',
                            localRequirementId,
                            operation: 'create',
                            specificationId,
                          })
                        }
                      },
                    },
                  )),
                )
              }
              await audit(manager, {
                action: 'requirement_import.execute',
                operation: 'create',
                requirementCount: created.length,
                specificationId,
              })
              attempt?.setStage('receipt')
              const createdRows = receiptRowsForInputs({
                created,
                destinationId: specificationId,
                inputs: rows,
                locale: input.locale,
                mode: 'specification-local',
                referenceData,
              })
              attempt?.setImportRowCount('committed', createdRows.length)
              return {
                createdRows,
                mode: 'specification-local' as const,
                summary: { createdCount: createdRows.length },
              }
            },
            { attempt },
          ),
        ),
      )
    },

    async previewLibraryImport(
      context: RequestContext,
      input: {
        areaId: number
        locale: 'en' | 'sv'
        payload: ImportRequirementsPayload
      },
    ): Promise<RequirementsImportPreview> {
      const attempt = getWriteAttempt()
      attempt?.setStage('authorization')
      await authorize(
        authorization,
        {
          areaId: input.areaId,
          kind: 'manage_requirement',
          operation: 'create',
        },
        context,
      )
      attempt?.setTarget({ id: input.areaId })
      attempt?.setStage('validation')
      const budget = await loadRequirementImportBudget(db)
      assertWithinImportBudget(input.payload, budget)
      return withRequirementImportCapacity(async () => {
        const referenceData = await loadImportReferenceData(db)
        const preview = previewFromReferenceData({
          budgetFingerprint: requirementImportBudgetFingerprint(budget),
          destinationId: input.areaId,
          locale: input.locale,
          mode: 'library',
          payload: input.payload,
          referenceData,
        })
        attempt?.setImportRowCount('reviewed', preview.summary.rowCount)
        attempt?.setStage('receipt')
        return preview
      })
    },

    async previewSpecificationLocalImport(
      context: RequestContext,
      input: {
        locale: 'en' | 'sv'
        payload: ImportRequirementsPayload
        specificationId: number
      },
    ): Promise<RequirementsImportPreview> {
      const attempt = getWriteAttempt()
      attempt?.setStage('authorization')
      const specificationId = await assertSpecificationExists(
        db,
        input.specificationId,
      )
      await authorize(
        authorization,
        {
          kind: 'manage_specification_local_requirement',
          operation: 'create',
          specificationId,
        },
        context,
      )
      attempt?.setTarget({ id: specificationId })
      attempt?.setStage('validation')
      const budget = await loadRequirementImportBudget(db)
      assertWithinImportBudget(input.payload, budget)
      return withRequirementImportCapacity(async () => {
        const referenceData = await loadImportReferenceData(db, {
          specificationId,
        })
        const preview = previewFromReferenceData({
          budgetFingerprint: requirementImportBudgetFingerprint(budget),
          destinationId: specificationId,
          locale: input.locale,
          mode: 'specification-local',
          payload: input.payload,
          referenceData,
        })
        attempt?.setImportRowCount('reviewed', preview.summary.rowCount)
        attempt?.setStage('receipt')
        return preview
      })
    },
  }

  return workflow
}
