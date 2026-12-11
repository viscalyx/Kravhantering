import { isHsaId } from '@/lib/auth/hsa-id'
import { normalizedBatchGroups } from '@/lib/dal/batch-groups'
import { validateRequirementTaxonomyReferences } from '@/lib/dal/requirement-reference-validation'
import {
  cleanupUnassignedRequirementResponsibilityPeople,
  upsertRequirementResponsibilityPerson,
} from '@/lib/dal/requirement-responsibility-people'
import type { SqlServerDatabase } from '@/lib/db'
import { specificationTransaction } from '@/lib/observability/specification-write-transaction'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import type { AssignmentActor } from '@/lib/requirements/auth'
import {
  conflictError,
  forbiddenError,
  notFoundError,
  validationError,
} from '@/lib/requirements/errors'
import {
  formatRequirementResponsibilityPersonName,
  type RequirementResponsibilityPersonRecord,
  verifiedPeopleCoverAddedAssignments,
} from '@/lib/requirements/responsibility-person'
import {
  STATUS_DRAFT,
  STATUS_PUBLISHED,
} from '@/lib/requirements/status-constants.mjs'
import {
  DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
  DEVIATED_SPECIFICATION_ITEM_STATUS_ID,
  isSystemSpecificationItemStatusId,
} from '@/lib/specification-item-status-constants'
import { activateDueAgreements } from '@/lib/specifications/agreement-activation'
import { recordAgreementContentOrigin } from '@/lib/specifications/agreement-content-origin'
import {
  agreementDeviationStateSql,
  applicableDeviationSql,
} from '@/lib/specifications/agreement-deviation-state'
import { agreementItemSource } from '@/lib/specifications/agreement-item-source'
import {
  assertApplicationFollowupAllowed,
  assertSpecificationContentEditable,
  assertSpecificationDeletionAllowed,
  retireSpecificationApplications,
  type WorkingRequirementChangeOptions,
} from '@/lib/specifications/agreement-policy'

const DEVIATION_APPROVED = 1
const DEVIATION_REJECTED = 2

export interface SqlExecutor {
  query: <T = unknown[]>(sql: string, parameters?: unknown[]) => Promise<T>
}

type Row = Record<string, unknown>

interface RequirementsSpecificationLinkItem {
  requirementId: number
  requirementVersionId: number
}

export type SpecificationItemKind = 'library' | 'specificationLocal'
export type SpecificationItemRef = `lib:${number}` | `local:${number}`

export interface TraceabilityReportItem {
  areaName: string | null
  deviationCounts: {
    applicable?: number
    approved: number
    pending: number
    rejected: number
    total: number
  }
  itemRef: SpecificationItemRef
  kind: SpecificationItemKind
  needsReference: string | null
  needsReferenceId: number | null
  note: string | null
  priorityLevelCode: string | null
  priorityLevelColor: string | null
  priorityLevelIconName: string | null
  priorityLevelNameEn: string | null
  priorityLevelNameSv: string | null
  specificationItemStatusId: number | null
  specificationItemStatusNameEn: string | null
  specificationItemStatusNameSv: string | null
  statusUpdatedAt: string | null
  uniqueId: string
  verifiable: boolean
  verificationMethod: string | null
  versionNumber: number | null
}

export interface SpecificationNeedsReferenceSummary {
  createdAt: string
  description: string | null
  id: number
  libraryItemCount: number
  linkedItemCount: number
  specificationLocalRequirementCount: number
  text: string
  updatedAt: string
}

interface SpecificationNeedsReferenceMutationInput {
  description?: string | null
  text: string
}

export interface SpecificationLocalRequirementMutationInput {
  acceptanceCriteria?: string | null
  description: string
  needsReferenceId?: number | null
  normReferenceIds?: number[]
  priorityLevelId?: number | null
  qualityCharacteristicId?: number | null
  requirementCategoryId?: number | null
  requirementTypeId?: number | null
  verifiable?: boolean
  verificationMethod?: string | null
}

export interface SpecificationLocalRequirementDetail {
  acceptanceCriteria: string | null
  createdAt: string
  description: string
  id: number
  isSpecificationLocal: true
  itemRef: SpecificationItemRef
  kind: 'specificationLocal'
  needsReference: string | null
  needsReferenceId: number | null
  normReferences: {
    id: number
    name: string
    normReferenceId: string
    uri: string | null
  }[]
  priorityLevel: {
    code: string
    color: string
    iconName: string | null
    id: number
    nameEn: string
    nameSv: string
    sortOrder: number
  } | null
  qualityCharacteristic: { id: number; nameEn: string; nameSv: string } | null
  requirementArea: null
  requirementCategory: { id: number; nameEn: string; nameSv: string } | null
  requirementPackages: {
    id: number
    name: string | null
    purposeAndScope: string | null
  }[]
  requirementType: { id: number; nameEn: string; nameSv: string } | null
  specificationId: number
  specificationItemStatusColor: string | null
  specificationItemStatusDescriptionEn: string | null
  specificationItemStatusDescriptionSv: string | null
  specificationItemStatusIconName: string | null
  specificationItemStatusId: number
  specificationItemStatusNameEn: string | null
  specificationItemStatusNameSv: string | null
  uniqueId: string
  updatedAt: string
  verifiable: boolean
  verificationMethod: string | null
}

interface SpecificationLocalRequirementIdentity {
  id: number
  sequenceNumber: number
  specificationId: number
  uniqueId: string
  verifiable: boolean
  verificationMethod: string | null
}

interface SpecificationLocalRequirementGraduationRow {
  acceptanceCriteria: string | null
  description: string
  id: number
  normReferenceIds: number[]
  priorityLevelId: number | null
  qualityCharacteristicId: number | null
  requirementCategoryId: number | null
  requirementTypeId: number | null
  specificationId: number
  uniqueId: string
  verifiable: boolean
  verificationMethod: string | null
}

export interface GraduatedRequirementResult {
  requirement: {
    id: number
    requirementAreaId: number
    sequenceNumber: number
    uniqueId: string
  }
  sourceLocalRequirement: {
    id: number
    specificationId: number
    uniqueId: string
  }
  version: {
    id: number
    requirementId: number
    statusId: number
    versionNumber: number
  }
}

// ─── Generic value coercion helpers ──────────────────────────────────────────

function toIso(value: unknown): string | null {
  if (value == null) return null
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

function toBool(value: unknown): boolean {
  if (typeof value === 'boolean') return value
  const n = Number(value)
  return Number.isFinite(n) ? n !== 0 : false
}

function toNum(value: unknown): number | null {
  if (value == null) return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function toStr(value: unknown): string | null {
  if (value == null) return null
  return String(value)
}

function requireStr(value: unknown, fieldName: string): string {
  const str = toStr(value)
  if (!str) {
    throw new Error(`Expected non-empty ${fieldName}`)
  }
  return str
}

function normalizeRequiredResponsibleHsaId(value: string): string {
  const hsaId = value.trim()
  if (!isHsaId(hsaId)) {
    throw validationError('Expected a valid responsibleHsaId', {
      reason: 'invalid_responsible_hsa_id',
    })
  }
  return hsaId
}

function uniqueHsaIds(hsaIds: string[] | undefined): string[] {
  return [...new Set((hsaIds ?? []).map(normalizeRequiredResponsibleHsaId))]
}

function normalizeHsaIdForComparison(hsaId: string): string {
  return hsaId.trim().toLowerCase()
}

function displayNameFromResponsibilityPerson(row: Row): string | null {
  const hsaId = toStr(row.responsibleHsaId)
  const givenName = toStr(row.responsibleGivenName)
  if (!hsaId || !givenName) return null
  return formatRequirementResponsibilityPersonName({
    givenName,
    hsaId,
    middleName: toStr(row.responsibleMiddleName),
    surname: toStr(row.responsibleSurname),
  })
}

function buildInClause(startIndex: number, values: number[]): string {
  return values.map((_, index) => `@${startIndex + index}`).join(', ')
}

// ─── Public ref helpers (UNCHANGED) ──────────────────────────────────────────

export function createLibraryItemRef(
  specificationItemId: number,
): SpecificationItemRef {
  return `lib:${specificationItemId}`
}

export function createSpecificationLocalItemRef(
  specificationLocalRequirementId: number,
): SpecificationItemRef {
  return `local:${specificationLocalRequirementId}`
}

export function parseSpecificationItemRef(
  value: string,
):
  | { kind: 'library'; id: number }
  | { kind: 'specificationLocal'; id: number }
  | null {
  const match = /^(lib|local):(\d+)$/.exec(value.trim())
  if (!match) {
    return null
  }

  const id = Number(match[2])
  if (!Number.isInteger(id) || id < 1) {
    return null
  }

  return {
    id,
    kind: match[1] === 'local' ? 'specificationLocal' : 'library',
  }
}

function mapTraceabilityReportRow(
  row: Row,
  kind: SpecificationItemKind,
): TraceabilityReportItem {
  const itemId = Number(row.itemId)
  return {
    areaName: toStr(row.areaName),
    deviationCounts: {
      applicable: Number(row.deviationApplicable) || 0,
      approved: Number(row.deviationApproved) || 0,
      pending: Number(row.deviationPending) || 0,
      rejected: Number(row.deviationRejected) || 0,
      total: Number(row.deviationTotal) || 0,
    },
    itemRef:
      kind === 'library'
        ? createLibraryItemRef(itemId)
        : createSpecificationLocalItemRef(itemId),
    kind,
    needsReference: toStr(row.needsReference),
    needsReferenceId: toNum(row.needsReferenceId),
    note: toStr(row.note),
    verifiable: toBool(row.verifiable),
    priorityLevelCode: toStr(row.priorityLevelCode),
    priorityLevelColor: toStr(row.priorityLevelColor),
    priorityLevelIconName: toStr(row.priorityLevelIconName),
    priorityLevelNameEn: toStr(row.priorityLevelNameEn),
    priorityLevelNameSv: toStr(row.priorityLevelNameSv),
    specificationItemStatusId: toNum(row.specificationItemStatusId),
    specificationItemStatusNameEn: toStr(row.specificationItemStatusNameEn),
    specificationItemStatusNameSv: toStr(row.specificationItemStatusNameSv),
    statusUpdatedAt: toIso(row.statusUpdatedAt),
    uniqueId: String(row.uniqueId ?? ''),
    verificationMethod: toStr(row.verificationMethod),
    versionNumber:
      kind === 'library' && row.versionNumber != null
        ? Number(row.versionNumber)
        : null,
  }
}

export async function listSpecificationTraceabilityItems(
  db: SqlExecutor,
  specificationId: number,
  itemRefs: SpecificationItemRef[],
  agreementId?: number,
): Promise<TraceabilityReportItem[]> {
  const libraryItemIds: number[] = []
  const localRequirementIds: number[] = []

  for (const itemRef of itemRefs) {
    const parsed = parseSpecificationItemRef(itemRef)
    if (!parsed) continue
    if (parsed.kind === 'library') {
      libraryItemIds.push(parsed.id)
    } else {
      localRequirementIds.push(parsed.id)
    }
  }

  const itemsByRef = new Map<SpecificationItemRef, TraceabilityReportItem>()

  if (libraryItemIds.length > 0) {
    const rows = (await db.query(
      `
        SELECT
          specification_item.id AS itemId,
          requirement.unique_id AS uniqueId,
          requirement_area.name AS areaName,
          requirement_version.version_number AS versionNumber,
          requirement_version.is_verifiable AS verifiable,
          requirement_version.verification_method AS verificationMethod,
          priority_level.code AS priorityLevelCode,
          priority_level.color AS priorityLevelColor,
          priority_level.icon_name AS priorityLevelIconName,
          priority_level.name_en AS priorityLevelNameEn,
          priority_level.name_sv AS priorityLevelNameSv,
          specification_item.needs_reference_id AS needsReferenceId,
          specification_item.agreement_needs_reference AS needsReference,
          specification_item.specification_item_status_id AS specificationItemStatusId,
          specification_item_status.name_en AS specificationItemStatusNameEn,
          specification_item_status.name_sv AS specificationItemStatusNameSv,
          specification_item.status_updated_at AS statusUpdatedAt,
          specification_item.note AS note,
          COALESCE(deviation_counts.total, 0) AS deviationTotal,
          COALESCE(deviation_counts.pending, 0) AS deviationPending,
          COALESCE(deviation_counts.approved, 0) AS deviationApproved,
          COALESCE(deviation_counts.applicable, 0) AS deviationApplicable,
          COALESCE(deviation_counts.rejected, 0) AS deviationRejected
        FROM ${agreementItemSource('library', agreementId === undefined ? undefined : `@${3 + libraryItemIds.length}`)} specification_item
        INNER JOIN requirements requirement
          ON requirement.id = specification_item.requirement_id
        INNER JOIN requirement_versions requirement_version
          ON requirement_version.id = specification_item.requirement_version_id
        LEFT JOIN requirement_areas requirement_area
          ON requirement_area.id = requirement.requirement_area_id
        LEFT JOIN priority_levels priority_level
          ON priority_level.id = requirement_version.priority_level_id
        LEFT JOIN specification_needs_references needs_reference
          ON needs_reference.id = specification_item.needs_reference_id
        LEFT JOIN specification_item_statuses specification_item_status
          ON specification_item_status.id = specification_item.specification_item_status_id
        OUTER APPLY (
          SELECT COUNT(*) AS total,
            (SELECT COUNT(*) FROM deviations deviation WHERE deviation.specification_item_id = specification_item.id AND ${agreementDeviationStateSql('library').visible} AND ${agreementDeviationStateSql('library').pending}) AS pending,
            (SELECT COUNT(*) FROM deviations deviation WHERE deviation.specification_item_id = specification_item.id AND ${agreementDeviationStateSql('library').visible} AND ${agreementDeviationStateSql('library').approved}) AS approved,
            (SELECT COUNT(*) FROM deviations deviation WHERE deviation.specification_item_id = specification_item.id AND ${agreementDeviationStateSql('library').visible} AND ${agreementDeviationStateSql('library').applicable}) AS applicable,
            (SELECT COUNT(*) FROM deviations deviation WHERE deviation.specification_item_id = specification_item.id AND ${agreementDeviationStateSql('library').visible} AND ${agreementDeviationStateSql('library').rejected}) AS rejected
          FROM deviations deviation WHERE deviation.specification_item_id = specification_item.id AND ${agreementDeviationStateSql('library').visible}
        ) deviation_counts
        WHERE specification_item.requirements_specification_id = @0
          AND specification_item.id IN (${buildInClause(3, libraryItemIds)})
      `,
      [
        specificationId,
        DEVIATION_APPROVED,
        DEVIATION_REJECTED,
        ...libraryItemIds,
        ...(agreementId === undefined ? [] : [agreementId]),
      ],
    )) as Row[]

    for (const row of rows) {
      const item = mapTraceabilityReportRow(row, 'library')
      itemsByRef.set(item.itemRef, item)
    }
  }

  if (localRequirementIds.length > 0) {
    const rows = (await db.query(
      `
        SELECT
          local_requirement.id AS itemId,
          local_requirement.unique_id AS uniqueId,
          CAST(NULL AS nvarchar(450)) AS areaName,
          local_requirement.is_verifiable AS verifiable,
          local_requirement.verification_method AS verificationMethod,
          priority_level.code AS priorityLevelCode,
          priority_level.color AS priorityLevelColor,
          priority_level.icon_name AS priorityLevelIconName,
          priority_level.name_en AS priorityLevelNameEn,
          priority_level.name_sv AS priorityLevelNameSv,
          local_requirement.needs_reference_id AS needsReferenceId,
          local_requirement.agreement_needs_reference AS needsReference,
          local_requirement.specification_item_status_id AS specificationItemStatusId,
          specification_item_status.name_en AS specificationItemStatusNameEn,
          specification_item_status.name_sv AS specificationItemStatusNameSv,
          local_requirement.status_updated_at AS statusUpdatedAt,
          local_requirement.note AS note,
          COALESCE(deviation_counts.total, 0) AS deviationTotal,
          COALESCE(deviation_counts.pending, 0) AS deviationPending,
          COALESCE(deviation_counts.approved, 0) AS deviationApproved,
          COALESCE(deviation_counts.applicable, 0) AS deviationApplicable,
          COALESCE(deviation_counts.rejected, 0) AS deviationRejected
        FROM ${agreementItemSource('local', agreementId === undefined ? undefined : `@${3 + localRequirementIds.length}`)} local_requirement
        LEFT JOIN priority_levels priority_level
          ON priority_level.id = local_requirement.priority_level_id
        LEFT JOIN specification_needs_references needs_reference
          ON needs_reference.id = local_requirement.needs_reference_id
        LEFT JOIN specification_item_statuses specification_item_status
          ON specification_item_status.id = local_requirement.specification_item_status_id
        OUTER APPLY (
          SELECT COUNT(*) AS total,
            (SELECT COUNT(*) FROM specification_local_requirement_deviations deviation WHERE deviation.specification_local_requirement_id = local_requirement.id AND ${agreementDeviationStateSql('local').visible} AND ${agreementDeviationStateSql('local').pending}) AS pending,
            (SELECT COUNT(*) FROM specification_local_requirement_deviations deviation WHERE deviation.specification_local_requirement_id = local_requirement.id AND ${agreementDeviationStateSql('local').visible} AND ${agreementDeviationStateSql('local').approved}) AS approved,
            (SELECT COUNT(*) FROM specification_local_requirement_deviations deviation WHERE deviation.specification_local_requirement_id = local_requirement.id AND ${agreementDeviationStateSql('local').visible} AND ${agreementDeviationStateSql('local').applicable}) AS applicable,
            (SELECT COUNT(*) FROM specification_local_requirement_deviations deviation WHERE deviation.specification_local_requirement_id = local_requirement.id AND ${agreementDeviationStateSql('local').visible} AND ${agreementDeviationStateSql('local').rejected}) AS rejected
          FROM specification_local_requirement_deviations deviation WHERE deviation.specification_local_requirement_id = local_requirement.id AND ${agreementDeviationStateSql('local').visible}
        ) deviation_counts
        WHERE local_requirement.specification_id = @0
          AND local_requirement.id IN (${buildInClause(3, localRequirementIds)})
      `,
      [
        specificationId,
        DEVIATION_APPROVED,
        DEVIATION_REJECTED,
        ...localRequirementIds,
        ...(agreementId === undefined ? [] : [agreementId]),
      ],
    )) as Row[]

    for (const row of rows) {
      const item = mapTraceabilityReportRow(row, 'specificationLocal')
      itemsByRef.set(item.itemRef, item)
    }
  }

  return itemRefs.flatMap(itemRef => {
    const item = itemsByRef.get(itemRef)
    return item ? [item] : []
  })
}

export function formatSpecificationLocalRequirementUniqueId(
  sequenceNumber: number,
): string {
  return `KRAV${String(sequenceNumber).padStart(4, '0')}`
}

// ─── Specifications ──────────────────────────────────────────────────────────

interface SpecificationSelection {
  parameters: unknown[]
  sql: string
}

function buildSpecificationSelection(options?: {
  actorHsaId: string
}): SpecificationSelection {
  const parameters = options ? [options.actorHsaId] : []
  const where = options
    ? `WHERE specification_record.responsible_hsa_id = @0
        OR EXISTS (
          SELECT 1
          FROM specification_co_authors AS actor_co_author
          WHERE actor_co_author.specification_id = specification_record.id
            AND actor_co_author.hsa_id = @0
        )`
    : ''
  return {
    parameters,
    sql: `
      WITH selected_specifications AS (
        SELECT specification_record.id
        FROM requirements_specifications AS specification_record
        ${where}
      )
    `,
  }
}

async function listSpecificationRows(
  db: SqlServerDatabase,
  selection: SpecificationSelection,
): Promise<Row[]> {
  return (await db.query(
    `
      ${selection.sql}
      SELECT
        specification_record.id AS id,
        specification_record.specification_code AS specificationCode,
        specification_record.name AS name,
        specification_record.specification_governance_object_type_id AS specificationGovernanceObjectTypeId,
        specification_record.specification_implementation_type_id AS specificationImplementationTypeId,
        specification_record.specification_lifecycle_status_id AS specificationLifecycleStatusId,
        specification_record.business_needs_reference AS businessNeedsReference,
        specification_record.responsible_hsa_id AS responsibleHsaId,
        responsible_person.given_name AS responsibleGivenName,
        responsible_person.middle_name AS responsibleMiddleName,
        responsible_person.surname AS responsibleSurname,
        responsible_person.email AS responsibleEmail,
        specification_record.created_at AS createdAt,
        specification_record.updated_at AS updatedAt,
        governance_object_type.name_sv AS governanceObjectTypeNameSv,
        governance_object_type.name_en AS governanceObjectTypeNameEn,
        implementation_type.name_sv AS implementationTypeNameSv,
        implementation_type.name_en AS implementationTypeNameEn,
        lifecycle_status.name_sv AS lifecycleStatusNameSv,
        lifecycle_status.name_en AS lifecycleStatusNameEn,
        (
          SELECT COUNT(*)
          FROM current_requirement_applications AS library_item
          WHERE library_item.requirements_specification_id = specification_record.id
        ) + (
          SELECT COUNT(*)
          FROM current_specification_local_requirements AS local_requirement
          WHERE local_requirement.specification_id = specification_record.id
        ) AS itemCount
      FROM selected_specifications
      INNER JOIN requirements_specifications specification_record
        ON specification_record.id = selected_specifications.id
      LEFT JOIN specification_governance_object_types governance_object_type
        ON governance_object_type.id = specification_record.specification_governance_object_type_id
      LEFT JOIN specification_implementation_types implementation_type
        ON implementation_type.id = specification_record.specification_implementation_type_id
      LEFT JOIN specification_lifecycle_statuses lifecycle_status
        ON lifecycle_status.id = specification_record.specification_lifecycle_status_id
      LEFT JOIN requirement_responsibility_people responsible_person
        ON responsible_person.hsa_id = specification_record.responsible_hsa_id
      ORDER BY specification_record.name ASC, specification_record.id ASC
    `,
    selection.parameters,
  )) as Row[]
}

async function mapSpecificationRows(
  db: SqlServerDatabase,
  specRows: Row[],
  selection: SpecificationSelection,
) {
  const coAuthorHsaIdsBySpecification = new Map<number, string[]>()
  if (specRows.length === 0) {
    return { coAuthorHsaIdsBySpecification, specifications: [] }
  }

  const [libraryAreas, coAuthorRows] = await Promise.all([
    db.query(
      `
          ${selection.sql}
          SELECT
            specification_item.requirements_specification_id AS specificationId,
            requirement_area.id AS areaId,
            requirement_area.name AS areaName
          FROM selected_specifications
          INNER JOIN current_requirement_applications specification_item
            ON specification_item.requirements_specification_id = selected_specifications.id
          INNER JOIN requirements requirement
            ON requirement.id = specification_item.requirement_id
          INNER JOIN requirement_areas requirement_area
            ON requirement_area.id = requirement.requirement_area_id
          GROUP BY specification_item.requirements_specification_id, requirement_area.id, requirement_area.name
          ORDER BY specification_item.requirements_specification_id ASC, requirement_area.name ASC, requirement_area.id ASC
        `,
      selection.parameters,
    ) as Promise<Row[]>,
    db.query(
      `
          ${selection.sql}
          SELECT
            co_author.specification_id AS specificationId,
            co_author.hsa_id AS hsaId
          FROM selected_specifications
          INNER JOIN specification_co_authors AS co_author
            ON co_author.specification_id = selected_specifications.id
          ORDER BY co_author.specification_id ASC, co_author.hsa_id ASC
        `,
      selection.parameters,
    ) as Promise<Row[]>,
  ])

  for (const row of coAuthorRows) {
    const specificationId = Number(row.specificationId)
    const existing = coAuthorHsaIdsBySpecification.get(specificationId) ?? []
    const hsaId = requireStr(row.hsaId, 'hsaId')
    if (!existing.includes(hsaId)) existing.push(hsaId)
    coAuthorHsaIdsBySpecification.set(specificationId, existing)
  }

  const requirementAreasBySpecification = new Map<number, Map<number, string>>()
  for (const row of libraryAreas) {
    const specificationId = Number(row.specificationId)
    const areaId = Number(row.areaId)
    const areaName = String(row.areaName ?? '')
    const existing =
      requirementAreasBySpecification.get(specificationId) ?? new Map()
    existing.set(areaId, areaName)
    requirementAreasBySpecification.set(specificationId, existing)
  }

  const specifications = specRows.map(row => {
    const id = Number(row.id)
    const specificationGovernanceObjectTypeId = toNum(
      row.specificationGovernanceObjectTypeId,
    )
    const specificationImplementationTypeId = toNum(
      row.specificationImplementationTypeId,
    )
    const specificationLifecycleStatusId = toNum(
      row.specificationLifecycleStatusId,
    )

    const requirementAreas = [
      ...(requirementAreasBySpecification.get(id)?.entries() ?? []),
    ]
      .map(([areaId, name]) => ({ id: areaId, name }))
      .sort((left, right) => left.name.localeCompare(right.name, 'sv'))

    return {
      id,
      specificationCode: String(row.specificationCode),
      name: String(row.name),
      specificationGovernanceObjectTypeId,
      specificationImplementationTypeId,
      specificationLifecycleStatusId,
      businessNeedsReference: toStr(row.businessNeedsReference),
      responsibleHsaId: requireStr(row.responsibleHsaId, 'responsibleHsaId'),
      responsibleDisplayName: displayNameFromResponsibilityPerson(row),
      createdAt: toIso(row.createdAt) ?? '',
      updatedAt: toIso(row.updatedAt) ?? '',
      governanceObjectType:
        row.governanceObjectTypeNameSv &&
        specificationGovernanceObjectTypeId != null
          ? {
              id: specificationGovernanceObjectTypeId,
              nameSv: String(row.governanceObjectTypeNameSv),
              nameEn: row.governanceObjectTypeNameEn
                ? String(row.governanceObjectTypeNameEn)
                : '',
            }
          : null,
      implementationType:
        row.implementationTypeNameSv &&
        specificationImplementationTypeId != null
          ? {
              id: specificationImplementationTypeId,
              nameSv: String(row.implementationTypeNameSv),
              nameEn: row.implementationTypeNameEn
                ? String(row.implementationTypeNameEn)
                : '',
            }
          : null,
      lifecycleStatus:
        row.lifecycleStatusNameSv && specificationLifecycleStatusId != null
          ? {
              id: specificationLifecycleStatusId,
              nameSv: String(row.lifecycleStatusNameSv),
              nameEn: row.lifecycleStatusNameEn
                ? String(row.lifecycleStatusNameEn)
                : '',
            }
          : null,
      itemCount: Number(row.itemCount) || 0,
      requirementAreas,
    }
  })
  return { coAuthorHsaIdsBySpecification, specifications }
}

export async function listSpecifications(db: SqlServerDatabase) {
  const selection = buildSpecificationSelection()
  return (
    await mapSpecificationRows(
      db,
      await listSpecificationRows(db, selection),
      selection,
    )
  ).specifications
}

export async function listSpecificationsForActorCatalog(
  db: SqlServerDatabase,
  options: { actorHsaId: string | null; canReadAll: boolean },
) {
  if (options.canReadAll) {
    const selection = buildSpecificationSelection()
    return mapSpecificationRows(
      db,
      await listSpecificationRows(db, selection),
      selection,
    )
  }

  const actorHsaId = options.actorHsaId?.trim()
  if (!actorHsaId) {
    return {
      coAuthorHsaIdsBySpecification: new Map<number, string[]>(),
      specifications: [],
    }
  }

  const selection = buildSpecificationSelection({ actorHsaId })
  return mapSpecificationRows(
    db,
    await listSpecificationRows(db, selection),
    selection,
  )
}

export async function listSpecificationsForActor(
  db: SqlServerDatabase,
  options: { actorHsaId: string | null; canReadAll: boolean },
) {
  return (await listSpecificationsForActorCatalog(db, options)).specifications
}

export interface SpecificationRecord {
  businessNeedsReference: string | null
  createdAt: string
  governanceObjectType: { id: number; nameSv: string; nameEn: string } | null
  id: number
  implementationType: { id: number; nameSv: string; nameEn: string } | null
  lifecycleStatus: { id: number; nameSv: string; nameEn: string } | null
  name: string
  responsibleDisplayName: string | null
  responsibleHsaId: string
  specificationCode: string
  specificationGovernanceObjectTypeId: number | null
  specificationImplementationTypeId: number | null
  specificationLifecycleStatusId: number | null
  updatedAt: string
}

export interface SpecificationCreateData {
  businessNeedsReference?: string | null
  name: string
  responsibleDisplayName?: string | null
  responsibleHsaId: string
  responsiblePerson?: RequirementResponsibilityPersonRecord | null
  specificationCode: string
  specificationGovernanceObjectTypeId?: number | null
  specificationImplementationTypeId?: number | null
  specificationLifecycleStatusId: number
}

export type CreatedSpecificationRecord = Omit<
  SpecificationRecord,
  'governanceObjectType' | 'implementationType' | 'lifecycleStatus'
>

export interface SpecificationUpdateData {
  businessNeedsReference?: string | null
  name?: string
  responsibleDisplayName?: string | null
  responsibleHsaId?: string
  responsiblePerson?: RequirementResponsibilityPersonRecord | null
  specificationCode?: string
  specificationGovernanceObjectTypeId?: number | null
  specificationImplementationTypeId?: number | null
  specificationLifecycleStatusId?: number
}

export interface ResponsibilityPersonSummary {
  displayName: string | null
  email: string | null
  hsaId: string
}

export interface SpecificationForbiddenSummary {
  id: number
  name: string
  responsible: ResponsibilityPersonSummary
  specificationCode: string
}

function mapSpecificationRow(row: Row | undefined): SpecificationRecord | null {
  if (!row) return null
  const specificationGovernanceObjectTypeId = toNum(
    row.specificationGovernanceObjectTypeId,
  )
  const specificationImplementationTypeId = toNum(
    row.specificationImplementationTypeId,
  )
  const specificationLifecycleStatusId = toNum(
    row.specificationLifecycleStatusId,
  )
  return {
    id: Number(row.id),
    specificationCode: String(row.specificationCode),
    name: String(row.name),
    specificationGovernanceObjectTypeId,
    specificationImplementationTypeId,
    specificationLifecycleStatusId,
    businessNeedsReference: toStr(row.businessNeedsReference),
    responsibleHsaId: requireStr(row.responsibleHsaId, 'responsibleHsaId'),
    responsibleDisplayName: displayNameFromResponsibilityPerson(row),
    createdAt: toIso(row.createdAt) ?? '',
    updatedAt: toIso(row.updatedAt) ?? '',
    governanceObjectType:
      row.governanceObjectTypeNameSv &&
      specificationGovernanceObjectTypeId != null
        ? {
            id: specificationGovernanceObjectTypeId,
            nameSv: String(row.governanceObjectTypeNameSv),
            nameEn: row.governanceObjectTypeNameEn
              ? String(row.governanceObjectTypeNameEn)
              : '',
          }
        : null,
    implementationType:
      row.implementationTypeNameSv && specificationImplementationTypeId != null
        ? {
            id: specificationImplementationTypeId,
            nameSv: String(row.implementationTypeNameSv),
            nameEn: row.implementationTypeNameEn
              ? String(row.implementationTypeNameEn)
              : '',
          }
        : null,
    lifecycleStatus:
      row.lifecycleStatusNameSv && specificationLifecycleStatusId != null
        ? {
            id: specificationLifecycleStatusId,
            nameSv: String(row.lifecycleStatusNameSv),
            nameEn: row.lifecycleStatusNameEn
              ? String(row.lifecycleStatusNameEn)
              : '',
          }
        : null,
  }
}

const SPECIFICATION_SELECT_WITH_JOINS = `
  SELECT TOP (1)
    specification_record.id AS id,
    specification_record.specification_code AS specificationCode,
    specification_record.name AS name,
    specification_record.specification_governance_object_type_id AS specificationGovernanceObjectTypeId,
    specification_record.specification_implementation_type_id AS specificationImplementationTypeId,
    specification_record.specification_lifecycle_status_id AS specificationLifecycleStatusId,
    specification_record.business_needs_reference AS businessNeedsReference,
    specification_record.responsible_hsa_id AS responsibleHsaId,
    responsible_person.given_name AS responsibleGivenName,
    responsible_person.middle_name AS responsibleMiddleName,
    responsible_person.surname AS responsibleSurname,
    responsible_person.email AS responsibleEmail,
    specification_record.created_at AS createdAt,
    specification_record.updated_at AS updatedAt,
    governance_object_type.name_sv AS governanceObjectTypeNameSv,
    governance_object_type.name_en AS governanceObjectTypeNameEn,
    implementation_type.name_sv AS implementationTypeNameSv,
    implementation_type.name_en AS implementationTypeNameEn,
    lifecycle_status.name_sv AS lifecycleStatusNameSv,
    lifecycle_status.name_en AS lifecycleStatusNameEn
  FROM requirements_specifications specification_record
  LEFT JOIN specification_governance_object_types governance_object_type
    ON governance_object_type.id = specification_record.specification_governance_object_type_id
  LEFT JOIN specification_implementation_types implementation_type
    ON implementation_type.id = specification_record.specification_implementation_type_id
  LEFT JOIN specification_lifecycle_statuses lifecycle_status
    ON lifecycle_status.id = specification_record.specification_lifecycle_status_id
  LEFT JOIN requirement_responsibility_people responsible_person
    ON responsible_person.hsa_id = specification_record.responsible_hsa_id
`

export async function getSpecificationById(db: SqlServerDatabase, id: number) {
  const rows = (await db.query(
    `${SPECIFICATION_SELECT_WITH_JOINS} WHERE specification_record.id = @0`,
    [id],
  )) as Row[]
  return mapSpecificationRow(rows[0])
}

export async function getSpecificationCodeById(
  db: SqlServerDatabase,
  id: number,
): Promise<string | null> {
  const rows: Array<{ specificationCode: string }> = await db.query(
    'SELECT specification_code AS specificationCode FROM requirements_specifications WHERE id = @0',
    [id],
  )
  return rows[0]?.specificationCode ?? null
}

export async function findSpecificationIdentity(
  db: SqlExecutor,
  specificationId: number,
  expectedCode?: string,
): Promise<{ id: number; matchesExpectedCode?: boolean } | null> {
  // SQL Server applies the same code collation as the specification code lookup.
  const codeMatch =
    expectedCode === undefined
      ? ''
      : ', CASE WHEN specification_code = @1 THEN 1 ELSE 0 END AS matchesExpectedCode'
  const rows: Array<{ id: number; matchesExpectedCode?: number }> =
    await db.query(
      `SELECT TOP (1) id${codeMatch} FROM requirements_specifications WHERE id = @0`,
      expectedCode === undefined
        ? [specificationId]
        : [specificationId, expectedCode],
    )
  const row = rows[0]
  if (!row) return null
  return {
    id: Number(row.id),
    ...(row.matchesExpectedCode === undefined
      ? {}
      : { matchesExpectedCode: row.matchesExpectedCode === 1 }),
  }
}

export async function getSpecificationByCode(
  db: SqlServerDatabase,
  specificationCode: string,
) {
  const rows = (await db.query(
    `${SPECIFICATION_SELECT_WITH_JOINS} WHERE specification_record.specification_code = @0`,
    [specificationCode],
  )) as Row[]
  return mapSpecificationRow(rows[0])
}

function mapSpecificationForbiddenSummaryRow(
  row: Row | undefined,
): SpecificationForbiddenSummary | null {
  if (!row) return null

  return {
    id: Number(row.id),
    name: String(row.name),
    responsible: {
      displayName: displayNameFromResponsibilityPerson(row),
      email: toStr(row.responsibleEmail),
      hsaId: requireStr(row.responsibleHsaId, 'responsibleHsaId'),
    },
    specificationCode: String(row.specificationCode),
  }
}

const SPECIFICATION_FORBIDDEN_SUMMARY_SELECT = `
  SELECT TOP (1)
    specification_record.id AS id,
    specification_record.specification_code AS specificationCode,
    specification_record.name AS name,
    specification_record.responsible_hsa_id AS responsibleHsaId,
    responsible_person.given_name AS responsibleGivenName,
    responsible_person.middle_name AS responsibleMiddleName,
    responsible_person.surname AS responsibleSurname,
    responsible_person.email AS responsibleEmail
  FROM requirements_specifications specification_record
  LEFT JOIN requirement_responsibility_people responsible_person
    ON responsible_person.hsa_id = specification_record.responsible_hsa_id
`

export async function getSpecificationForbiddenSummaryById(
  db: SqlServerDatabase,
  specificationId: number,
): Promise<SpecificationForbiddenSummary | null> {
  const rows = (await db.query(
    `${SPECIFICATION_FORBIDDEN_SUMMARY_SELECT}
      WHERE specification_record.id = @0`,
    [specificationId],
  )) as Row[]
  return mapSpecificationForbiddenSummaryRow(rows[0])
}

export async function getSpecificationForbiddenSummaryByCode(
  db: SqlServerDatabase,
  specificationCode: string,
): Promise<SpecificationForbiddenSummary | null> {
  const rows = (await db.query(
    `${SPECIFICATION_FORBIDDEN_SUMMARY_SELECT}
      WHERE specification_record.specification_code = @0`,
    [specificationCode],
  )) as Row[]
  return mapSpecificationForbiddenSummaryRow(rows[0])
}

export async function listSpecificationCoAuthors(
  db: SqlServerDatabase,
  specificationId: number,
): Promise<ResponsibilityPersonSummary[]> {
  const rows = (await db.query(
    `
      SELECT
        co_author.hsa_id AS hsaId,
        co_author.hsa_id AS responsibleHsaId,
        person.given_name AS responsibleGivenName,
        person.middle_name AS responsibleMiddleName,
        person.surname AS responsibleSurname,
        person.email AS responsibleEmail
      FROM specification_co_authors co_author
      LEFT JOIN requirement_responsibility_people person
        ON person.hsa_id = co_author.hsa_id
      WHERE co_author.specification_id = @0
      ORDER BY person.surname ASC, person.given_name ASC, co_author.hsa_id ASC
    `,
    [specificationId],
  )) as Row[]

  return rows.map(row => ({
    displayName: displayNameFromResponsibilityPerson(row),
    email: toStr(row.responsibleEmail),
    hsaId: requireStr(row.hsaId, 'hsaId'),
  }))
}

export async function listSpecificationCoAuthorHsaIds(
  db: SqlServerDatabase,
  specificationId: number,
): Promise<string[]> {
  const rows = (await db.query(
    `
      SELECT hsa_id AS hsaId
      FROM specification_co_authors
      WHERE specification_id = @0
      ORDER BY hsa_id ASC
    `,
    [specificationId],
  )) as Row[]
  return rows.map(row => requireStr(row.hsaId, 'hsaId'))
}

export async function canAuthorSpecification(
  db: SqlExecutor,
  specificationId: number,
  actorHsaId: string | null,
  isAdmin: boolean,
): Promise<boolean> {
  if (isAdmin) {
    return true
  }

  if (!actorHsaId) {
    return false
  }

  const rows = (await db.query(
    `
      SELECT TOP (1) specification_record.id AS id
      FROM requirements_specifications specification_record
      LEFT JOIN specification_co_authors co_author
        ON co_author.specification_id = specification_record.id
      WHERE specification_record.id = @0
        AND (
          specification_record.responsible_hsa_id = @1
          OR co_author.hsa_id = @1
        )
    `,
    [specificationId, actorHsaId],
  )) as Array<{ id: number }>

  return rows.length > 0
}

export async function canManageSpecificationAssignments(
  db: SqlExecutor,
  specificationId: number,
  actorHsaId: string | null,
  isAdmin: boolean,
): Promise<boolean> {
  if (isAdmin) {
    return true
  }

  if (!actorHsaId) {
    return false
  }

  const rows = (await db.query(
    `
      SELECT TOP (1) id
      FROM requirements_specifications
      WHERE id = @0
        AND responsible_hsa_id = @1
    `,
    [specificationId, actorHsaId],
  )) as Array<{ id: number }>

  return rows.length > 0
}

async function assertSpecificationAssignmentManager(
  executor: SqlExecutor,
  id: number,
  actor: AssignmentActor,
) {
  if (
    !(await canManageSpecificationAssignments(
      executor,
      id,
      actor.hsaId,
      actor.roles.includes('Admin'),
    ))
  ) {
    throw forbiddenError(
      'Missing specification assignment management permission',
      { reason: 'specification_assignment_manager_required' },
    )
  }
}

export async function isSpecificationCodeTaken(
  db: SqlServerDatabase,
  specificationCode: string,
  excludeId?: number,
): Promise<boolean> {
  const rows = (await db.query(
    `SELECT TOP (1) id AS id FROM requirements_specifications WHERE specification_code = @0`,
    [specificationCode],
  )) as Array<{ id: number }>
  if (rows.length === 0) return false
  if (excludeId !== undefined) return Number(rows[0].id) !== excludeId
  return true
}

export async function createSpecification(
  db: SqlServerDatabase,
  data: SpecificationCreateData,
): Promise<CreatedSpecificationRecord> {
  if (data.responsiblePerson) {
    return db.transaction(manager =>
      createSpecificationWithExecutor(manager, data),
    )
  }

  return createSpecificationWithExecutor(db, data)
}

export async function createSpecificationWithExecutor(
  executor: SqlExecutor,
  data: SpecificationCreateData,
): Promise<CreatedSpecificationRecord> {
  const now = new Date()
  const responsibleHsaId = normalizeRequiredResponsibleHsaId(
    data.responsibleHsaId,
  )
  const responsiblePerson = data.responsiblePerson
  if (responsiblePerson) {
    await upsertRequirementResponsibilityPerson(executor, responsiblePerson)
  }

  const rows = (await executor.query(
    `
      INSERT INTO requirements_specifications (
        specification_code,
        name,
        specification_governance_object_type_id,
        specification_implementation_type_id,
        specification_lifecycle_status_id,
        business_needs_reference,
        responsible_hsa_id,
        created_at,
        updated_at
      )
      OUTPUT
        INSERTED.id AS id,
        INSERTED.specification_code AS specificationCode,
        INSERTED.name AS name,
        INSERTED.specification_governance_object_type_id AS specificationGovernanceObjectTypeId,
        INSERTED.specification_implementation_type_id AS specificationImplementationTypeId,
        INSERTED.specification_lifecycle_status_id AS specificationLifecycleStatusId,
        INSERTED.business_needs_reference AS businessNeedsReference,
        INSERTED.responsible_hsa_id AS responsibleHsaId,
        INSERTED.created_at AS createdAt,
        INSERTED.updated_at AS updatedAt
      VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @7)
    `,
    [
      data.specificationCode,
      data.name,
      data.specificationGovernanceObjectTypeId ?? null,
      data.specificationImplementationTypeId ?? null,
      data.specificationLifecycleStatusId,
      data.businessNeedsReference ?? null,
      responsibleHsaId,
      now,
    ],
  )) as Row[]

  const row = rows[0]
  if (!row) {
    throw new Error('Failed to create requirements specification')
  }
  return {
    id: Number(row.id),
    specificationCode: String(row.specificationCode),
    name: String(row.name),
    specificationGovernanceObjectTypeId: toNum(
      row.specificationGovernanceObjectTypeId,
    ),
    specificationImplementationTypeId: toNum(
      row.specificationImplementationTypeId,
    ),
    specificationLifecycleStatusId: toNum(row.specificationLifecycleStatusId),
    businessNeedsReference: toStr(row.businessNeedsReference),
    responsibleHsaId: requireStr(row.responsibleHsaId, 'responsibleHsaId'),
    responsibleDisplayName: responsiblePerson
      ? formatRequirementResponsibilityPersonName(responsiblePerson)
      : null,
    createdAt: toIso(row.createdAt) ?? '',
    updatedAt: toIso(row.updatedAt) ?? '',
  }
}

async function updateSpecificationFields(
  db: SqlExecutor,
  id: number,
  data: {
    specificationCode?: string
    name?: string
    specificationGovernanceObjectTypeId?: number | null
    specificationImplementationTypeId?: number | null
    specificationLifecycleStatusId?: number
    businessNeedsReference?: string | null
    responsibleHsaId?: string
    responsiblePerson?: RequirementResponsibilityPersonRecord | null
  },
) {
  const setClauses: string[] = []
  const params: unknown[] = []

  if ('specificationCode' in data) {
    setClauses.push(`specification_code = @${params.length}`)
    params.push(data.specificationCode)
  }
  if ('name' in data) {
    setClauses.push(`name = @${params.length}`)
    params.push(data.name)
  }
  if ('specificationGovernanceObjectTypeId' in data) {
    setClauses.push(
      `specification_governance_object_type_id = @${params.length}`,
    )
    params.push(data.specificationGovernanceObjectTypeId ?? null)
  }
  if ('specificationImplementationTypeId' in data) {
    setClauses.push(`specification_implementation_type_id = @${params.length}`)
    params.push(data.specificationImplementationTypeId ?? null)
  }
  if ('specificationLifecycleStatusId' in data) {
    setClauses.push(`specification_lifecycle_status_id = @${params.length}`)
    params.push(data.specificationLifecycleStatusId)
  }
  if ('businessNeedsReference' in data) {
    setClauses.push(`business_needs_reference = @${params.length}`)
    params.push(data.businessNeedsReference ?? null)
  }
  if ('responsibleHsaId' in data) {
    const responsibleHsaId = normalizeRequiredResponsibleHsaId(
      data.responsibleHsaId ?? '',
    )
    setClauses.push(`responsible_hsa_id = @${params.length}`)
    params.push(responsibleHsaId)
  }
  setClauses.push(`updated_at = @${params.length}`)
  params.push(new Date())

  const idPlaceholder = `@${params.length}`
  params.push(id)

  const rows = (await db.query(
    `
      UPDATE requirements_specifications
      SET ${setClauses.join(', ')}
      OUTPUT
        INSERTED.id AS id,
        INSERTED.specification_code AS specificationCode,
        INSERTED.name AS name,
        INSERTED.specification_governance_object_type_id AS specificationGovernanceObjectTypeId,
        INSERTED.specification_implementation_type_id AS specificationImplementationTypeId,
        INSERTED.specification_lifecycle_status_id AS specificationLifecycleStatusId,
        INSERTED.business_needs_reference AS businessNeedsReference,
        INSERTED.responsible_hsa_id AS responsibleHsaId,
        INSERTED.created_at AS createdAt,
        INSERTED.updated_at AS updatedAt
      WHERE id = ${idPlaceholder}
    `,
    params,
  )) as Row[]

  const row = rows[0]
  if (!row) return null
  const updatedRows = (await db.query(
    `${SPECIFICATION_SELECT_WITH_JOINS} WHERE specification_record.id = @0`,
    [Number(row.id)],
  )) as Row[]
  return mapSpecificationRow(updatedRows[0])
}

export async function updateSpecification(
  db: SqlServerDatabase,
  id: number,
  data: SpecificationUpdateData,
): Promise<SpecificationRecord | null> {
  if (!('responsibleHsaId' in data)) {
    return updateSpecificationFields(db, id, data)
  }

  return db.transaction(manager =>
    updateSpecificationWithExecutor(manager, id, data),
  )
}

export async function updateSpecificationWithExecutor(
  executor: SqlExecutor,
  id: number,
  data: SpecificationUpdateData,
): Promise<SpecificationRecord | null> {
  if ('responsibleHsaId' in data) {
    const oldRows = (await executor.query(
      `
        SELECT responsible_hsa_id AS responsibleHsaId
        FROM requirements_specifications
        WHERE id = @0
      `,
      [id],
    )) as Array<{ responsibleHsaId: string }>
    const responsiblePerson = data.responsiblePerson
    if (responsiblePerson) {
      await upsertRequirementResponsibilityPerson(executor, responsiblePerson)
    }
    const updated = await updateSpecificationFields(executor, id, data)
    await cleanupUnassignedRequirementResponsibilityPeople(
      executor,
      oldRows.map(row => row.responsibleHsaId),
    )
    return updated
  }

  return updateSpecificationFields(executor, id, data)
}

export async function updateSpecificationResponsible(
  db: SqlServerDatabase,
  id: number,
  data: {
    responsibleHsaId: string
    responsiblePerson?: RequirementResponsibilityPersonRecord | null
  },
  actor: AssignmentActor,
): Promise<SpecificationRecord | null> {
  const transaction = specificationTransaction(db, 'SERIALIZABLE')
  return transaction(async (manager, markWriteStarted) => {
    const responsibleHsaId = normalizeRequiredResponsibleHsaId(
      data.responsibleHsaId,
    )
    const oldRows = (await manager.query(
      `
      SELECT responsible_hsa_id AS responsibleHsaId
      FROM requirements_specifications WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @0
    `,
      [id],
    )) as Array<{ responsibleHsaId: string }>
    if (oldRows.length === 0) return null
    await assertSpecificationAssignmentManager(manager, id, actor)

    const coAuthorRows = (await manager.query(
      `
      SELECT TOP (1) specification_id AS specificationId
      FROM specification_co_authors WITH (UPDLOCK, HOLDLOCK)
      WHERE specification_id = @0
        AND hsa_id = @1
    `,
      [id, responsibleHsaId],
    )) as Array<{ specificationId: number }>
    if (coAuthorRows.length > 0) {
      throw validationError(
        'Specification lead cannot also be specification co-author',
        { reason: 'specification_lead_cannot_be_co_author' },
      )
    }

    markWriteStarted()
    if (data.responsiblePerson) {
      await upsertRequirementResponsibilityPerson(
        manager,
        data.responsiblePerson,
      )
    }
    const updated = await updateSpecificationFields(manager, id, {
      ...data,
      responsibleHsaId,
    })
    await cleanupUnassignedRequirementResponsibilityPeople(
      manager,
      oldRows.map(row => row.responsibleHsaId),
    )
    return updated
  })
}

async function insertSpecificationCoAuthors(
  db: SqlExecutor,
  specificationId: number,
  coAuthorHsaIds: string[],
  createdBy: { displayName: string | null; hsaId: string | null } | undefined,
  createdAt = new Date(),
): Promise<void> {
  for (const hsaId of coAuthorHsaIds) {
    await db.query(
      `
        INSERT INTO specification_co_authors (
          specification_id,
          hsa_id,
          created_at,
          created_by_hsa_id,
          created_by_display_name
        )
        SELECT @0, @1, @2, @3, @4
        WHERE NOT EXISTS (
          SELECT 1
          FROM specification_co_authors
          WHERE specification_id = @0
            AND hsa_id = @1
        )
      `,
      [
        specificationId,
        hsaId,
        createdAt,
        createdBy?.hsaId ?? null,
        createdBy?.displayName ?? null,
      ],
    )
  }
}

async function syncSpecificationCoAuthors(
  db: SqlExecutor,
  specificationId: number,
  nextHsaIds: string[],
  changedBy: { displayName: string | null; hsaId: string | null } | undefined,
  coAuthorPeople: RequirementResponsibilityPersonRecord[],
): Promise<string[]> {
  const existingRows = (await db.query(
    `
      SELECT hsa_id AS hsaId
      FROM specification_co_authors
      WHERE specification_id = @0
    `,
    [specificationId],
  )) as Array<{ hsaId: string }>
  const existingIds = existingRows.map(row => row.hsaId)
  const nextIdSet = new Set(nextHsaIds)
  const existingIdSet = new Set(existingIds)
  const removedIds = existingIds.filter(hsaId => !nextIdSet.has(hsaId))
  const addedIds = nextHsaIds.filter(hsaId => !existingIdSet.has(hsaId))

  if (!verifiedPeopleCoverAddedAssignments(addedIds, coAuthorPeople)) {
    throw validationError(
      'Verification evidence is required for every added specification co-author',
      { reason: 'requirement_responsibility_person_evidence_required' },
    )
  }

  if (removedIds.length > 0) {
    const placeholders = removedIds
      .map((_, index) => `@${index + 1}`)
      .join(', ')
    await db.query(
      `
        DELETE FROM specification_co_authors
        WHERE specification_id = @0
          AND hsa_id IN (${placeholders})
      `,
      [specificationId, ...removedIds],
    )
  }

  await insertSpecificationCoAuthors(db, specificationId, addedIds, changedBy)

  return removedIds
}

export async function replaceSpecificationCoAuthors(
  db: SqlServerDatabase,
  specificationId: number,
  data: {
    changedBy?: { displayName: string | null; hsaId: string | null }
    coAuthorHsaIds: string[]
    coAuthorPeople?: RequirementResponsibilityPersonRecord[]
  },
  actor: AssignmentActor,
): Promise<{ coAuthorHsaIds: string[]; specificationId: number } | undefined> {
  const transaction = specificationTransaction(db, 'SERIALIZABLE')
  return transaction(async (manager, markWriteStarted) => {
    const specificationRows = (await manager.query(
      `
      SELECT responsible_hsa_id AS responsibleHsaId
      FROM requirements_specifications WITH (UPDLOCK, HOLDLOCK)
      WHERE id = @0
    `,
      [specificationId],
    )) as Array<{ responsibleHsaId: string }>
    const specification = specificationRows[0]
    if (!specification) return undefined
    await assertSpecificationAssignmentManager(manager, specificationId, actor)

    const coAuthorHsaIds = uniqueHsaIds(data.coAuthorHsaIds)
    const normalizedResponsibleHsaId = normalizeHsaIdForComparison(
      specification.responsibleHsaId,
    )
    const normalizedCoAuthorHsaIds = coAuthorHsaIds.map(
      normalizeHsaIdForComparison,
    )
    if (normalizedCoAuthorHsaIds.includes(normalizedResponsibleHsaId)) {
      throw validationError(
        'Specification lead cannot also be specification co-author',
        { reason: 'specification_lead_cannot_be_co_author' },
      )
    }

    markWriteStarted()
    const coAuthorHsaIdSet = new Set(normalizedCoAuthorHsaIds)
    for (const coAuthorPerson of data.coAuthorPeople ?? []) {
      if (
        !coAuthorHsaIdSet.has(normalizeHsaIdForComparison(coAuthorPerson.hsaId))
      ) {
        throw validationError(
          'Specification co-author person must match a co-author HSA-id',
          { reason: 'co_author_person_hsa_id_mismatch' },
        )
      }
      await upsertRequirementResponsibilityPerson(manager, coAuthorPerson)
    }
    const removedHsaIds = await syncSpecificationCoAuthors(
      manager,
      specificationId,
      coAuthorHsaIds,
      data.changedBy,
      data.coAuthorPeople ?? [],
    )
    await cleanupUnassignedRequirementResponsibilityPeople(
      manager,
      removedHsaIds,
    )
    return { coAuthorHsaIds, specificationId }
  })
}

export async function deleteSpecification(
  db: SqlServerDatabase,
  id: number,
): Promise<void> {
  await db.transaction(manager => deleteSpecificationWithExecutor(manager, id))
}

export async function deleteSpecificationWithExecutor(
  executor: SqlExecutor,
  id: number,
): Promise<void> {
  await assertSpecificationDeletionAllowed(executor, id)
  await executor.query(
    'DELETE FROM specification_deviation_endings WHERE specification_id = @0',
    [id],
  )
  await executor.query(
    `DELETE FROM specification_agreement_items WHERE specification_agreement_id IN
    (SELECT id FROM specification_agreements WHERE specification_id = @0);
    DELETE FROM specification_agreements WHERE specification_id = @0`,
    [id],
  )
  const assignmentRows = (await executor.query(
    `
        SELECT responsible_hsa_id AS hsaId
        FROM requirements_specifications
        WHERE id = @0 AND responsible_hsa_id IS NOT NULL
        UNION
        SELECT hsa_id AS hsaId
        FROM specification_co_authors
        WHERE specification_id = @0
      `,
    [id],
  )) as Array<{ hsaId: string }>
  await executor.query(
    `DELETE FROM specification_local_requirements WHERE specification_id = @0`,
    [id],
  )
  await executor.query(
    `DELETE FROM requirements_specification_items WHERE requirements_specification_id = @0`,
    [id],
  )
  await executor.query(
    `DELETE FROM specification_needs_references WHERE specification_id = @0`,
    [id],
  )
  await executor.query(
    `DELETE FROM requirements_specifications WHERE id = @0`,
    [id],
  )
  await cleanupUnassignedRequirementResponsibilityPeople(
    executor,
    assignmentRows.map(row => row.hsaId),
  )
}

// ─── Published version lookup ────────────────────────────────────────────────

export async function getPublishedVersionIdForRequirement(
  db: SqlExecutor,
  requirementId: number,
): Promise<number | null> {
  const rows = (await db.query(
    `
      SELECT TOP (1) requirement_version.id AS id
      FROM requirement_versions requirement_version
      WHERE requirement_version.requirement_id = @0
        AND requirement_version.requirement_status_id = @1
      ORDER BY requirement_version.version_number DESC
    `,
    [requirementId, STATUS_PUBLISHED],
  )) as Array<{ id: number }>

  return rows[0] ? Number(rows[0].id) : null
}

async function resolveRequirementsSpecificationLinkItems(
  db: SqlExecutor,
  requirementIds: number[],
): Promise<RequirementsSpecificationLinkItem[]> {
  const items: RequirementsSpecificationLinkItem[] = []

  for (const requirementId of requirementIds) {
    const requirementVersionId = await getPublishedVersionIdForRequirement(
      db,
      requirementId,
    )
    if (requirementVersionId == null) {
      throw validationError(
        `Requirement ${requirementId} has no published version and cannot be added to a specification`,
        {
          httpStatus: 422,
          requirementId,
          reason: 'missing_published_version',
        },
      )
    }
    items.push({ requirementId, requirementVersionId })
  }

  return items
}

// ─── Specification needs references ────────────────────────────────────────────────

export async function listSpecificationNeedsReferences(
  db: SqlServerDatabase,
  specificationId: number,
): Promise<SpecificationNeedsReferenceSummary[]> {
  const rows = (await db.query(
    `
      SELECT
        needs_reference.id AS id,
        needs_reference.text AS text,
        needs_reference.description AS description,
        needs_reference.created_at AS createdAt,
        needs_reference.updated_at AS updatedAt,
        (
          SELECT COUNT(*)
          FROM current_requirement_applications specification_item
          WHERE specification_item.requirements_specification_id = @0
            AND specification_item.needs_reference_id = needs_reference.id
        ) AS libraryItemCount,
        (
          SELECT COUNT(*)
          FROM current_specification_local_requirements local_requirement
          WHERE local_requirement.specification_id = @0
            AND local_requirement.needs_reference_id = needs_reference.id
        ) AS specificationLocalRequirementCount
      FROM specification_needs_references needs_reference
      WHERE needs_reference.specification_id = @0
      ORDER BY needs_reference.text
    `,
    [specificationId],
  )) as Row[]
  return rows.map(mapSpecificationNeedsReferenceRow)
}

export async function findSpecificationNeedsReferenceIdentity(
  db: SqlExecutor,
  specificationId: number,
  id: number,
): Promise<{ id: number; text: string } | null> {
  const rows = (await db.query(
    `
      SELECT TOP (1) needs_reference.id AS id, needs_reference.text AS text
      FROM specification_needs_references needs_reference
      WHERE needs_reference.id = @0 AND needs_reference.specification_id = @1
    `,
    [id, specificationId],
  )) as Array<{ id: number; text: string }>
  return rows[0]
    ? { id: Number(rows[0].id), text: String(rows[0].text ?? '') }
    : null
}

async function getOrCreateSpecificationNeedsReferenceWithMetadata(
  db: SqlExecutor,
  specificationId: number,
  text: string,
  description?: string | null,
): Promise<{ created: boolean; id: number }> {
  const normalizedText = text.trim()
  const normalizedDescription = normalizeOptionalBusinessText(description)
  const now = new Date()
  const insertedRows = (await db.query(
    `
      INSERT INTO specification_needs_references (
        specification_id,
        text,
        description,
        created_at,
        updated_at
      )
      OUTPUT INSERTED.id AS id
      SELECT @0, @1, @2, @3, @3
      WHERE NOT EXISTS (
        SELECT 1 FROM specification_needs_references
        WHERE specification_id = @0 AND text = @1
      )
    `,
    [specificationId, normalizedText, normalizedDescription, now],
  )) as Array<{ id: number }>

  if (insertedRows[0]) {
    return { created: true, id: Number(insertedRows[0].id) }
  }

  const existingRows = (await db.query(
    `
      SELECT TOP (1) id AS id
      FROM specification_needs_references
      WHERE specification_id = @0 AND text = @1
    `,
    [specificationId, normalizedText],
  )) as Array<{ id: number }>

  if (!existingRows[0]) {
    throw new Error('Failed to resolve specification needs reference')
  }
  return { created: false, id: Number(existingRows[0].id) }
}

export async function getOrCreateSpecificationNeedsReference(
  db: SqlServerDatabase,
  specificationId: number,
  text: string,
  description?: string | null,
): Promise<number> {
  const { id } = await getOrCreateSpecificationNeedsReferenceWithMetadata(
    db,
    specificationId,
    text,
    description,
  )
  return id
}

function normalizeOptionalBusinessText(value: string | null | undefined) {
  const normalized = value?.trim()
  return normalized ? normalized : null
}

function normalizeSpecificationNeedsReferenceInput(
  data: SpecificationNeedsReferenceMutationInput,
) {
  const text = data.text.trim()
  if (!text) {
    throw validationError('Needs reference text is required')
  }

  return {
    description: normalizeOptionalBusinessText(data.description),
    text,
  }
}

function mapSpecificationNeedsReferenceRow(
  row: Row,
): SpecificationNeedsReferenceSummary {
  const libraryItemCount = Number(row.libraryItemCount ?? 0)
  const specificationLocalRequirementCount = Number(
    row.specificationLocalRequirementCount ?? 0,
  )
  return {
    createdAt: toIso(row.createdAt) ?? '',
    description: toStr(row.description),
    id: Number(row.id),
    libraryItemCount,
    linkedItemCount: libraryItemCount + specificationLocalRequirementCount,
    specificationLocalRequirementCount,
    text: String(row.text ?? ''),
    updatedAt: toIso(row.updatedAt) ?? '',
  }
}

async function assertSpecificationNeedsReferenceTextAvailable(
  db: SqlExecutor,
  specificationId: number,
  text: string,
  exceptId?: number,
): Promise<void> {
  const rows = (
    exceptId == null
      ? await db.query(
          `
          SELECT TOP (1) needs_reference.id AS id
          FROM specification_needs_references needs_reference
          WHERE needs_reference.specification_id = @0
            AND needs_reference.text = @1
        `,
          [specificationId, text],
        )
      : await db.query(
          `
          SELECT TOP (1) needs_reference.id AS id
          FROM specification_needs_references needs_reference
          WHERE needs_reference.specification_id = @0
            AND needs_reference.text = @1
            AND needs_reference.id <> @2
        `,
          [specificationId, text, exceptId],
        )
  ) as Array<{ id: number }>

  if (rows[0]) {
    throw conflictError(
      'Needs reference already exists in this specification',
      {
        reason: 'duplicate_needs_reference',
        specificationId,
      },
    )
  }
}

export async function getSpecificationNeedsReference(
  db: SqlExecutor,
  specificationId: number,
  id: number,
): Promise<SpecificationNeedsReferenceSummary | null> {
  const rows = (await db.query(
    `
      SELECT
        needs_reference.id AS id,
        needs_reference.text AS text,
        needs_reference.description AS description,
        needs_reference.created_at AS createdAt,
        needs_reference.updated_at AS updatedAt,
        (
          SELECT COUNT(*)
          FROM current_requirement_applications specification_item
          WHERE specification_item.requirements_specification_id = @0
            AND specification_item.needs_reference_id = needs_reference.id
        ) AS libraryItemCount,
        (
          SELECT COUNT(*)
          FROM current_specification_local_requirements local_requirement
          WHERE local_requirement.specification_id = @0
            AND local_requirement.needs_reference_id = needs_reference.id
        ) AS specificationLocalRequirementCount
      FROM specification_needs_references needs_reference
      WHERE needs_reference.id = @1 AND needs_reference.specification_id = @0
    `,
    [specificationId, id],
  )) as Row[]

  return rows[0] ? mapSpecificationNeedsReferenceRow(rows[0]) : null
}

async function createSpecificationNeedsReferenceWithMetadata(
  db: SqlExecutor,
  specificationId: number,
  data: SpecificationNeedsReferenceMutationInput,
  observation?: { beforeInsert(): void; afterInsert?(): void },
): Promise<SpecificationNeedsReferenceSummary> {
  const normalized = normalizeSpecificationNeedsReferenceInput(data)
  await assertSpecificationNeedsReferenceTextAvailable(
    db,
    specificationId,
    normalized.text,
  )

  const now = new Date()
  observation?.beforeInsert()
  const rows = (await db.query(
    `
      INSERT INTO specification_needs_references (
        specification_id,
        text,
        description,
        created_at,
        updated_at
      )
      OUTPUT
        INSERTED.id AS id,
        INSERTED.text AS text,
        INSERTED.description AS description,
        INSERTED.created_at AS createdAt,
        INSERTED.updated_at AS updatedAt,
        0 AS libraryItemCount,
        0 AS specificationLocalRequirementCount
      VALUES (@0, @1, @2, @3, @3)
    `,
    [specificationId, normalized.text, normalized.description, now],
  )) as Row[]

  observation?.afterInsert?.()
  const row = rows[0]
  if (!row) {
    throw new Error('Failed to create specification needs reference')
  }

  return mapSpecificationNeedsReferenceRow(row)
}

export async function createSpecificationNeedsReference(
  db: SqlServerDatabase,
  specificationId: number,
  data: SpecificationNeedsReferenceMutationInput,
): Promise<SpecificationNeedsReferenceSummary> {
  const attempt = getWriteAttempt()
  attempt?.setStage('read')
  return createSpecificationNeedsReferenceWithMetadata(
    db,
    specificationId,
    data,
    {
      beforeInsert() {
        attempt?.setStage('write')
        attempt?.setWriteOutcome('unknown')
      },
      afterInsert() {
        attempt?.setWriteOutcome('committed')
      },
    },
  )
}

export async function updateSpecificationNeedsReference(
  db: SqlServerDatabase,
  specificationId: number,
  id: number,
  data: SpecificationNeedsReferenceMutationInput,
): Promise<SpecificationNeedsReferenceSummary> {
  const transaction = specificationTransaction(db)
  return transaction(async (manager, markWriteStarted) => {
    await manager.query(
      'SELECT id FROM requirements_specifications WITH (UPDLOCK, HOLDLOCK) WHERE id = @0',
      [specificationId],
    )
    await activateDueAgreements(manager, specificationId, new Date())
    const existingIdentity = await findSpecificationNeedsReferenceIdentity(
      manager,
      specificationId,
      id,
    )
    if (!existingIdentity) {
      throw notFoundError('Needs reference not found')
    }

    const normalized = normalizeSpecificationNeedsReferenceInput(data)
    await assertSpecificationNeedsReferenceTextAvailable(
      manager,
      specificationId,
      normalized.text,
      id,
    )

    markWriteStarted()
    await manager.query(
      `
    UPDATE specification_needs_references
    SET text = @0, description = @1, updated_at = @2
    WHERE id = @3 AND specification_id = @4
  `,
      [
        normalized.text,
        normalized.description,
        new Date(),
        id,
        specificationId,
      ],
    )

    const updated = await getSpecificationNeedsReference(
      manager,
      specificationId,
      id,
    )
    if (!updated) {
      throw notFoundError('Needs reference not found after update')
    }
    return updated
  })
}

export async function deleteSpecificationNeedsReference(
  db: SqlServerDatabase,
  specificationId: number,
  id: number,
): Promise<boolean> {
  const attempt = getWriteAttempt()
  attempt?.setStage('read')
  const existingSummary = await getSpecificationNeedsReference(
    db,
    specificationId,
    id,
  )
  if (!existingSummary) {
    return false
  }

  if (existingSummary.linkedItemCount > 0) {
    throw conflictError(
      'Needs reference is used by requirement applications or unique requirements',
      {
        linkedItemCount: existingSummary.linkedItemCount,
        reason: 'needs_reference_in_use',
        specificationId,
      },
    )
  }

  attempt?.setStage('write')
  attempt?.setWriteOutcome('unknown')
  const rows = (await db.query(
    `
      DELETE FROM specification_needs_references
      OUTPUT DELETED.id AS id
      WHERE id = @0 AND specification_id = @1
    `,
    [id, specificationId],
  )) as Array<{ id: number }>

  attempt?.setWriteOutcome(rows.length > 0 ? 'committed' : 'not_started')
  return rows.length > 0
}

async function resolveExistingSpecificationNeedsReferenceForLinking(
  db: SqlExecutor,
  specificationId: number,
  needsReferenceId: number,
): Promise<number> {
  const existingNeedsReference = await findSpecificationNeedsReferenceIdentity(
    db,
    specificationId,
    needsReferenceId,
  )
  if (!existingNeedsReference) {
    throw validationError(
      'needsReferenceId does not belong to this requirements specification',
    )
  }

  return existingNeedsReference.id
}

// ─── Specification-local requirements ──────────────────────────────────────────────

function normalizeOptionalForeignKeyId(value: number | null | undefined) {
  if (value == null) {
    return null
  }

  if (!Number.isInteger(value) || value < 1) {
    throw validationError('Expected a positive integer ID')
  }

  return value
}

export async function normalizeSpecificationLocalRequirementInput(
  db: SqlExecutor,
  specificationId: number,
  data: SpecificationLocalRequirementMutationInput,
) {
  const description = data.description.trim()
  if (!description) {
    throw validationError('Description is required')
  }

  const verifiable = data.verifiable ?? false
  const verificationMethod = verifiable
    ? (data.verificationMethod?.trim() ?? '')
    : null

  if (verifiable && !verificationMethod) {
    throw validationError(
      'verificationMethod is required when verifiable is true',
    )
  }

  const needsReferenceId = normalizeOptionalForeignKeyId(data.needsReferenceId)
  if (needsReferenceId != null) {
    const needsReference = await findSpecificationNeedsReferenceIdentity(
      db,
      specificationId,
      needsReferenceId,
    )
    if (!needsReference) {
      throw validationError(
        'needsReferenceId does not belong to this requirements specification',
      )
    }
  }

  const references = await validateRequirementTaxonomyReferences(db, {
    normReferenceIds: data.normReferenceIds,
    qualityCharacteristicId: data.qualityCharacteristicId,
    requirementCategoryId: data.requirementCategoryId,
    requirementTypeId: data.requirementTypeId,
    priorityLevelId: data.priorityLevelId,
  })

  return {
    acceptanceCriteria: data.acceptanceCriteria?.trim() || null,
    description,
    needsReferenceId,
    normReferenceIds: references.normReferenceIds,
    qualityCharacteristicId: references.qualityCharacteristicId,
    requirementCategoryId: references.requirementCategoryId,
    requirementTypeId: references.requirementTypeId,
    verifiable,
    priorityLevelId: references.priorityLevelId,
    verificationMethod,
  }
}

async function getSpecificationLocalRequirementIdentity(
  db: SqlExecutor,
  specificationId: number,
  specificationLocalRequirementId: number,
): Promise<SpecificationLocalRequirementIdentity | null> {
  const rows = (await db.query(
    `
      SELECT TOP (1)
        local_requirement.id AS id,
        local_requirement.specification_id AS specificationId,
        local_requirement.sequence_number AS sequenceNumber,
        local_requirement.unique_id AS uniqueId,
        local_requirement.is_verifiable AS verifiable,
        local_requirement.verification_method AS verificationMethod
      FROM current_specification_local_requirements local_requirement
      WHERE local_requirement.id = @0 AND local_requirement.specification_id = @1
    `,
    [specificationLocalRequirementId, specificationId],
  )) as Row[]

  const row = rows[0]
  if (!row) return null
  return {
    id: Number(row.id),
    verifiable: toBool(row.verifiable),
    specificationId: Number(row.specificationId),
    sequenceNumber: Number(row.sequenceNumber),
    uniqueId: String(row.uniqueId),
    verificationMethod: toStr(row.verificationMethod),
  }
}

const LOCAL_REQUIREMENT_DETAIL_SELECT = `
  SELECT TOP (1)
    local_requirement.id AS id,
    local_requirement.specification_id AS specificationId,
    local_requirement.unique_id AS uniqueId,
    local_requirement.description AS description,
    local_requirement.acceptance_criteria AS acceptanceCriteria,
    local_requirement.is_verifiable AS verifiable,
    local_requirement.verification_method AS verificationMethod,
    local_requirement.created_at AS createdAt,
    local_requirement.updated_at AS updatedAt,
    local_requirement.needs_reference_id AS needsReferenceId,
    needs_reference.text AS needsReference,
    local_requirement.specification_item_status_id AS specificationItemStatusId,
    specification_item_status.color AS specificationItemStatusColor,
    specification_item_status.icon_name AS specificationItemStatusIconName,
    specification_item_status.description_en AS specificationItemStatusDescriptionEn,
    specification_item_status.description_sv AS specificationItemStatusDescriptionSv,
    specification_item_status.name_en AS specificationItemStatusNameEn,
    specification_item_status.name_sv AS specificationItemStatusNameSv,
    local_requirement.quality_characteristic_id AS qualityCharacteristicId,
    quality_characteristic.name_en AS qualityCharacteristicNameEn,
    quality_characteristic.name_sv AS qualityCharacteristicNameSv,
    local_requirement.requirement_category_id AS requirementCategoryId,
    requirement_category.name_en AS requirementCategoryNameEn,
    requirement_category.name_sv AS requirementCategoryNameSv,
    local_requirement.requirement_type_id AS requirementTypeId,
    requirement_type.name_en AS requirementTypeNameEn,
    requirement_type.name_sv AS requirementTypeNameSv,
    local_requirement.priority_level_id AS priorityLevelId,
    priority_level.code AS priorityLevelCode,
    priority_level.color AS priorityLevelColor,
    priority_level.icon_name AS priorityLevelIconName,
    priority_level.name_en AS priorityLevelNameEn,
    priority_level.name_sv AS priorityLevelNameSv,
    priority_level.sort_order AS priorityLevelSortOrder
  FROM current_specification_local_requirements local_requirement
  LEFT JOIN specification_needs_references needs_reference
    ON needs_reference.id = local_requirement.needs_reference_id
  LEFT JOIN specification_item_statuses specification_item_status
    ON specification_item_status.id = local_requirement.specification_item_status_id
  LEFT JOIN quality_characteristics quality_characteristic
    ON quality_characteristic.id = local_requirement.quality_characteristic_id
  LEFT JOIN requirement_categories requirement_category
    ON requirement_category.id = local_requirement.requirement_category_id
  LEFT JOIN requirement_types requirement_type
    ON requirement_type.id = local_requirement.requirement_type_id
  LEFT JOIN priority_levels priority_level
    ON priority_level.id = local_requirement.priority_level_id
`

function mapSpecificationLocalRequirementDetailFlat(
  row: Row,
  normReferenceRows: Row[],
): SpecificationLocalRequirementDetail {
  const id = Number(row.id)
  const qualityCharacteristicId = toNum(row.qualityCharacteristicId)
  const requirementCategoryId = toNum(row.requirementCategoryId)
  const requirementTypeId = toNum(row.requirementTypeId)
  const priorityLevelId = toNum(row.priorityLevelId)

  const sortedNormReferences = [...normReferenceRows]
    .map(reference => ({
      id: Number(reference.id),
      name: String(reference.name ?? ''),
      normReferenceId: String(reference.normReferenceId ?? ''),
      uri: reference.uri == null ? null : String(reference.uri),
    }))
    .sort((left, right) =>
      left.normReferenceId.localeCompare(right.normReferenceId, 'sv'),
    )
  return {
    acceptanceCriteria: toStr(row.acceptanceCriteria),
    createdAt: toIso(row.createdAt) ?? '',
    description: String(row.description ?? ''),
    id,
    isSpecificationLocal: true,
    itemRef: createSpecificationLocalItemRef(id),
    kind: 'specificationLocal',
    needsReference: toStr(row.needsReference),
    needsReferenceId: toNum(row.needsReferenceId),
    normReferences: sortedNormReferences,
    specificationId: Number(row.specificationId),
    specificationItemStatusColor: toStr(row.specificationItemStatusColor),
    specificationItemStatusIconName: toStr(row.specificationItemStatusIconName),
    specificationItemStatusDescriptionEn: toStr(
      row.specificationItemStatusDescriptionEn,
    ),
    specificationItemStatusDescriptionSv: toStr(
      row.specificationItemStatusDescriptionSv,
    ),
    specificationItemStatusId: Number(row.specificationItemStatusId),
    specificationItemStatusNameEn: toStr(row.specificationItemStatusNameEn),
    specificationItemStatusNameSv: toStr(row.specificationItemStatusNameSv),
    qualityCharacteristic:
      qualityCharacteristicId != null
        ? {
            id: qualityCharacteristicId,
            nameEn: String(row.qualityCharacteristicNameEn ?? ''),
            nameSv: String(row.qualityCharacteristicNameSv ?? ''),
          }
        : null,
    requirementArea: null,
    requirementCategory:
      requirementCategoryId != null
        ? {
            id: requirementCategoryId,
            nameEn: String(row.requirementCategoryNameEn ?? ''),
            nameSv: String(row.requirementCategoryNameSv ?? ''),
          }
        : null,
    requirementType:
      requirementTypeId != null
        ? {
            id: requirementTypeId,
            nameEn: String(row.requirementTypeNameEn ?? ''),
            nameSv: String(row.requirementTypeNameSv ?? ''),
          }
        : null,
    verifiable: toBool(row.verifiable),
    priorityLevel:
      priorityLevelId != null
        ? {
            code: String(row.priorityLevelCode ?? ''),
            color: String(row.priorityLevelColor ?? ''),
            iconName: toStr(row.priorityLevelIconName),
            id: priorityLevelId,
            nameEn: String(row.priorityLevelNameEn ?? ''),
            nameSv: String(row.priorityLevelNameSv ?? ''),
            sortOrder: Number(row.priorityLevelSortOrder ?? 0),
          }
        : null,
    requirementPackages: [],
    uniqueId: String(row.uniqueId),
    updatedAt: toIso(row.updatedAt) ?? '',
    verificationMethod: toStr(row.verificationMethod),
  }
}

export async function getSpecificationLocalRequirementDetail(
  db: SqlExecutor,
  specificationId: number,
  specificationLocalRequirementId: number,
  options: { agreementId?: number } = {},
): Promise<SpecificationLocalRequirementDetail | null> {
  const select =
    options.agreementId === undefined
      ? LOCAL_REQUIREMENT_DETAIL_SELECT
      : LOCAL_REQUIREMENT_DETAIL_SELECT.replace(
          'current_specification_local_requirements local_requirement',
          `${agreementItemSource('local', '@2')} local_requirement`,
        ).replace(
          'needs_reference.text AS needsReference',
          'local_requirement.agreement_needs_reference AS needsReference',
        )
  const mainRows = (await db.query(
    `${select}
     WHERE local_requirement.id = @0 AND local_requirement.specification_id = @1`,
    [
      specificationLocalRequirementId,
      specificationId,
      ...(options.agreementId === undefined ? [] : [options.agreementId]),
    ],
  )) as Row[]

  const mainRow = mainRows[0]
  if (!mainRow) {
    return null
  }

  const normReferenceRows = (await db.query(
    `
      SELECT
        norm_reference.id AS id,
        norm_reference.name AS name,
        norm_reference.norm_reference_id AS normReferenceId,
        norm_reference.uri AS uri
      FROM specification_local_requirement_norm_references link
      INNER JOIN norm_references norm_reference
        ON norm_reference.id = link.norm_reference_id
      WHERE link.specification_local_requirement_id = @0
    `,
    [specificationLocalRequirementId],
  )) as Row[]

  return mapSpecificationLocalRequirementDetailFlat(mainRow, normReferenceRows)
}

async function insertSpecificationLocalRequirementJoins(
  manager: SqlExecutor,
  specificationLocalRequirementId: number,
  {
    normReferenceIds,
  }: {
    normReferenceIds: number[]
  },
) {
  if (normReferenceIds.length > 0) {
    const valuesSql = normReferenceIds
      .map((_, index) => `(@0, @${index + 1})`)
      .join(', ')
    await manager.query(
      `
        INSERT INTO specification_local_requirement_norm_references
          (specification_local_requirement_id, norm_reference_id)
        VALUES ${valuesSql}
      `,
      [specificationLocalRequirementId, ...normReferenceIds],
    )
  }
}

export async function createSpecificationLocalRequirement(
  db: SqlServerDatabase,
  specificationId: number,
  data: SpecificationLocalRequirementMutationInput,
): Promise<SpecificationLocalRequirementDetail> {
  const normalized = await normalizeSpecificationLocalRequirementInput(
    db,
    specificationId,
    data,
  )

  const transaction = specificationTransaction(db)
  const createdId = await transaction(async (manager, markWriteStarted) => {
    await assertSpecificationContentEditable(manager, specificationId)
    markWriteStarted()
    const sequenceRows = (await manager.query(
      `
      UPDATE requirements_specifications
      SET local_requirement_next_sequence = local_requirement_next_sequence + 1
      OUTPUT INSERTED.local_requirement_next_sequence AS nextSequence
      WHERE id = @0
    `,
      [specificationId],
    )) as Array<{ nextSequence: number }>

    const sequenceRow = sequenceRows[0]
    if (!sequenceRow) {
      throw notFoundError(
        `Requirements specification ${specificationId} not found`,
      )
    }

    const sequenceNumber = Math.max(1, Number(sequenceRow.nextSequence) - 1)
    const uniqueId = formatSpecificationLocalRequirementUniqueId(sequenceNumber)
    const now = new Date()

    const insertedRows = (await manager.query(
      `
      INSERT INTO specification_local_requirements (
        specification_id,
        unique_id,
        sequence_number,
        description,
        acceptance_criteria,
        requirement_category_id,
        requirement_type_id,
        quality_characteristic_id,
        priority_level_id,
        is_verifiable,
        verification_method,
        needs_reference_id,
        specification_item_status_id,
        created_at,
        updated_at
      )
      OUTPUT INSERTED.id AS id
      VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @13)
    `,
      [
        specificationId,
        uniqueId,
        sequenceNumber,
        normalized.description,
        normalized.acceptanceCriteria,
        normalized.requirementCategoryId,
        normalized.requirementTypeId,
        normalized.qualityCharacteristicId,
        normalized.priorityLevelId,
        normalized.verifiable ? 1 : 0,
        normalized.verificationMethod,
        normalized.needsReferenceId,
        DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
        now,
      ],
    )) as Array<{ id: number }>

    const insertedRow = insertedRows[0]
    if (!insertedRow) {
      throw new Error('Failed to insert specification-local requirement')
    }

    await insertSpecificationLocalRequirementJoins(
      manager,
      Number(insertedRow.id),
      normalized,
    )

    return Number(insertedRow.id)
  })

  getWriteAttempt()?.setStage('readback')
  const created = await getSpecificationLocalRequirementDetail(
    db,
    specificationId,
    createdId,
  )
  if (!created) {
    throw notFoundError(
      'Specification-local requirement was created but not found',
    )
  }
  return created
}

export interface CreateSpecificationLocalRequirementsBatchOptions {
  actorHsaId?: string | null
  agreementId?: number
  batchAudit?: (executor: SqlExecutor, createdIds: number[]) => Promise<void>
  beforeWrite?: (executor: SqlExecutor) => Promise<void>
  maxGroupSize?: number
}

export interface CreatedSpecificationLocalRequirementRow {
  id: number
  uniqueId: string
}

export async function createSpecificationLocalRequirementsBatchWithExecutor(
  executor: SqlExecutor,
  specificationId: number,
  inputs: SpecificationLocalRequirementMutationInput[],
  options: CreateSpecificationLocalRequirementsBatchOptions = {},
): Promise<CreatedSpecificationLocalRequirementRow[]> {
  await assertSpecificationContentEditable(
    executor,
    specificationId,
    options.agreementId,
  )
  const created: CreatedSpecificationLocalRequirementRow[] = []

  for (const data of inputs) {
    const normalized = await normalizeSpecificationLocalRequirementInput(
      executor,
      specificationId,
      data,
    )

    const sequenceRows = (await executor.query(
      `
        UPDATE requirements_specifications
        SET local_requirement_next_sequence = local_requirement_next_sequence + 1
        OUTPUT INSERTED.local_requirement_next_sequence AS nextSequence
        WHERE id = @0
      `,
      [specificationId],
    )) as Array<{ nextSequence: number }>

    const sequenceRow = sequenceRows[0]
    if (!sequenceRow) {
      throw notFoundError(
        `Requirements specification ${specificationId} not found`,
      )
    }

    const sequenceNumber = Math.max(1, Number(sequenceRow.nextSequence) - 1)
    const uniqueId = formatSpecificationLocalRequirementUniqueId(sequenceNumber)
    const now = new Date()

    const insertedRows = (await executor.query(
      `
        INSERT INTO specification_local_requirements (
          specification_id,
          unique_id,
          sequence_number,
          description,
          acceptance_criteria,
          requirement_category_id,
          requirement_type_id,
          quality_characteristic_id,
          priority_level_id,
          is_verifiable,
          verification_method,
          needs_reference_id,
          specification_item_status_id,
          created_at,
          updated_at, valid_from, valid_until, owning_agreement_id, binding_created_by_hsa_id
        )
        OUTPUT INSERTED.id AS id
        VALUES (@0, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @11, @12, @13, @13, @13, CASE WHEN @14 IS NULL THEN NULL ELSE @13 END, @14, @15)
      `,
      [
        specificationId,
        uniqueId,
        sequenceNumber,
        normalized.description,
        normalized.acceptanceCriteria,
        normalized.requirementCategoryId,
        normalized.requirementTypeId,
        normalized.qualityCharacteristicId,
        normalized.priorityLevelId,
        normalized.verifiable ? 1 : 0,
        normalized.verificationMethod,
        normalized.needsReferenceId,
        DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
        now,
        options.agreementId ?? null,
        options.actorHsaId ?? null,
      ],
    )) as Array<{ id: number }>

    const insertedRow = insertedRows[0]
    if (!insertedRow) {
      throw new Error('Failed to insert specification-local requirement')
    }

    const createdId = Number(insertedRow.id)
    await insertSpecificationLocalRequirementJoins(
      executor,
      createdId,
      normalized,
    )
    if (options.agreementId !== undefined)
      await executor.query(
        `INSERT INTO specification_agreement_items (specification_agreement_id, specification_local_requirement_id, changed_in_agreement_id, change_kind)
         VALUES (@0, @1, @0, 'added')`,
        [options.agreementId, createdId],
      )
    if (options.agreementId !== undefined)
      await recordAgreementContentOrigin(
        executor,
        'local',
        createdId,
        options.agreementId,
      )
    created.push({ id: createdId, uniqueId })
  }

  await options.batchAudit?.(
    executor,
    created.map(row => row.id),
  )
  return created
}

export async function createSpecificationLocalRequirementsBatch(
  db: SqlServerDatabase,
  specificationId: number,
  inputs: SpecificationLocalRequirementMutationInput[],
  options: CreateSpecificationLocalRequirementsBatchOptions = {},
): Promise<SpecificationLocalRequirementDetail[]> {
  if (inputs.length === 0) return []

  const created = await db.transaction(async (manager: SqlExecutor) => {
    const results: CreatedSpecificationLocalRequirementRow[] = []
    await options.beforeWrite?.(manager)
    for (const group of normalizedBatchGroups(inputs, options.maxGroupSize)) {
      results.push(
        ...(await createSpecificationLocalRequirementsBatchWithExecutor(
          manager,
          specificationId,
          group.items,
          { agreementId: options.agreementId, actorHsaId: options.actorHsaId },
        )),
      )
    }
    await options.batchAudit?.(
      manager,
      results.map(row => row.id),
    )
    return results
  })

  const details: SpecificationLocalRequirementDetail[] = []
  for (const { id: createdId } of created) {
    const created = await getSpecificationLocalRequirementDetail(
      db,
      specificationId,
      createdId,
      { agreementId: options.agreementId },
    )
    if (!created) {
      throw notFoundError(
        'Specification-local requirement was created but not found',
      )
    }
    details.push(created)
  }

  return details
}

export async function updateSpecificationLocalRequirement(
  db: SqlServerDatabase,
  specificationId: number,
  specificationLocalRequirementId: number,
  data: SpecificationLocalRequirementMutationInput,
  actorHsaId: string | null = null,
  options: { authorizeDeviationEndings?: boolean } = {},
): Promise<SpecificationLocalRequirementDetail> {
  const updatedAt = new Date()
  const transaction = specificationTransaction(db)
  const successorId = await transaction(async (manager, markWriteStarted) => {
    await assertSpecificationContentEditable(manager, specificationId)
    const existing = await getSpecificationLocalRequirementDetail(
      manager,
      specificationId,
      specificationLocalRequirementId,
    )
    if (!existing)
      throw notFoundError('Specification-local requirement not found')
    const original = {
      description: existing.description,
      acceptanceCriteria: existing.acceptanceCriteria,
      needsReferenceId: existing.needsReferenceId,
      normReferenceIds: existing.normReferences.map(norm => norm.id),
      priorityLevelId: existing.priorityLevel?.id ?? null,
      qualityCharacteristicId: existing.qualityCharacteristic?.id ?? null,
      requirementCategoryId: existing.requirementCategory?.id ?? null,
      requirementTypeId: existing.requirementType?.id ?? null,
      verifiable: existing.verifiable,
      verificationMethod: existing.verificationMethod,
    }
    const normalized = await normalizeSpecificationLocalRequirementInput(
      manager,
      specificationId,
      { ...original, ...data },
    )
    if (
      Object.entries(normalized).every(([key, value]) => {
        const previous = original[key as keyof typeof original]
        return Array.isArray(value) && Array.isArray(previous)
          ? value.length === previous.length &&
              value.every(id => previous.includes(id))
          : value === previous
      })
    )
      return existing.id
    const retired = await retireSpecificationApplications(
      manager,
      specificationId,
      'specificationLocal',
      [specificationLocalRequirementId],
      false,
      {
        operation: 'replace',
        markWriteStarted,
        actorHsaId,
        authorizeDeviationEndings: options.authorizeDeviationEndings,
      },
    )
    if (!retired) throw conflictError('The local requirement binding changed')
    const successors = await manager.query<Array<{ id: number }>>(
      `INSERT INTO specification_local_requirements
    (specification_id, unique_id, sequence_number, description, note, specification_item_status_id,
     created_at, updated_at, valid_from, binding_created_by_hsa_id, source_requirement_version_id)
    OUTPUT INSERTED.id AS id
    SELECT specification_id, unique_id, sequence_number, description, note, 1,
      @1, @1, valid_until, @2, source_requirement_version_id FROM specification_local_requirements WHERE id = @0`,
      [specificationLocalRequirementId, updatedAt, actorHsaId],
    )
    const newId = successors[0]?.id
    if (newId == null)
      throw new Error('Local successor insertion did not return its identity')
    await manager.query(
      `
      UPDATE specification_local_requirements
      SET
        description = @0,
        acceptance_criteria = @1,
        needs_reference_id = @2,
        quality_characteristic_id = @3,
        requirement_category_id = @4,
        requirement_type_id = @5,
        is_verifiable = @6,
        priority_level_id = @7,
        verification_method = @8,
        updated_at = @9
      WHERE id = @10 AND specification_id = @11
    `,
      [
        normalized.description,
        normalized.acceptanceCriteria,
        normalized.needsReferenceId,
        normalized.qualityCharacteristicId,
        normalized.requirementCategoryId,
        normalized.requirementTypeId,
        normalized.verifiable ? 1 : 0,
        normalized.priorityLevelId,
        normalized.verificationMethod,
        updatedAt,
        newId,
        specificationId,
      ],
    )

    await insertSpecificationLocalRequirementJoins(manager, newId, normalized)
    return newId
  })

  getWriteAttempt()?.setStage('readback')
  const updated = await getSpecificationLocalRequirementDetail(
    db,
    specificationId,
    successorId,
  )
  if (!updated) {
    throw notFoundError(
      'Specification-local requirement not found after update',
    )
  }
  return updated
}

export async function deleteSpecificationLocalRequirement(
  db: SqlServerDatabase,
  specificationId: number,
  specificationLocalRequirementId: number,
  options: WorkingRequirementChangeOptions = {},
): Promise<boolean> {
  const transaction = specificationTransaction(db)
  return transaction(async (manager, markWriteStarted) => {
    await assertSpecificationContentEditable(manager, specificationId)
    return (
      (await retireSpecificationApplications(
        manager,
        specificationId,
        'specificationLocal',
        [specificationLocalRequirementId],
        false,
        { ...options, markWriteStarted },
      )) > 0
    )
  })
}

function mapGraduationSourceRow(
  row: Row,
  normReferenceRows: Row[],
): SpecificationLocalRequirementGraduationRow {
  return {
    acceptanceCriteria: toStr(row.acceptanceCriteria),
    description: String(row.description ?? ''),
    id: Number(row.id),
    normReferenceIds: normReferenceRows.map(reference =>
      Number(reference.normReferenceId),
    ),
    qualityCharacteristicId: toNum(row.qualityCharacteristicId),
    requirementCategoryId: toNum(row.requirementCategoryId),
    requirementTypeId: toNum(row.requirementTypeId),
    verifiable: toBool(row.verifiable),
    priorityLevelId: toNum(row.priorityLevelId),
    specificationId: Number(row.specificationId),
    uniqueId: String(row.uniqueId ?? ''),
    verificationMethod: toStr(row.verificationMethod),
  }
}

async function insertRequirementVersionJoins(
  manager: SqlExecutor,
  versionId: number,
  {
    normReferenceIds,
    requirementPackageIds,
  }: {
    normReferenceIds: number[]
    requirementPackageIds: number[]
  },
) {
  for (const requirementPackageId of requirementPackageIds) {
    await manager.query(
      `
        INSERT INTO requirement_version_requirement_packages
          (requirement_version_id, requirement_package_id)
        VALUES (@0, @1)
      `,
      [versionId, requirementPackageId],
    )
  }

  for (const normReferenceId of normReferenceIds) {
    await manager.query(
      `
        INSERT INTO requirement_version_norm_references
          (requirement_version_id, norm_reference_id)
        VALUES (@0, @1)
      `,
      [versionId, normReferenceId],
    )
  }
}

export async function graduateSpecificationLocalRequirementToLibrary(
  db: SqlServerDatabase,
  data: {
    actorDisplayName: string
    actorHsaId: string
    specificationId: number
    specificationLocalRequirementId: number
    targetRequirementAreaId: number
  },
  options: {
    audit?: (
      executor: SqlExecutor,
      result: GraduatedRequirementResult,
    ) => Promise<void>
  } = {},
): Promise<GraduatedRequirementResult> {
  const transaction = specificationTransaction(db)
  return transaction(async (manager, markWriteStarted) => {
    await assertSpecificationContentEditable(manager, data.specificationId)
    const sourceRows = (await manager.query(
      `
      SELECT TOP (1)
        local_requirement.id AS id,
        local_requirement.specification_id AS specificationId,
        local_requirement.unique_id AS uniqueId,
        local_requirement.description AS description,
        local_requirement.acceptance_criteria AS acceptanceCriteria,
        local_requirement.requirement_category_id AS requirementCategoryId,
        local_requirement.requirement_type_id AS requirementTypeId,
        local_requirement.quality_characteristic_id AS qualityCharacteristicId,
        local_requirement.priority_level_id AS priorityLevelId,
        CAST(local_requirement.is_verifiable AS int) AS verifiable,
        local_requirement.verification_method AS verificationMethod
      FROM current_specification_local_requirements local_requirement WITH (UPDLOCK, HOLDLOCK)
      WHERE local_requirement.id = @0
        AND local_requirement.specification_id = @1
    `,
      [data.specificationLocalRequirementId, data.specificationId],
    )) as Row[]

    const sourceRow = sourceRows[0]
    if (!sourceRow) {
      throw notFoundError('Specification-local requirement not found', {
        specificationId: data.specificationId,
        specificationLocalRequirementId: data.specificationLocalRequirementId,
      })
    }

    const normReferenceRows = (await manager.query(
      `
        SELECT norm_reference_id AS normReferenceId
        FROM specification_local_requirement_norm_references
        WHERE specification_local_requirement_id = @0
      `,
      [data.specificationLocalRequirementId],
    )) as Row[]
    const source = mapGraduationSourceRow(sourceRow, normReferenceRows)

    markWriteStarted()
    const sequenceRows = (await manager.query(
      `
      UPDATE requirement_areas
      SET next_sequence = next_sequence + 1
      OUTPUT
        INSERTED.next_sequence - 1 AS sequenceNumber,
        INSERTED.prefix AS prefix
      WHERE id = @0
    `,
      [data.targetRequirementAreaId],
    )) as Row[]

    const sequenceRow = sequenceRows[0]
    if (!sequenceRow) {
      throw notFoundError('Requirement area not found', {
        requirementAreaId: data.targetRequirementAreaId,
      })
    }

    const sequenceNumber = Number(sequenceRow.sequenceNumber)
    const prefix = String(sequenceRow.prefix ?? '')
    const uniqueId = `${prefix}${String(sequenceNumber).padStart(4, '0')}`
    const now = new Date()
    const verificationMethod = source.verifiable
      ? source.verificationMethod
      : null

    const requirementRows = (await manager.query(
      `
      INSERT INTO requirements (
        unique_id,
        requirement_area_id,
        sequence_number,
        is_archived,
        created_at
      )
      OUTPUT
        INSERTED.id AS id,
        INSERTED.unique_id AS uniqueId,
        INSERTED.requirement_area_id AS requirementAreaId,
        INSERTED.sequence_number AS sequenceNumber
      VALUES (@0, @1, @2, 0, @3)
    `,
      [uniqueId, data.targetRequirementAreaId, sequenceNumber, now],
    )) as Row[]

    const requirementRow = requirementRows[0]
    if (!requirementRow) {
      throw new Error('Failed to create graduated library requirement')
    }

    const requirementId = Number(requirementRow.id)
    const versionRows = (await manager.query(
      `
      INSERT INTO requirement_versions (
        requirement_id,
        version_number,
        description,
        acceptance_criteria,
        requirement_category_id,
        requirement_type_id,
        quality_characteristic_id,
        priority_level_id,
        requirement_status_id,
        is_verifiable,
        verification_method,
        created_at,
        edited_at,
        published_at,
        archived_at,
        archive_initiated_at,
        created_by,
        created_by_hsa_id,
        status_updated_at,
        has_specification_item_history
      )
      OUTPUT
        INSERTED.id AS id,
        INSERTED.requirement_id AS requirementId,
        INSERTED.version_number AS versionNumber,
        INSERTED.requirement_status_id AS statusId
      VALUES (@0, 1, @1, @2, @3, @4, @5, @6, @7, @8, @9, @10, @10, NULL, NULL, NULL, @11, @12, @10, 0)
    `,
      [
        requirementId,
        source.description,
        source.acceptanceCriteria,
        source.requirementCategoryId,
        source.requirementTypeId,
        source.qualityCharacteristicId,
        source.priorityLevelId,
        STATUS_DRAFT,
        source.verifiable ? 1 : 0,
        verificationMethod,
        now,
        data.actorDisplayName,
        data.actorHsaId,
      ],
    )) as Row[]

    const versionRow = versionRows[0]
    if (!versionRow) {
      throw new Error('Failed to create graduated requirement version')
    }

    await insertRequirementVersionJoins(manager, Number(versionRow.id), {
      normReferenceIds: source.normReferenceIds,
      requirementPackageIds: [],
    })

    const result = {
      requirement: {
        id: requirementId,
        requirementAreaId: Number(requirementRow.requirementAreaId),
        sequenceNumber: Number(requirementRow.sequenceNumber),
        uniqueId: String(requirementRow.uniqueId ?? ''),
      },
      sourceLocalRequirement: {
        id: source.id,
        specificationId: source.specificationId,
        uniqueId: source.uniqueId,
      },
      version: {
        id: Number(versionRow.id),
        requirementId: Number(versionRow.requirementId),
        statusId: Number(versionRow.statusId),
        versionNumber: Number(versionRow.versionNumber),
      },
    }
    await options.audit?.(manager, result)
    return result
  })
}

// ─── Library item linking ────────────────────────────────────────────────────

export async function linkRequirementsToSpecification(
  db: SqlExecutor,
  specificationId: number,
  items: {
    requirementId: number
    requirementVersionId: number
    needsReferenceId?: number | null
  }[],
  options: { agreementId?: number; actorHsaId?: string | null } = {},
): Promise<number> {
  await assertSpecificationContentEditable(
    db,
    specificationId,
    options.agreementId,
  )
  if (items.length === 0) return 0

  let inserted = 0
  for (const item of items) {
    // Use the database clock and datetime2 precision used by the current view.
    const rows = (await db.query(
      `
        DECLARE @binding_time datetime2 = SYSUTCDATETIME();
        INSERT INTO requirements_specification_items (
          requirements_specification_id,
          requirement_id,
          requirement_version_id,
          needs_reference_id,
          specification_item_status_id,
          created_at, valid_from, valid_until, owning_agreement_id, binding_created_by_hsa_id
        )
        OUTPUT INSERTED.id AS id
        SELECT @0, @1, @2, @3, @4, @binding_time, @binding_time,
          CASE WHEN @5 IS NULL THEN NULL ELSE @binding_time END, @5, @6
        WHERE NOT EXISTS (
          ${
            options.agreementId === undefined
              ? 'SELECT 1 FROM current_requirement_applications WHERE requirements_specification_id = @0 AND requirement_id = @1'
              : `SELECT 1 FROM specification_agreement_items membership INNER JOIN requirements_specification_items existing ON existing.id = membership.specification_item_id
               WHERE membership.specification_agreement_id = @5 AND existing.requirement_id = @1`
          }
        )
      `,
      [
        specificationId,
        item.requirementId,
        item.requirementVersionId,
        item.needsReferenceId ?? null,
        DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
        options.agreementId ?? null,
        options.actorHsaId ?? null,
      ],
    )) as Array<{ id: number }>
    if (rows.length > 0) {
      if (options.agreementId !== undefined)
        await db.query(
          `INSERT INTO specification_agreement_items (specification_agreement_id, specification_item_id, changed_in_agreement_id, change_kind)
           VALUES (@0, @1, @0, 'added')`,
          [options.agreementId, rows[0].id],
        )
      await db.query(
        `UPDATE requirement_versions
          SET has_specification_item_history = 1
          WHERE id = @0`,
        [item.requirementVersionId],
      )
      if (options.agreementId !== undefined)
        await recordAgreementContentOrigin(
          db,
          'library',
          rows[0].id,
          options.agreementId,
        )
      inserted += 1
    }
  }
  return inserted
}

export async function linkRequirementsToSpecificationAtomically(
  db: SqlServerDatabase,
  specificationId: number,
  {
    agreementId,
    requirementIds,
    needsReferenceDescription,
    needsReferenceId,
    needsReferenceText,
  }: {
    agreementId?: number
    requirementIds: number[]
    needsReferenceDescription?: string | null
    needsReferenceId?: number | null
    needsReferenceText?: string | null
  },
  actorHsaId: string | null = null,
  options: {
    audit?: (executor: SqlExecutor, addedCount: number) => Promise<void>
  } = {},
): Promise<number> {
  if (requirementIds.length === 0) {
    return 0
  }

  const normalizedNeedsReferenceText = needsReferenceText?.trim() ?? null
  if (needsReferenceId != null && normalizedNeedsReferenceText) {
    throw validationError(
      'Provide either needsReferenceId or needsReferenceText, not both',
    )
  }

  if (
    !normalizedNeedsReferenceText &&
    normalizeOptionalBusinessText(needsReferenceDescription)
  ) {
    throw validationError(
      'needsReferenceDescription requires needsReferenceText',
    )
  }

  const transaction = specificationTransaction(db)
  return transaction(async (manager, markWriteStarted) => {
    await assertSpecificationContentEditable(
      manager,
      specificationId,
      agreementId,
    )
    const items = await resolveRequirementsSpecificationLinkItems(
      manager,
      requirementIds,
    )

    if (normalizedNeedsReferenceText) {
      const resolvedNeedsReference =
        await createSpecificationNeedsReferenceWithMetadata(
          manager,
          specificationId,
          {
            description: needsReferenceDescription,
            text: normalizedNeedsReferenceText,
          },
          { beforeInsert: markWriteStarted },
        )

      const addedCount = await linkRequirementsToSpecification(
        manager,
        specificationId,
        items.map(item => ({
          ...item,
          needsReferenceId: resolvedNeedsReference.id,
        })),
        { agreementId, actorHsaId },
      )

      if (addedCount === 0) {
        await manager.query(
          `
          DELETE FROM specification_needs_references
          WHERE id = @0 AND specification_id = @1
        `,
          [resolvedNeedsReference.id, specificationId],
        )
      }

      if (addedCount > 0) await options.audit?.(manager, addedCount)
      return addedCount
    }

    const resolvedNeedsReferenceId =
      needsReferenceId == null
        ? null
        : await resolveExistingSpecificationNeedsReferenceForLinking(
            manager,
            specificationId,
            needsReferenceId,
          )

    markWriteStarted()
    const addedCount = await linkRequirementsToSpecification(
      manager,
      specificationId,
      items.map(item => ({
        ...item,
        needsReferenceId: resolvedNeedsReferenceId,
      })),
      { agreementId, actorHsaId },
    )
    if (addedCount > 0) await options.audit?.(manager, addedCount)
    return addedCount
  })
}

export async function unlinkRequirementsFromSpecification(
  db: SqlExecutor,
  specificationId: number,
  requirementIds: number[],
  options: WorkingRequirementChangeOptions = {},
): Promise<number> {
  await assertSpecificationContentEditable(db, specificationId)
  return retireSpecificationApplications(
    db,
    specificationId,
    'library',
    requirementIds,
    true,
    options,
  )
}

// ─── Item lookup & updates ───────────────────────────────────────────────────

export async function getSpecificationItemById(
  db: SqlExecutor,
  itemId: number,
) {
  const rows = (await db.query(
    `
      SELECT TOP (1)
        specification_item.id AS id,
        specification_item.requirements_specification_id AS specificationId,
        specification_item.requirement_id AS requirementId,
        specification_item.requirement_version_id AS requirementVersionId,
        specification_item.needs_reference_id AS needsReferenceId,
        specification_item.specification_item_status_id AS specificationItemStatusId,
        specification_item.note AS note,
        specification_item.status_updated_at AS statusUpdatedAt,
        specification_item.created_at AS createdAt
      FROM requirements_specification_items specification_item
      WHERE specification_item.id = @0
    `,
    [itemId],
  )) as Row[]

  const row = rows[0]
  if (!row) return null
  return {
    id: Number(row.id),
    specificationId: Number(row.specificationId),
    requirementId: Number(row.requirementId),
    requirementVersionId: Number(row.requirementVersionId),
    needsReferenceId: toNum(row.needsReferenceId),
    specificationItemStatusId: Number(row.specificationItemStatusId),
    note: toStr(row.note),
    statusUpdatedAt: toIso(row.statusUpdatedAt),
    createdAt: toIso(row.createdAt) ?? '',
  }
}

export async function getSpecificationLocalRequirementParentById(
  db: SqlExecutor,
  specificationLocalRequirementId: number,
): Promise<{ id: number; specificationId: number } | null> {
  const rows = (await db.query(
    `
      SELECT TOP (1)
        id AS id,
        specification_id AS specificationId
      FROM specification_local_requirements
      WHERE id = @0
    `,
    [specificationLocalRequirementId],
  )) as Row[]
  const row = rows[0]
  return row
    ? { id: Number(row.id), specificationId: Number(row.specificationId) }
    : null
}

export async function getSpecificationItemByRef(
  db: SqlExecutor,
  specificationId: number,
  itemRef: string,
) {
  const parsed = parseSpecificationItemRef(itemRef)
  if (!parsed) {
    return null
  }

  if (parsed.kind === 'library') {
    const specificationItem = await getSpecificationItemById(db, parsed.id)
    if (
      !specificationItem ||
      specificationItem.specificationId !== specificationId
    ) {
      return null
    }

    return {
      id: parsed.id,
      itemRef: createLibraryItemRef(parsed.id),
      kind: 'library' as const,
    }
  }

  const localRequirement = await getSpecificationLocalRequirementIdentity(
    db,
    specificationId,
    parsed.id,
  )
  if (!localRequirement) {
    return null
  }

  return {
    id: parsed.id,
    itemRef: createSpecificationLocalItemRef(parsed.id),
    kind: 'specificationLocal' as const,
  }
}

export async function getLibrarySpecificationItemMetadata(
  db: SqlExecutor,
  specificationId: number,
  specificationItemId: number,
) {
  const rows = (await db.query(
    `
      SELECT TOP (1)
        specification_item.id AS specificationItemId,
        specification_item.needs_reference_id AS needsReferenceId,
        needs_reference.text AS needsReference,
        specification_item.specification_item_status_id AS specificationItemStatusId,
        specification_item_status.color AS specificationItemStatusColor,
        specification_item_status.icon_name AS specificationItemStatusIconName,
        specification_item_status.name_en AS specificationItemStatusNameEn,
        specification_item_status.name_sv AS specificationItemStatusNameSv
      FROM current_requirement_applications specification_item
      LEFT JOIN specification_needs_references needs_reference
        ON needs_reference.id = specification_item.needs_reference_id
      LEFT JOIN specification_item_statuses specification_item_status
        ON specification_item_status.id = specification_item.specification_item_status_id
      WHERE specification_item.requirements_specification_id = @0
        AND specification_item.id = @1
    `,
    [specificationId, specificationItemId],
  )) as Row[]
  const row = rows[0]
  if (!row) return null
  return {
    needsReference: toStr(row.needsReference),
    needsReferenceId: toNum(row.needsReferenceId),
    specificationItemId: Number(row.specificationItemId),
    specificationItemStatusColor: toStr(row.specificationItemStatusColor),
    specificationItemStatusIconName: toStr(row.specificationItemStatusIconName),
    specificationItemStatusId: toNum(row.specificationItemStatusId),
    specificationItemStatusNameEn: toStr(row.specificationItemStatusNameEn),
    specificationItemStatusNameSv: toStr(row.specificationItemStatusNameSv),
  }
}

async function validateSpecificationItemStatus(
  db: SqlExecutor,
  statusId: number,
): Promise<void> {
  if (!isSystemSpecificationItemStatusId(statusId)) {
    throw validationError('Invalid usage status ID', {
      specificationItemStatusId: statusId,
    })
  }

  const rows = (await db.query(
    `
      SELECT TOP (1) specification_item_status.id AS id
      FROM specification_item_statuses specification_item_status
      WHERE specification_item_status.id = @0
    `,
    [statusId],
  )) as Array<{ id: number }>

  if (!rows[0]) {
    throw validationError('Invalid usage status ID', {
      specificationItemStatusId: statusId,
    })
  }
}

export type SpecificationItemFieldUpdate = {
  needsReferenceId?: number | null
  note?: string | null
  specificationItemStatusId?: number
}

function needsReferenceBaselinePredicate(
  params: unknown[],
  options: { reviewedNeedsReferenceId?: number | null },
): string {
  if (options.reviewedNeedsReferenceId === undefined) return ''
  if (options.reviewedNeedsReferenceId === null)
    return ' AND needs_reference_id IS NULL'
  const placeholder = `@${params.length}`
  params.push(options.reviewedNeedsReferenceId)
  return ` AND needs_reference_id = ${placeholder}`
}

export async function updateSpecificationItemFields(
  db: SqlServerDatabase,
  itemId: number,
  data: SpecificationItemFieldUpdate,
  options: { agreementId?: number } = {},
): Promise<number> {
  if (Object.keys(data).length === 0) return 0

  return db.transaction(manager =>
    updateSpecificationItemFieldsWithExecutor(manager, itemId, data, options),
  )
}

export async function updateSpecificationItemFieldsWithExecutor(
  db: SqlExecutor,
  itemId: number,
  data: SpecificationItemFieldUpdate,
  options: {
    agreementId?: number
    reviewedNeedsReferenceId?: number | null
    markWriteStarted?: () => void
  } = {},
): Promise<number> {
  await assertApplicationFollowupAllowed(
    db,
    'library',
    itemId,
    options.agreementId,
  )
  const setClauses: string[] = []
  const params: unknown[] = []
  let nextStatusId: number | null | undefined

  if ('specificationItemStatusId' in data) {
    if (data.specificationItemStatusId == null) {
      throw validationError('Usage status cannot be cleared', {
        itemId,
        specificationItemStatusId: data.specificationItemStatusId,
      })
    }
    nextStatusId = data.specificationItemStatusId
    await validateSpecificationItemStatus(db, nextStatusId)
    setClauses.push(`specification_item_status_id = @${params.length}`)
    params.push(nextStatusId)
    setClauses.push(`status_updated_at = @${params.length}`)
    params.push(new Date().toISOString())
  }

  if ('note' in data) {
    setClauses.push(`note = @${params.length}`)
    params.push(data.note ?? null)
  }

  if ('needsReferenceId' in data) {
    setClauses.push(`needs_reference_id = @${params.length}`)
    setClauses.push(
      `needs_reference_snapshot = CASE WHEN valid_until IS NOT NULL THEN (SELECT text FROM specification_needs_references WHERE id = @${params.length}) ELSE NULL END`,
    )
    params.push(data.needsReferenceId ?? null)
  }

  if (setClauses.length === 0) return 0

  if (nextStatusId === DEVIATED_SPECIFICATION_ITEM_STATUS_ID) {
    const approvedDeviationRows = (await db.query(
      `
        SELECT TOP (1) deviation.id AS id
        FROM deviations deviation
        WHERE deviation.specification_item_id = @0 AND deviation.decision = @1 AND ${applicableDeviationSql('library')}
      `,
      [itemId, DEVIATION_APPROVED],
    )) as Array<{ id: number }>

    if (!approvedDeviationRows[0]) {
      throw validationError('Deviated status requires an approved deviation', {
        specificationItemStatusId: nextStatusId,
        itemId,
      })
    }
  }

  const idPlaceholder = `@${params.length}`
  params.push(itemId)

  const baselinePredicate = needsReferenceBaselinePredicate(params, options)
  options.markWriteStarted?.()
  const rows = (await db.query(
    `
      UPDATE requirements_specification_items
      SET ${setClauses.join(', ')}
      OUTPUT INSERTED.id AS id
      WHERE id = ${idPlaceholder}${baselinePredicate}
    `,
    params,
  )) as Array<{ id: number }>
  return rows.length
}

export async function updateSpecificationLocalRequirementFields(
  db: SqlServerDatabase,
  specificationLocalRequirementId: number,
  data: SpecificationItemFieldUpdate,
  options: { agreementId?: number } = {},
): Promise<number> {
  if (Object.keys(data).length === 0) return 0

  return db.transaction(manager =>
    updateSpecificationLocalRequirementFieldsWithExecutor(
      manager,
      specificationLocalRequirementId,
      data,
      options,
    ),
  )
}

export async function updateSpecificationLocalRequirementFieldsWithExecutor(
  db: SqlExecutor,
  specificationLocalRequirementId: number,
  data: SpecificationItemFieldUpdate,
  options: {
    agreementId?: number
    reviewedNeedsReferenceId?: number | null
    markWriteStarted?: () => void
  } = {},
): Promise<number> {
  await assertApplicationFollowupAllowed(
    db,
    'specificationLocal',
    specificationLocalRequirementId,
    options.agreementId,
  )
  const setClauses: string[] = []
  const params: unknown[] = []
  let nextStatusId: number | null | undefined

  if ('specificationItemStatusId' in data) {
    if (data.specificationItemStatusId == null) {
      throw validationError('Usage status cannot be cleared', {
        specificationItemStatusId: data.specificationItemStatusId,
        specificationLocalRequirementId,
      })
    }
    nextStatusId = data.specificationItemStatusId
    await validateSpecificationItemStatus(db, nextStatusId)
    setClauses.push(`specification_item_status_id = @${params.length}`)
    params.push(nextStatusId)
    setClauses.push(`status_updated_at = @${params.length}`)
    params.push(new Date().toISOString())
  }

  if ('note' in data) {
    setClauses.push(`note = @${params.length}`)
    params.push(data.note ?? null)
  }

  if ('needsReferenceId' in data) {
    setClauses.push(`needs_reference_id = @${params.length}`)
    setClauses.push(
      `needs_reference_snapshot = CASE WHEN valid_until IS NOT NULL THEN (SELECT text FROM specification_needs_references WHERE id = @${params.length}) ELSE NULL END`,
    )
    params.push(data.needsReferenceId ?? null)
  }

  if (setClauses.length === 0) return 0

  if (nextStatusId === DEVIATED_SPECIFICATION_ITEM_STATUS_ID) {
    const approvedDeviationRows = (await db.query(
      `
        SELECT TOP (1) deviation.id AS id
        FROM specification_local_requirement_deviations deviation
        WHERE deviation.specification_local_requirement_id = @0
          AND deviation.decision = @1 AND ${applicableDeviationSql('local')}
      `,
      [specificationLocalRequirementId, DEVIATION_APPROVED],
    )) as Array<{ id: number }>

    if (!approvedDeviationRows[0]) {
      throw validationError('Deviated status requires an approved deviation', {
        specificationItemStatusId: nextStatusId,
        specificationLocalRequirementId,
      })
    }
  }

  const idPlaceholder = `@${params.length}`
  params.push(specificationLocalRequirementId)

  const baselinePredicate = needsReferenceBaselinePredicate(params, options)
  options.markWriteStarted?.()
  const rows = (await db.query(
    `
      UPDATE specification_local_requirements
      SET ${setClauses.join(', ')}
      OUTPUT INSERTED.id AS id
      WHERE id = ${idPlaceholder}${baselinePredicate}
    `,
    params,
  )) as Array<{ id: number }>
  return rows.length
}

export async function deleteLibrarySpecificationItemsByIds(
  db: SqlExecutor,
  specificationId: number,
  libraryIds: number[],
  options: WorkingRequirementChangeOptions = {},
): Promise<number> {
  await assertSpecificationContentEditable(db, specificationId)
  return retireSpecificationApplications(
    db,
    specificationId,
    'library',
    libraryIds,
    false,
    options,
  )
}

export async function deleteSpecificationLocalRequirementsByIds(
  db: SqlExecutor,
  specificationId: number,
  specificationLocalRequirementIds: number[],
  options: WorkingRequirementChangeOptions = {},
): Promise<number> {
  await assertSpecificationContentEditable(db, specificationId)
  return retireSpecificationApplications(
    db,
    specificationId,
    'specificationLocal',
    specificationLocalRequirementIds,
    false,
    options,
  )
}
