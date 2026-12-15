import {
  stewardshipStatement,
  stewardshipTransaction,
} from '@/lib/dal/observed-stewardship-write'
import {
  cleanupUnassignedRequirementResponsibilityPeople,
  upsertRequirementResponsibilityPerson,
} from '@/lib/dal/requirement-responsibility-people'
import {
  cleanupRequirementSelectionPackageLinks,
  type RequirementSelectionCleanupResult,
} from '@/lib/dal/requirement-selection-questions'
import type { SqlServerDatabase } from '@/lib/db'
import { getStewardshipAttempt } from '@/lib/observability/write-attempt'
import { validationError } from '@/lib/requirements/errors'
import {
  formatRequirementResponsibilityPersonName,
  type RequirementResponsibilityPersonRecord,
  verifiedPeopleCoverAddedAssignments,
} from '@/lib/requirements/responsibility-person'
import { STATUS_PUBLISHED } from '@/lib/requirements/status-constants.mjs'
import { toBoolean, toIsoString } from '@/lib/typeorm/value-mappers'

interface RequirementPackageRow {
  coAuthors: RequirementPackageCoAuthorRow[]
  createdAt: string
  id: number
  isArchived: boolean
  leadDisplayName: string
  leadEmail: string | null
  leadHsaId: string
  name: string
  purposeAndScope: string
  updatedAt: string
}

interface RequirementPackageCoAuthorRow {
  createdAt: string
  displayName: string
  email: string | null
  hsaId: string
}

interface RequirementPackageUsage {
  answerLinkCount: number
  libraryRequirementCount: number
}

interface SpecificationRequirementPackageRow {
  id: number
  name: string
  purposeAndScope: string | null
}

interface SpecificationRequirementPackagePageBoundary {
  id: number
  name: string
}

interface ListSpecificationRequirementPackagePageOptions {
  after?: SpecificationRequirementPackagePageBoundary
  limit: number
  search?: string
}

interface RequirementPackageMutationResult {
  cleanup: RequirementSelectionCleanupResult
  requirementPackage: RequirementPackageRow
}

interface QueryExecutor {
  query<T = unknown[]>(sql: string, parameters?: unknown[]): Promise<T>
}

interface LinkedRequirementRow {
  archiveInitiatedAt: string | null
  description: string | null
  id: number
  statusColor: string | null
  statusIconName: string | null
  statusId: number | null
  statusNameEn: string | null
  statusNameSv: string | null
  uniqueId: string
  versionNumber: number
}

interface LinkedRequirementDbRow
  extends Omit<LinkedRequirementRow, 'archiveInitiatedAt'> {
  archiveInitiatedAt: Date | string | null
}

function emptyRequirementSelectionCleanup(): RequirementSelectionCleanupResult {
  return {
    affectedAnswerIds: [],
    affectedRequirementIds: [],
    removedLinkCount: 0,
  }
}

export type {
  LinkedRequirementRow,
  RequirementPackageCoAuthorRow,
  RequirementPackageMutationResult,
  RequirementPackageRow,
  RequirementPackageUsage,
  SpecificationRequirementPackagePageBoundary,
  SpecificationRequirementPackageRow,
}

function mapRequirementPackageRow(
  row: Record<string, unknown>,
): RequirementPackageRow {
  const leadHsaId = row.leadHsaId as string
  const leadGivenName = row.leadGivenName as string | null | undefined
  return {
    coAuthors: [],
    createdAt: toIsoString(row.createdAt as Date | string),
    id: row.id as number,
    isArchived: toBoolean(row.isArchived as boolean | number | string),
    leadDisplayName: leadGivenName
      ? formatRequirementResponsibilityPersonName({
          givenName: leadGivenName,
          hsaId: leadHsaId,
          middleName: row.leadMiddleName as string | null,
          surname: row.leadSurname as string | null,
        })
      : leadHsaId,
    leadEmail: (row.leadEmail as string | null | undefined) ?? null,
    leadHsaId,
    name: row.name as string,
    purposeAndScope: row.purposeAndScope as string,
    updatedAt: toIsoString(row.updatedAt as Date | string),
  }
}

function mapRequirementPackageCoAuthorRow(
  row: Record<string, unknown>,
): RequirementPackageCoAuthorRow {
  const hsaId = row.hsaId as string
  return {
    createdAt: toIsoString(row.createdAt as Date | string),
    displayName: formatRequirementResponsibilityPersonName({
      givenName: row.givenName as string,
      hsaId,
      middleName: row.middleName as string | null,
      surname: row.surname as string | null,
    }),
    email: row.email as string | null,
    hsaId,
  }
}

function uniqueHsaIds(hsaIds: string[] | undefined): string[] {
  return [...new Set((hsaIds ?? []).map(hsaId => hsaId.trim()).filter(Boolean))]
}

function normalizeHsaIdForComparison(hsaId: string): string {
  return hsaId.trim().toLowerCase()
}

function canStartTransaction(
  db: QueryExecutor,
): db is QueryExecutor & Pick<SqlServerDatabase, 'transaction'> {
  return typeof (db as Partial<SqlServerDatabase>).transaction === 'function'
}

function mapRequirementPackageProjection(
  rows: Record<string, unknown>[],
): RequirementPackageRow[] {
  const packagesById = new Map<number, RequirementPackageRow>()
  for (const row of rows) {
    const id = row.id as number
    const requirementPackage =
      packagesById.get(id) ?? mapRequirementPackageRow(row)
    const coAuthorHsaId = row.coAuthorHsaId as string | null | undefined
    if (
      coAuthorHsaId != null &&
      !requirementPackage.coAuthors.some(
        coAuthor => coAuthor.hsaId === coAuthorHsaId,
      )
    ) {
      requirementPackage.coAuthors.push(
        mapRequirementPackageCoAuthorRow({
          createdAt: row.coAuthorCreatedAt,
          email: row.coAuthorEmail,
          givenName: row.coAuthorGivenName,
          hsaId: coAuthorHsaId,
          middleName: row.coAuthorMiddleName,
          surname: row.coAuthorSurname,
        }),
      )
    }
    packagesById.set(id, requirementPackage)
  }
  return [...packagesById.values()]
}

export async function listRequirementPackageCoAuthors(
  db: SqlServerDatabase,
  requirementPackageId: number,
): Promise<RequirementPackageCoAuthorRow[]> {
  const rows = (await db.query(
    `
      SELECT
        co_author.hsa_id AS hsaId,
        person.given_name AS givenName,
        person.middle_name AS middleName,
        person.surname AS surname,
        person.email AS email,
        co_author.created_at AS createdAt
      FROM requirement_package_co_authors AS co_author
      INNER JOIN requirement_responsibility_people AS person
        ON person.hsa_id = co_author.hsa_id
      WHERE co_author.requirement_package_id = @0
      ORDER BY person.surname ASC, person.given_name ASC, co_author.hsa_id ASC
    `,
    [requirementPackageId],
  )) as Record<string, unknown>[]
  return rows.map(mapRequirementPackageCoAuthorRow)
}

async function getRequirementPackageRowById(
  db: QueryExecutor,
  id: number,
): Promise<RequirementPackageRow | null> {
  const rows = await db.query<Record<string, unknown>[]>(
    `
      SELECT
        requirementPackages.id AS id,
        requirementPackages.name AS name,
        requirementPackages.purpose_and_scope AS purposeAndScope,
        requirementPackages.lead_hsa_id AS leadHsaId,
        lead_person.given_name AS leadGivenName,
        lead_person.middle_name AS leadMiddleName,
        lead_person.surname AS leadSurname,
        lead_person.email AS leadEmail,
        requirementPackages.is_archived AS isArchived,
        requirementPackages.created_at AS createdAt,
        requirementPackages.updated_at AS updatedAt,
        co_author.hsa_id AS coAuthorHsaId,
        co_author_person.given_name AS coAuthorGivenName,
        co_author_person.middle_name AS coAuthorMiddleName,
        co_author_person.surname AS coAuthorSurname,
        co_author_person.email AS coAuthorEmail,
        co_author.created_at AS coAuthorCreatedAt
      FROM requirement_packages AS requirementPackages
      INNER JOIN requirement_responsibility_people AS lead_person
        ON lead_person.hsa_id = requirementPackages.lead_hsa_id
      LEFT JOIN requirement_package_co_authors AS co_author
        ON co_author.requirement_package_id = requirementPackages.id
      LEFT JOIN requirement_responsibility_people AS co_author_person
        ON co_author_person.hsa_id = co_author.hsa_id
      WHERE requirementPackages.id = @0
      ORDER BY
        co_author_person.surname ASC,
        co_author_person.given_name ASC,
        co_author.hsa_id ASC
    `,
    [id],
  )
  return mapRequirementPackageProjection(rows)[0] ?? null
}

export async function listRequirementPackages(
  db: SqlServerDatabase,
  options: { includeArchived?: boolean; includeIds?: number[] } = {},
): Promise<RequirementPackageRow[]> {
  const params: number[] = [options.includeArchived ? 1 : 0]
  const conditions = ['@0 = 1 OR requirementPackages.is_archived = 0']
  const includeIds = [...new Set(options.includeIds ?? [])].filter(
    id => Number.isInteger(id) && id > 0,
  )
  if (includeIds.length > 0) {
    const placeholders = includeIds.map(id => {
      params.push(id)
      return `@${params.length - 1}`
    })
    conditions.push(`requirementPackages.id IN (${placeholders.join(', ')})`)
  }

  const rows = (await db.query(
    `
      SELECT
        requirementPackages.id AS id,
        requirementPackages.name AS name,
        requirementPackages.purpose_and_scope AS purposeAndScope,
        requirementPackages.lead_hsa_id AS leadHsaId,
        lead_person.given_name AS leadGivenName,
        lead_person.middle_name AS leadMiddleName,
        lead_person.surname AS leadSurname,
        lead_person.email AS leadEmail,
        requirementPackages.is_archived AS isArchived,
        requirementPackages.created_at AS createdAt,
        requirementPackages.updated_at AS updatedAt,
        co_author.hsa_id AS coAuthorHsaId,
        co_author_person.given_name AS coAuthorGivenName,
        co_author_person.middle_name AS coAuthorMiddleName,
        co_author_person.surname AS coAuthorSurname,
        co_author_person.email AS coAuthorEmail,
        co_author.created_at AS coAuthorCreatedAt
      FROM requirement_packages AS requirementPackages
      INNER JOIN requirement_responsibility_people AS lead_person
        ON lead_person.hsa_id = requirementPackages.lead_hsa_id
      LEFT JOIN requirement_package_co_authors AS co_author
        ON co_author.requirement_package_id = requirementPackages.id
      LEFT JOIN requirement_responsibility_people AS co_author_person
        ON co_author_person.hsa_id = co_author.hsa_id
      WHERE ${conditions.map(condition => `(${condition})`).join(' OR ')}
      ORDER BY
        requirementPackages.is_archived ASC,
        requirementPackages.name ASC,
        requirementPackages.id ASC,
        co_author_person.surname ASC,
        co_author_person.given_name ASC,
        co_author.hsa_id ASC
    `,
    params,
  )) as Record<string, unknown>[]
  return mapRequirementPackageProjection(rows)
}

function mapSpecificationRequirementPackageRows(
  rows: Array<Record<string, unknown>>,
): SpecificationRequirementPackageRow[] {
  return rows.map(row => ({
    id: Number(row.id),
    name: String(row.name ?? ''),
    purposeAndScope:
      row.purposeAndScope == null ? null : String(row.purposeAndScope),
  }))
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_[]/gu, match => `\\${match}`)
}

const specificationRequirementPackageMembershipCte = `
  WITH specification_requirement_packages AS (
    SELECT DISTINCT
      requirement_package.id AS id,
      requirement_package.name AS name,
      requirement_package.purpose_and_scope AS purposeAndScope
    FROM current_requirement_applications AS specification_item
    INNER JOIN requirement_versions AS current_version
      ON current_version.requirement_id = specification_item.requirement_id
     AND current_version.requirement_status_id = @1
    INNER JOIN requirement_version_requirement_packages AS package_link
      ON package_link.requirement_version_id = current_version.id
    INNER JOIN requirement_packages AS requirement_package
      ON requirement_package.id = package_link.requirement_package_id
     AND requirement_package.is_archived = 0
    WHERE specification_item.requirements_specification_id = @0
  )
`

export async function listSpecificationRequirementPackagePage(
  db: SqlServerDatabase,
  specificationId: number,
  options: ListSpecificationRequirementPackagePageOptions,
): Promise<SpecificationRequirementPackageRow[]> {
  const parameters: unknown[] = [
    specificationId,
    STATUS_PUBLISHED,
    options.limit,
  ]
  const conditions: string[] = []
  if (options.search) {
    parameters.push(`%${escapeLike(options.search)}%`)
    conditions.push(
      `requirement_package.name LIKE @${parameters.length - 1} ESCAPE '\\'`,
    )
  }
  if (options.after) {
    parameters.push(options.after.name, options.after.id)
    const nameParameter = `@${parameters.length - 2}`
    const idParameter = `@${parameters.length - 1}`
    conditions.push(
      `(requirement_package.name > ${nameParameter} OR (requirement_package.name = ${nameParameter} AND requirement_package.id > ${idParameter}))`,
    )
  }

  const rows = (await db.query(
    `
      ${specificationRequirementPackageMembershipCte}
      SELECT TOP (@2)
        requirement_package.id AS id,
        requirement_package.name AS name,
        requirement_package.purposeAndScope AS purposeAndScope
      FROM specification_requirement_packages AS requirement_package
      ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY requirement_package.name ASC, requirement_package.id ASC
    `,
    parameters,
  )) as Array<Record<string, unknown>>

  return mapSpecificationRequirementPackageRows(rows)
}

export async function resolveSpecificationRequirementPackages(
  db: SqlServerDatabase,
  specificationId: number,
  includeIds: number[],
): Promise<SpecificationRequirementPackageRow[]> {
  if (includeIds.length === 0) return []
  const parameters: unknown[] = [specificationId, STATUS_PUBLISHED]
  const placeholders = includeIds.map(id => {
    parameters.push(id)
    return `@${parameters.length - 1}`
  })
  const rows = (await db.query(
    `
      ${specificationRequirementPackageMembershipCte}
      SELECT
        requirement_package.id AS id,
        requirement_package.name AS name,
        requirement_package.purposeAndScope AS purposeAndScope
      FROM specification_requirement_packages AS requirement_package
      WHERE requirement_package.id IN (${placeholders.join(', ')})
      ORDER BY requirement_package.name ASC, requirement_package.id ASC
    `,
    parameters,
  )) as Array<Record<string, unknown>>

  return mapSpecificationRequirementPackageRows(rows)
}

export async function countLinkedRequirementsByPackage(
  db: SqlServerDatabase,
): Promise<Record<number, number>> {
  const rows = await db.query(`
    SELECT
      requirement_package_id AS requirementPackageId,
      COUNT(DISTINCT requirement_id) AS count
    FROM requirement_version_requirement_packages AS links
    INNER JOIN requirement_versions AS versions
      ON links.requirement_version_id = versions.id
    WHERE versions.requirement_status_id = ${STATUS_PUBLISHED}
    GROUP BY requirement_package_id
  `)
  const counts: Record<number, number> = {}
  for (const row of rows as Array<{
    count: number
    requirementPackageId: number
  }>) {
    counts[row.requirementPackageId] = row.count
  }
  return counts
}

export async function getLinkedRequirementsForPackage(
  db: SqlServerDatabase,
  requirementPackageId: number,
): Promise<LinkedRequirementRow[]> {
  const rows = (await db.query(
    `
      SELECT
        requirements.id AS id,
        requirements.unique_id AS uniqueId,
        requirement_versions.description AS description,
        requirement_versions.version_number AS versionNumber,
        requirement_versions.requirement_status_id AS statusId,
        requirement_versions.archive_initiated_at AS archiveInitiatedAt,
        requirement_statuses.name_sv AS statusNameSv,
        requirement_statuses.name_en AS statusNameEn,
        requirement_statuses.color AS statusColor,
        requirement_statuses.icon_name AS statusIconName
      FROM requirement_version_requirement_packages AS links
      INNER JOIN requirement_versions
        ON links.requirement_version_id = requirement_versions.id
      INNER JOIN requirements
        ON requirement_versions.requirement_id = requirements.id
      LEFT JOIN requirement_statuses
        ON requirement_versions.requirement_status_id = requirement_statuses.id
      WHERE links.requirement_package_id = @0
        AND requirement_versions.requirement_status_id = ${STATUS_PUBLISHED}
      ORDER BY requirements.unique_id ASC
    `,
    [requirementPackageId],
  )) as LinkedRequirementDbRow[]
  return rows.map(row => ({
    ...row,
    archiveInitiatedAt:
      row.archiveInitiatedAt == null
        ? null
        : toIsoString(row.archiveInitiatedAt as Date | string),
  })) as LinkedRequirementRow[]
}

export async function getRequirementPackageById(
  db: SqlServerDatabase,
  id: number,
): Promise<RequirementPackageRow | null> {
  return getRequirementPackageRowById(db, id)
}

export async function getRequirementPackageUsage(
  db: SqlServerDatabase,
  id: number,
): Promise<RequirementPackageUsage> {
  const [row] = (await db.query(
    `
      SELECT
        (
          SELECT COUNT(DISTINCT versions.requirement_id)
          FROM requirement_version_requirement_packages AS links
          INNER JOIN requirement_versions AS versions
            ON links.requirement_version_id = versions.id
          WHERE links.requirement_package_id = @0
            AND versions.requirement_status_id = ${STATUS_PUBLISHED}
        ) AS libraryRequirementCount,
        (
          SELECT COUNT(DISTINCT links.answer_id)
          FROM requirement_selection_answer_packages AS links
          WHERE links.requirement_package_id = @0
        ) AS answerLinkCount
    `,
    [id],
  )) as Array<{
    answerLinkCount: number
    libraryRequirementCount: number
  }>
  return {
    answerLinkCount: Number(row?.answerLinkCount ?? 0),
    libraryRequirementCount: Number(row?.libraryRequirementCount ?? 0),
  }
}

export async function createRequirementPackage(
  db: SqlServerDatabase | QueryExecutor,
  data: {
    leadHsaId: string
    leadPerson?: RequirementResponsibilityPersonRecord
    name: string
    purposeAndScope: string
  },
  options: { useExistingTransaction?: boolean } = {},
): Promise<RequirementPackageRow> {
  const now = new Date()
  const leadPerson = data.leadPerson
  const insertPackage = async (executor: QueryExecutor) => {
    const rows = await executor.query(
      `
        INSERT INTO requirement_packages (
          name,
          purpose_and_scope,
          lead_hsa_id,
          is_archived,
          created_at,
          updated_at
        )
        OUTPUT
          inserted.id AS id,
          inserted.name AS name,
          inserted.purpose_and_scope AS purposeAndScope,
          inserted.lead_hsa_id AS leadHsaId,
          inserted.is_archived AS isArchived,
          inserted.created_at AS createdAt,
          inserted.updated_at AS updatedAt
        VALUES (@0, @1, @2, 0, @3, @3)
      `,
      [data.name, data.purposeAndScope, data.leadHsaId, now],
    )
    const inserted = rows[0] as Record<string, unknown>
    const requirementPackageId = inserted.id as number
    return (
      (await getRequirementPackageRowById(executor, requirementPackageId)) ??
      mapRequirementPackageRow({
        ...inserted,
        leadGivenName: leadPerson?.givenName ?? null,
        leadMiddleName: leadPerson?.middleName ?? null,
        leadSurname: leadPerson?.surname ?? null,
      })
    )
  }

  const createWithResponsibilityPeople = async (executor: QueryExecutor) => {
    if (leadPerson) {
      await upsertRequirementResponsibilityPerson(executor, leadPerson)
    }
    return insertPackage(executor)
  }

  if (
    leadPerson &&
    !options.useExistingTransaction &&
    canStartTransaction(db)
  ) {
    return db.transaction(async manager => {
      return createWithResponsibilityPeople(manager)
    })
  }

  return leadPerson ? createWithResponsibilityPeople(db) : insertPackage(db)
}

export async function updateRequirementPackage(
  db: SqlServerDatabase,
  id: number,
  data: {
    leadHsaId?: string
    leadPerson?: RequirementResponsibilityPersonRecord
    name?: string
    purposeAndScope?: string
  },
): Promise<RequirementPackageRow | undefined> {
  const leadPerson = data.leadPerson
  if (data.leadHsaId !== undefined || leadPerson) {
    return stewardshipTransaction(
      db,
      async (manager, markWriteStarted) => {
        const oldRows = (await manager.query(
          `
          SELECT lead_hsa_id AS leadHsaId
          FROM requirement_packages WITH (UPDLOCK, HOLDLOCK)
          WHERE id = @0
        `,
          [id],
        )) as Array<{ leadHsaId: string }>
        if (oldRows.length === 0) return undefined

        if (data.leadHsaId !== undefined) {
          const coAuthorRows = (await manager.query(
            `
            SELECT TOP (1) requirement_package_id AS requirementPackageId
            FROM requirement_package_co_authors WITH (UPDLOCK, HOLDLOCK)
            WHERE requirement_package_id = @0
              AND hsa_id = @1
          `,
            [id, data.leadHsaId.trim()],
          )) as Array<{ requirementPackageId: number }>
          if (coAuthorRows.length > 0) {
            throw validationError(
              'Package lead cannot also be package co-author',
              { reason: 'package_lead_cannot_be_co_author' },
            )
          }
        }

        markWriteStarted()
        if (leadPerson) {
          await upsertRequirementResponsibilityPerson(manager, leadPerson)
        }
        const updated = await updateRequirementPackageFields(
          manager,
          id,
          data,
          markWriteStarted,
        )
        await cleanupUnassignedRequirementResponsibilityPeople(manager, [
          ...(data.leadHsaId === undefined
            ? []
            : oldRows.map(row => row.leadHsaId)),
        ])
        return updated
      },
      'SERIALIZABLE',
    )
  }

  return updateRequirementPackageFields(db, id, data)
}

async function updateRequirementPackageFields(
  db: QueryExecutor,
  id: number,
  data: {
    leadHsaId?: string
    leadPerson?: RequirementResponsibilityPersonRecord
    name?: string
    purposeAndScope?: string
  },
  markWriteStarted?: () => void,
): Promise<RequirementPackageRow | undefined> {
  const sets: string[] = []
  const params: Array<string | number | Date | null> = []

  if (data.name !== undefined) {
    params.push(data.name)
    sets.push(`name = @${params.length - 1}`)
  }
  if (data.purposeAndScope !== undefined) {
    params.push(data.purposeAndScope)
    sets.push(`purpose_and_scope = @${params.length - 1}`)
  }
  if (data.leadHsaId !== undefined) {
    params.push(data.leadHsaId)
    sets.push(`lead_hsa_id = @${params.length - 1}`)
  }

  params.push(new Date())
  sets.push(`updated_at = @${params.length - 1}`)
  params.push(id)

  const update = () =>
    db.query<{ id: number }[]>(
      `
      UPDATE requirement_packages
      SET ${sets.join(', ')}
      OUTPUT INSERTED.id AS id
      WHERE id = @${params.length - 1}
    `,
      params,
    )
  if (markWriteStarted) await update()
  else {
    await stewardshipStatement(update, rows => Boolean(rows?.length))
    getStewardshipAttempt()?.setStage('readback')
  }
  return (await getRequirementPackageRowById(db, id)) ?? undefined
}

async function insertRequirementPackageCoAuthors(
  db: QueryExecutor,
  requirementPackageId: number,
  coAuthorHsaIds: string[],
  createdBy: { displayName: string | null; hsaId: string | null } | undefined,
  createdAt = new Date(),
): Promise<void> {
  for (const hsaId of coAuthorHsaIds) {
    await db.query(
      `
        INSERT INTO requirement_package_co_authors (
          requirement_package_id,
          hsa_id,
          created_at,
          created_by_hsa_id,
          created_by_display_name
        )
        SELECT @0, @1, @2, @3, @4
        WHERE NOT EXISTS (
          SELECT 1
          FROM requirement_package_co_authors
          WHERE requirement_package_id = @0
            AND hsa_id = @1
        )
      `,
      [
        requirementPackageId,
        hsaId,
        createdAt,
        createdBy?.hsaId ?? null,
        createdBy?.displayName ?? null,
      ],
    )
  }
}

async function syncRequirementPackageCoAuthors(
  db: QueryExecutor,
  requirementPackageId: number,
  nextHsaIds: string[],
  changedBy: { displayName: string | null; hsaId: string | null } | undefined,
  coAuthorPeople: RequirementResponsibilityPersonRecord[],
): Promise<string[]> {
  const existingRows = (await db.query(
    `
      SELECT hsa_id AS hsaId
      FROM requirement_package_co_authors
      WHERE requirement_package_id = @0
    `,
    [requirementPackageId],
  )) as Array<{ hsaId: string }>
  const existingIds = existingRows.map(row => row.hsaId)
  const nextIdSet = new Set(nextHsaIds)
  const existingIdSet = new Set(existingIds)
  const removedIds = existingIds.filter(hsaId => !nextIdSet.has(hsaId))
  const addedIds = nextHsaIds.filter(hsaId => !existingIdSet.has(hsaId))

  if (!verifiedPeopleCoverAddedAssignments(addedIds, coAuthorPeople)) {
    throw validationError(
      'Verification evidence is required for every added requirement package co-author',
      { reason: 'requirement_responsibility_person_evidence_required' },
    )
  }

  if (removedIds.length > 0) {
    const placeholders = removedIds
      .map((_, index) => `@${index + 1}`)
      .join(', ')
    await db.query(
      `
        DELETE FROM requirement_package_co_authors
        WHERE requirement_package_id = @0
          AND hsa_id IN (${placeholders})
      `,
      [requirementPackageId, ...removedIds],
    )
  }

  await insertRequirementPackageCoAuthors(
    db,
    requirementPackageId,
    addedIds,
    changedBy,
  )

  return removedIds
}

export async function replaceRequirementPackageCoAuthors(
  db: SqlServerDatabase,
  requirementPackageId: number,
  data: {
    changedBy?: { displayName: string | null; hsaId: string | null }
    coAuthorHsaIds: string[]
    coAuthorPeople?: RequirementResponsibilityPersonRecord[]
  },
): Promise<
  { coAuthorHsaIds: string[]; requirementPackageId: number } | undefined
> {
  return stewardshipTransaction(
    db,
    async (manager, markWriteStarted) => {
      const packageRows = (await manager.query(
        `
        SELECT lead_hsa_id AS leadHsaId
        FROM requirement_packages WITH (UPDLOCK, HOLDLOCK)
        WHERE id = @0
      `,
        [requirementPackageId],
      )) as Array<{ leadHsaId: string }>
      const requirementPackage = packageRows[0]
      if (!requirementPackage) return undefined

      const coAuthorHsaIds = uniqueHsaIds(data.coAuthorHsaIds)
      const normalizedLeadHsaId = normalizeHsaIdForComparison(
        requirementPackage.leadHsaId,
      )
      const normalizedCoAuthorHsaIds = coAuthorHsaIds.map(
        normalizeHsaIdForComparison,
      )
      if (normalizedCoAuthorHsaIds.includes(normalizedLeadHsaId)) {
        throw validationError('Package lead cannot also be package co-author', {
          reason: 'package_lead_cannot_be_co_author',
        })
      }

      const coAuthorHsaIdSet = new Set(normalizedCoAuthorHsaIds)
      for (const coAuthorPerson of data.coAuthorPeople ?? []) {
        if (
          !coAuthorHsaIdSet.has(
            normalizeHsaIdForComparison(coAuthorPerson.hsaId),
          )
        ) {
          throw validationError(
            'Requirement package co-author person must match a co-author HSA-id',
            { reason: 'co_author_person_hsa_id_mismatch' },
          )
        }
        markWriteStarted()
        await upsertRequirementResponsibilityPerson(manager, coAuthorPerson)
      }

      markWriteStarted()
      const removedHsaIds = await syncRequirementPackageCoAuthors(
        manager,
        requirementPackageId,
        coAuthorHsaIds,
        data.changedBy,
        data.coAuthorPeople ?? [],
      )
      await cleanupUnassignedRequirementResponsibilityPeople(
        manager,
        removedHsaIds,
      )

      return { coAuthorHsaIds, requirementPackageId }
    },
    'SERIALIZABLE',
  )
}

async function setRequirementPackageArchived(
  db: QueryExecutor,
  id: number,
  isArchived: boolean,
  inTransaction = false,
): Promise<RequirementPackageRow | undefined> {
  const update = () =>
    db.query<{ id: number }[]>(
      `
      UPDATE requirement_packages
      SET is_archived = @0, updated_at = @1
      OUTPUT INSERTED.id AS id
      WHERE id = @2
    `,
      [isArchived ? 1 : 0, new Date(), id],
    )
  if (inTransaction) await update()
  else {
    await stewardshipStatement(update, rows => Boolean(rows?.length))
    getStewardshipAttempt()?.setStage('readback')
  }
  return (await getRequirementPackageRowById(db, id)) ?? undefined
}

export async function archiveRequirementPackage(
  db: SqlServerDatabase,
  id: number,
): Promise<RequirementPackageMutationResult | undefined> {
  return stewardshipTransaction(db, async (manager, markWriteStarted) => {
    markWriteStarted()
    const cleanup = await cleanupRequirementSelectionPackageLinks(manager, [id])
    const requirementPackage = await setRequirementPackageArchived(
      manager,
      id,
      true,
      true,
    )
    return requirementPackage ? { cleanup, requirementPackage } : undefined
  })
}

export async function reactivateRequirementPackage(
  db: SqlServerDatabase,
  id: number,
): Promise<RequirementPackageRow | undefined> {
  return setRequirementPackageArchived(db, id, false)
}

export async function deleteRequirementPackage(
  db: SqlServerDatabase,
  id: number,
): Promise<{
  cleanup: RequirementSelectionCleanupResult
  deletedCount: number
}> {
  return stewardshipTransaction(db, async (manager, markWriteStarted) => {
    const assignmentRows = (await manager.query(
      `
        SELECT lead_hsa_id AS hsaId
        FROM requirement_packages
        WHERE id = @0
        UNION
        SELECT hsa_id AS hsaId
        FROM requirement_package_co_authors
        WHERE requirement_package_id = @0
      `,
      [id],
    )) as Array<{ hsaId: string }>
    const deletableRows = (await manager.query(
      `
        SELECT requirement_package.id AS id
        FROM requirement_packages AS requirement_package
        WHERE requirement_package.id = @0
          AND NOT EXISTS (
            SELECT 1
            FROM requirement_version_requirement_packages AS links
            WHERE links.requirement_package_id = requirement_package.id
          )
      `,
      [id],
    )) as Array<{ id: number }>
    if (deletableRows.length === 0) {
      return {
        cleanup: emptyRequirementSelectionCleanup(),
        deletedCount: 0,
      }
    }
    markWriteStarted()
    const cleanup = await cleanupRequirementSelectionPackageLinks(manager, [id])
    const rows = await manager.query(
      `
        DELETE FROM requirement_packages
        OUTPUT deleted.id AS id
        WHERE id = @0
      `,
      [id],
    )
    await cleanupUnassignedRequirementResponsibilityPeople(
      manager,
      assignmentRows.map(row => row.hsaId),
    )
    return { cleanup, deletedCount: rows.length }
  })
}
