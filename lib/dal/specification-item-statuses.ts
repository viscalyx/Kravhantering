import type { SqlServerExecutor } from '@/lib/db'
import { conflictError } from '@/lib/requirements/errors'
import {
  DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
  DEVIATED_SPECIFICATION_ITEM_STATUS_ID,
  isSystemSpecificationItemStatusId,
} from '@/lib/specification-item-status-constants'
import {
  type SpecificationItemStatusEntity,
  specificationItemStatusEntity,
} from '@/lib/typeorm/entities'
import {
  markAdministrationWrite,
  observeAdministrationReadback,
} from './observed-administration-write'

export interface SpecificationItemStatusRow {
  color: string
  descriptionEn: string | null
  descriptionSv: string | null
  iconName: string | null
  id: number
  nameEn: string
  nameSv: string
  sortOrder: number
}

interface LinkedSpecificationRow {
  requirementCount: number
  specificationId: number
  specificationName: string
}

export type { LinkedSpecificationRow }

function map(row: SpecificationItemStatusEntity): SpecificationItemStatusRow {
  return {
    color: row.color,
    descriptionEn: row.descriptionEn,
    descriptionSv: row.descriptionSv,
    iconName: row.iconName ?? null,
    id: row.id,
    nameEn: row.nameEn,
    nameSv: row.nameSv,
    sortOrder: row.sortOrder,
  }
}

export async function listSpecificationItemStatuses(
  db: SqlServerExecutor,
): Promise<SpecificationItemStatusRow[]> {
  const rows = await db
    .getRepository(specificationItemStatusEntity)
    .find({ order: { sortOrder: 'ASC' } })
  return rows.filter(row => isSystemSpecificationItemStatusId(row.id)).map(map)
}

export async function getSpecificationItemStatusById(
  db: SqlServerExecutor,
  id: number,
): Promise<SpecificationItemStatusRow | null> {
  if (!isSystemSpecificationItemStatusId(id)) {
    return null
  }
  const row = await db
    .getRepository(specificationItemStatusEntity)
    .findOne({ where: { id } })
  return row ? map(row) : null
}

export async function countLinkedSpecificationItems(
  db: SqlServerExecutor,
): Promise<Record<number, number>> {
  const rows = await db.query(`
    SELECT
      linked.statusId,
      SUM(linked.count) AS count
    FROM (
      SELECT
        specification_item_status_id AS statusId,
        COUNT(*) AS count
      FROM requirements_specification_items
      GROUP BY specification_item_status_id

      UNION ALL

      SELECT
        specification_item_status_id AS statusId,
        COUNT(*) AS count
      FROM specification_local_requirements
      GROUP BY specification_item_status_id
    ) linked
    GROUP BY linked.statusId
  `)
  const counts: Record<number, number> = {}
  for (const row of rows as Array<{
    count: number
    statusId: number
  }>) {
    counts[row.statusId] = row.count
  }
  return counts
}

export async function getLinkedSpecificationItems(
  db: SqlServerExecutor,
  statusId: number,
): Promise<LinkedSpecificationRow[]> {
  return db.query(
    `
      SELECT
        linked.specificationId,
        linked.specificationName,
        SUM(linked.requirementCount) AS requirementCount
      FROM (
        SELECT
          requirements_specifications.id AS specificationId,
          requirements_specifications.name AS specificationName,
          COUNT(*) AS requirementCount
        FROM requirements_specification_items
        INNER JOIN requirements_specifications
          ON requirements_specifications.id = requirements_specification_items.requirements_specification_id
        WHERE requirements_specification_items.specification_item_status_id = @0
        GROUP BY requirements_specifications.id, requirements_specifications.name

        UNION ALL

        SELECT
          requirements_specifications.id AS specificationId,
          requirements_specifications.name AS specificationName,
          COUNT(*) AS requirementCount
        FROM specification_local_requirements
        INNER JOIN requirements_specifications
          ON requirements_specifications.id = specification_local_requirements.specification_id
        WHERE specification_local_requirements.specification_item_status_id = @0
        GROUP BY requirements_specifications.id, requirements_specifications.name
      ) linked
      GROUP BY linked.specificationId, linked.specificationName
      ORDER BY linked.specificationName ASC
    `,
    [statusId],
  )
}

export async function updateSpecificationItemStatus(
  db: SqlServerExecutor,
  id: number,
  data: {
    nameSv?: string
    nameEn?: string
    descriptionSv?: string | null
    descriptionEn?: string | null
    color?: string
    iconName?: string | null
    sortOrder?: number
  },
): Promise<SpecificationItemStatusRow | undefined> {
  if (!isSystemSpecificationItemStatusId(id)) {
    throw conflictError('Only system usage statuses can be edited')
  }

  const { sortOrder, ...rest } = data
  const isLockedSortOrder =
    id === DEFAULT_SPECIFICATION_ITEM_STATUS_ID ||
    id === DEVIATED_SPECIFICATION_ITEM_STATUS_ID
  const safeSortOrder = isLockedSortOrder ? undefined : sortOrder

  const patch: Partial<SpecificationItemStatusEntity> = {}
  if (rest.nameSv !== undefined) patch.nameSv = rest.nameSv
  if (rest.nameEn !== undefined) patch.nameEn = rest.nameEn
  if (rest.descriptionSv !== undefined) patch.descriptionSv = rest.descriptionSv
  if (rest.descriptionEn !== undefined) patch.descriptionEn = rest.descriptionEn
  if (rest.color !== undefined) patch.color = rest.color
  if (rest.iconName !== undefined) patch.iconName = rest.iconName
  if (safeSortOrder !== undefined) patch.sortOrder = safeSortOrder

  const repository = db.getRepository(specificationItemStatusEntity)
  if (Object.keys(patch).length > 0) {
    markAdministrationWrite()
    await repository.update(id, patch)
  }
  observeAdministrationReadback()
  const row = await repository.findOne({ where: { id } })
  return row ? map(row) : undefined
}
