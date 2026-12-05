import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canAuthorSpecification,
  canManageSpecificationAssignments,
  createLibraryItemRef,
  createSpecification,
  createSpecificationLocalItemRef,
  createSpecificationLocalRequirement,
  createSpecificationLocalRequirementsBatch,
  createSpecificationLocalRequirementsBatchWithExecutor,
  createSpecificationNeedsReference,
  deleteLibrarySpecificationItemsByIds,
  deleteSpecification,
  deleteSpecificationLocalRequirement,
  deleteSpecificationLocalRequirementsByIds,
  deleteSpecificationNeedsReference,
  findSpecificationNeedsReferenceIdentity,
  getLibrarySpecificationItemMetadata,
  getOrCreateSpecificationNeedsReference,
  getPublishedVersionIdForRequirement,
  getSpecificationByCode,
  getSpecificationById,
  getSpecificationForbiddenSummaryByCode,
  getSpecificationForbiddenSummaryById,
  getSpecificationItemById,
  getSpecificationItemByRef,
  getSpecificationLocalRequirementDetail,
  getSpecificationNeedsReference,
  graduateSpecificationLocalRequirementToLibrary,
  isSpecificationCodeTaken,
  linkRequirementsToSpecificationAtomically,
  listSpecificationCoAuthorHsaIds,
  listSpecificationCoAuthors,
  listSpecificationNeedsReferences,
  listSpecifications,
  listSpecificationsForActor,
  listSpecificationsForActorCatalog,
  listSpecificationTraceabilityItems,
  parseSpecificationItemRef,
  replaceSpecificationCoAuthors,
  unlinkRequirementsFromSpecification,
  updateSpecification,
  updateSpecificationItemFields,
  updateSpecificationLocalRequirement,
  updateSpecificationLocalRequirementFields,
  updateSpecificationNeedsReference,
  updateSpecificationResponsible,
  updateSpecificationWithExecutor,
} from '@/lib/dal/requirements-specifications'
import { ARRAY_INPUT_MAX_ITEMS } from '@/lib/http/validation'
import { DEFAULT_SPECIFICATION_ITEM_STATUS_ID } from '@/lib/specification-item-status-constants'
import { withEditableAgreementState } from '../support/editable-agreement-database'

const adminActor = { hsaId: 'SE5560000001-admin1', roles: ['Admin'] }

function createSqlServerDb() {
  const query =
    vi.fn<(sql: string, parameters?: unknown[]) => Promise<unknown[]>>()
  const getRepository = vi.fn()
  const guardedQuery = withEditableAgreementState(query)
  const transaction = vi.fn(async (...args: unknown[]) => {
    const callback =
      typeof args[0] === 'function'
        ? args[0]
        : typeof args[1] === 'function'
          ? args[1]
          : null
    if (!callback) throw new Error('Missing transaction callback')
    return (callback as (manager: unknown) => unknown)({ query: guardedQuery })
  })
  const db = {
    getRepository,
    query: guardedQuery,
    transaction,
  } as unknown as Parameters<typeof listSpecifications>[0]

  return { db, query, transaction }
}

function specificationCatalogRow(overrides: Record<string, unknown> = {}) {
  return {
    businessNeedsReference: null,
    createdAt: new Date('2026-04-20T10:00:00.000Z'),
    governanceObjectTypeNameEn: null,
    governanceObjectTypeNameSv: null,
    id: 1,
    implementationTypeNameEn: null,
    implementationTypeNameSv: null,
    itemCount: 0,
    lifecycleStatusNameEn: null,
    lifecycleStatusNameSv: null,
    name: 'Specification',
    responsibleGivenName: 'Ada',
    responsibleHsaId: 'SE5560000001-ada1',
    responsibleMiddleName: null,
    responsibleSurname: 'Admin',
    specificationCode: 'SPEC-001',
    specificationGovernanceObjectTypeId: null,
    specificationImplementationTypeId: null,
    specificationLifecycleStatusId: null,
    updatedAt: new Date('2026-04-21T10:00:00.000Z'),
    ...overrides,
  }
}

describe('requirement application deviation status', () => {
  it.each([
    ['library', updateSpecificationItemFields],
    ['specification-local', updateSpecificationLocalRequirementFields],
  ] as const)(
    'rejects Deviated without approval for a %s requirement',
    async (_kind, update) => {
      const { db, query } = createSqlServerDb()
      query.mockResolvedValueOnce([{ id: 5 }]).mockResolvedValueOnce([])
      await expect(
        update(db as never, 42, { specificationItemStatusId: 5 }),
      ).rejects.toMatchObject({
        code: 'validation',
        message: 'Deviated status requires an approved deviation',
      })
    },
  )
})

describe('requirements-specifications DAL (SQL Server path)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('preserves a nullable usage status in library item metadata', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      {
        needsReference: null,
        needsReferenceId: null,
        specificationItemId: 31,
        specificationItemStatusColor: null,
        specificationItemStatusIconName: null,
        specificationItemStatusId: null,
        specificationItemStatusNameEn: null,
        specificationItemStatusNameSv: null,
      },
    ])

    await expect(
      getLibrarySpecificationItemMetadata(db, 7, 31),
    ).resolves.toMatchObject({
      specificationItemId: 31,
      specificationItemStatusId: null,
    })
  })

  it('lists specifications with combined item counts and sorted requirement areas', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 1,
          specificationCode: 'PKG-001',
          name: 'Specification A',
          specificationGovernanceObjectTypeId: 4,
          specificationImplementationTypeId: 2,
          specificationLifecycleStatusId: 3,
          businessNeedsReference: 'Strategic need',
          responsibleHsaId: 'SE5560000001-ada1',
          responsibleGivenName: 'Ada',
          responsibleMiddleName: null,
          responsibleSurname: 'Admin',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
          governanceObjectTypeNameSv: 'Plattform',
          governanceObjectTypeNameEn: 'Platform',
          implementationTypeNameSv: 'Införande',
          implementationTypeNameEn: 'Implementation',
          lifecycleStatusNameSv: 'Planerad',
          lifecycleStatusNameEn: 'Planned',
          itemCount: 3,
        },
      ])
      .mockResolvedValueOnce([
        { specificationId: 1, areaId: 8, areaName: 'Security' },
      ])
      .mockResolvedValueOnce([
        { specificationId: 1, hsaId: 'SE5560000001-coauthor1' },
        { specificationId: 1, hsaId: 'SE5560000001-coauthor1' },
      ])

    const result = await listSpecifications(db)

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'INNER JOIN requirements_specifications specification_record',
      ),
      [],
    )
    expect(String(query.mock.calls[1]?.[0])).toContain(
      'FROM selected_specifications',
    )
    expect(query.mock.calls[1]?.[1]).toEqual([])
    expect(String(query.mock.calls[2]?.[0])).toContain(
      'INNER JOIN specification_co_authors AS co_author',
    )
    expect(query.mock.calls[2]?.[1]).toEqual([])
    expect(query).toHaveBeenCalledTimes(3)
    expect(result).toEqual([
      {
        id: 1,
        specificationCode: 'PKG-001',
        name: 'Specification A',
        specificationGovernanceObjectTypeId: 4,
        specificationImplementationTypeId: 2,
        specificationLifecycleStatusId: 3,
        businessNeedsReference: 'Strategic need',
        responsibleHsaId: 'SE5560000001-ada1',
        responsibleDisplayName: 'Ada Admin',
        createdAt: '2026-04-20T10:00:00.000Z',
        updatedAt: '2026-04-21T10:00:00.000Z',
        governanceObjectType: {
          id: 4,
          nameSv: 'Plattform',
          nameEn: 'Platform',
        },
        implementationType: {
          id: 2,
          nameSv: 'Införande',
          nameEn: 'Implementation',
        },
        lifecycleStatus: {
          id: 3,
          nameSv: 'Planerad',
          nameEn: 'Planned',
        },
        itemCount: 3,
        requirementAreas: [{ id: 8, name: 'Security' }],
      },
    ])
  })

  it('maps ordered, deduplicated relationships for multiple specifications', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        specificationCatalogRow({
          id: 2,
          name: 'Specification A',
          specificationCode: 'SPEC-002',
        }),
        specificationCatalogRow({
          id: 1,
          name: 'Specification B',
        }),
      ])
      .mockResolvedValueOnce([
        { areaId: 9, areaName: 'Alpha', specificationId: 2 },
        { areaId: 9, areaName: 'Alpha', specificationId: 2 },
        { areaId: 3, areaName: 'Zulu', specificationId: 2 },
        { areaId: 8, areaName: 'Beta', specificationId: 1 },
        { areaId: 2, areaName: 'Delta', specificationId: 1 },
      ])
      .mockResolvedValueOnce([
        { hsaId: 'SE5560000001-alpha1', specificationId: 1 },
        { hsaId: 'SE5560000001-zulu1', specificationId: 1 },
        { hsaId: 'SE5560000001-beta1', specificationId: 2 },
        { hsaId: 'SE5560000001-beta1', specificationId: 2 },
        { hsaId: 'SE5560000001-gamma1', specificationId: 2 },
      ])

    const catalog = await listSpecificationsForActorCatalog(db, {
      actorHsaId: null,
      canReadAll: true,
    })

    expect(
      catalog.specifications.map(specification => specification.id),
    ).toEqual([2, 1])
    expect(
      catalog.specifications.map(
        specification => specification.requirementAreas,
      ),
    ).toEqual([
      [
        { id: 9, name: 'Alpha' },
        { id: 3, name: 'Zulu' },
      ],
      [
        { id: 8, name: 'Beta' },
        { id: 2, name: 'Delta' },
      ],
    ])
    expect(catalog.coAuthorHsaIdsBySpecification).toEqual(
      new Map([
        [1, ['SE5560000001-alpha1', 'SE5560000001-zulu1']],
        [2, ['SE5560000001-beta1', 'SE5560000001-gamma1']],
      ]),
    )
  })

  it('normalizes incomplete catalog metadata without inventing values', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        specificationCatalogRow({
          createdAt: null,
          governanceObjectTypeNameSv: 'Plattform',
          id: 7,
          implementationTypeNameSv: 'Införande',
          itemCount: 'not-a-number',
          lifecycleStatusNameSv: 'Planerad',
          responsibleGivenName: null,
          specificationGovernanceObjectTypeId: 4,
          specificationImplementationTypeId: 2,
          specificationLifecycleStatusId: 3,
          updatedAt: null,
        }),
      ])
      .mockResolvedValueOnce([
        { areaId: 8, areaName: null, specificationId: 7 },
      ])
      .mockResolvedValueOnce([])

    await expect(listSpecifications(db)).resolves.toEqual([
      expect.objectContaining({
        createdAt: '',
        governanceObjectType: { id: 4, nameEn: '', nameSv: 'Plattform' },
        implementationType: { id: 2, nameEn: '', nameSv: 'Införande' },
        itemCount: 0,
        lifecycleStatus: { id: 3, nameEn: '', nameSv: 'Planerad' },
        requirementAreas: [{ id: 8, name: '' }],
        responsibleDisplayName: null,
        updatedAt: '',
      }),
    ])
  })

  it('reuses one actor parameter for specification areas and deduplicated co-authors', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          businessNeedsReference: null,
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          id: 1,
          itemCount: 0,
          name: 'Specification A',
          responsibleGivenName: 'Ada',
          responsibleHsaId: 'SE5560000001-ada1',
          responsibleMiddleName: null,
          responsibleSurname: 'Admin',
          specificationCode: 'SPEC-001',
          specificationGovernanceObjectTypeId: null,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: null,
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { specificationId: 1, hsaId: 'SE5560000001-ada1' },
        { specificationId: 1, hsaId: 'SE5560000001-ada1' },
      ])

    const catalog = await listSpecificationsForActorCatalog(db, {
      actorHsaId: ' SE5560000001-ada1 ',
      canReadAll: false,
    })

    expect(catalog.coAuthorHsaIdsBySpecification.get(1)).toEqual([
      'SE5560000001-ada1',
    ])
    expect(query.mock.calls).toHaveLength(3)
    expect(
      query.mock.calls.every(
        ([sql, parameters]) =>
          String(sql).includes('WITH selected_specifications AS') &&
          parameters?.length === 1 &&
          parameters[0] === 'SE5560000001-ada1',
      ),
    ).toBe(true)
  })

  it('returns an empty actor catalog without running relationship queries', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([])

    await expect(
      listSpecificationsForActorCatalog(db, {
        actorHsaId: 'SE5560000001-empty1',
        canReadAll: false,
      }),
    ).resolves.toEqual({
      coAuthorHsaIdsBySpecification: new Map(),
      specifications: [],
    })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('gets a specification by id with nested metadata', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      {
        id: 2,
        specificationCode: 'PKG-002',
        name: 'Specification B',
        specificationGovernanceObjectTypeId: 1,
        specificationImplementationTypeId: 5,
        specificationLifecycleStatusId: 7,
        businessNeedsReference: null,
        responsibleHsaId: 'SE5560000001-rita1',
        responsibleGivenName: 'Rita',
        responsibleMiddleName: null,
        responsibleSurname: 'Reviewer',
        createdAt: new Date('2026-04-20T09:00:00.000Z'),
        updatedAt: new Date('2026-04-21T09:00:00.000Z'),
        governanceObjectTypeId: 1,
        governanceObjectTypeNameSv: 'Säkerhet',
        governanceObjectTypeNameEn: 'Security',
        implementationTypeId: 5,
        implementationTypeNameSv: 'Anpassning',
        implementationTypeNameEn: 'Customization',
        lifecycleStatusId: 7,
        lifecycleStatusNameSv: 'Pågår',
        lifecycleStatusNameEn: 'In progress',
      },
    ])

    const result = await getSpecificationById(db, 2)

    expect(result).toEqual({
      id: 2,
      specificationCode: 'PKG-002',
      name: 'Specification B',
      specificationGovernanceObjectTypeId: 1,
      specificationImplementationTypeId: 5,
      specificationLifecycleStatusId: 7,
      businessNeedsReference: null,
      responsibleHsaId: 'SE5560000001-rita1',
      responsibleDisplayName: 'Rita Reviewer',
      createdAt: '2026-04-20T09:00:00.000Z',
      updatedAt: '2026-04-21T09:00:00.000Z',
      governanceObjectType: { id: 1, nameSv: 'Säkerhet', nameEn: 'Security' },
      implementationType: {
        id: 5,
        nameSv: 'Anpassning',
        nameEn: 'Customization',
      },
      lifecycleStatus: {
        id: 7,
        nameSv: 'Pågår',
        nameEn: 'In progress',
      },
    })
  })

  it('checks specification code collisions on the SQL Server path', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 9 }]).mockResolvedValueOnce([])

    await expect(isSpecificationCodeTaken(db, 'PKG-009')).resolves.toBe(true)
    await expect(isSpecificationCodeTaken(db, 'PKG-009', 9)).resolves.toBe(
      false,
    )
    query.mockResolvedValueOnce([{ id: 10 }])
    await expect(isSpecificationCodeTaken(db, 'PKG-009', 9)).resolves.toBe(true)
  })

  it('lists specification needs references on the SQL Server path', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      {
        createdAt: new Date('2026-04-20T10:00:00.000Z'),
        description: null,
        id: 4,
        libraryItemCount: 1,
        specificationLocalRequirementCount: 0,
        text: 'Accessibility need',
        updatedAt: new Date('2026-04-20T10:00:00.000Z'),
      },
      {
        createdAt: new Date('2026-04-21T10:00:00.000Z'),
        description: 'Security context',
        id: 8,
        libraryItemCount: 1,
        specificationLocalRequirementCount: 1,
        text: 'Security need',
        updatedAt: new Date('2026-04-22T10:00:00.000Z'),
      },
    ])

    const result = await listSpecificationNeedsReferences(db, 12)

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining(
        'FROM specification_needs_references needs_reference',
      ),
      [12],
    )
    expect(result).toEqual([
      {
        createdAt: '2026-04-20T10:00:00.000Z',
        description: null,
        id: 4,
        libraryItemCount: 1,
        linkedItemCount: 1,
        specificationLocalRequirementCount: 0,
        text: 'Accessibility need',
        updatedAt: '2026-04-20T10:00:00.000Z',
      },
      {
        createdAt: '2026-04-21T10:00:00.000Z',
        description: 'Security context',
        id: 8,
        libraryItemCount: 1,
        linkedItemCount: 2,
        specificationLocalRequirementCount: 1,
        text: 'Security need',
        updatedAt: '2026-04-22T10:00:00.000Z',
      },
    ])
  })

  it('creates and updates specifications using OUTPUT on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: 'Need',
          responsibleHsaId: 'SE5560000001-ada1',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-20T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven Updated',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: null,
          responsibleHsaId: 'SE5560000001-rita1',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven Updated',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: null,
          responsibleHsaId: 'SE5560000001-rita1',
          responsibleGivenName: 'Rita',
          responsibleMiddleName: null,
          responsibleSurname: 'Reviewer',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([])

    const created = await createSpecification(db, {
      specificationCode: 'SPEC-011',
      name: 'Specification Eleven',
      specificationGovernanceObjectTypeId: 2,
      specificationLifecycleStatusId: 4,
      businessNeedsReference: 'Need',
      responsibleHsaId: 'SE5560000001-ada1',
      responsiblePerson: {
        email: 'ada@example.test',
        givenName: 'Ada',
        hsaId: 'SE5560000001-ada1',
        middleName: null,
        surname: 'Admin',
      },
    })
    const updated = await updateSpecification(db, 11, {
      name: 'Specification Eleven Updated',
      businessNeedsReference: null,
      responsibleHsaId: 'SE5560000001-rita1',
      responsiblePerson: {
        email: 'rita@example.test',
        givenName: 'Rita',
        hsaId: 'SE5560000001-rita1',
        middleName: null,
        surname: 'Reviewer',
      },
    })

    expect(created).toMatchObject({
      id: 11,
      specificationCode: 'SPEC-011',
      name: 'Specification Eleven',
      specificationGovernanceObjectTypeId: 2,
      specificationLifecycleStatusId: 4,
      responsibleHsaId: 'SE5560000001-ada1',
      responsibleDisplayName: 'Ada Admin',
    })
    expect(updated).toMatchObject({
      id: 11,
      name: 'Specification Eleven Updated',
      businessNeedsReference: null,
      responsibleHsaId: 'SE5560000001-rita1',
      responsibleDisplayName: 'Rita Reviewer',
    })
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('MERGE INTO requirement_responsibility_people'),
      [
        'SE5560000001-ada1',
        'Ada',
        null,
        'Admin',
        'ada@example.test',
        null,
        expect.any(Date),
      ],
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO requirements_specifications'),
      [
        'SPEC-011',
        'Specification Eleven',
        2,
        null,
        4,
        'Need',
        'SE5560000001-ada1',
        expect.any(Date),
      ],
    )
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('UPDATE requirements_specifications'),
      [
        'Specification Eleven Updated',
        null,
        'SE5560000001-rita1',
        expect.any(Date),
        11,
      ],
    )
  })

  it('validates responsible HSA-id before creating a specification', async () => {
    const { db, query, transaction } = createSqlServerDb()

    await expect(
      createSpecification(db, {
        specificationCode: 'SPEC-012',
        name: 'Specification Twelve',
        specificationLifecycleStatusId: 4,
        responsibleHsaId: ' ',
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      details: { reason: 'invalid_responsible_hsa_id' },
    })

    expect(query).not.toHaveBeenCalled()
    expect(transaction).not.toHaveBeenCalled()
  })

  it('reports failed specification inserts and updates', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([])

    await expect(
      createSpecification(db, {
        name: 'Missing insert',
        responsibleHsaId: 'SE5560000001-ada1',
        specificationCode: 'SPEC-404',
        specificationLifecycleStatusId: 4,
      }),
    ).rejects.toThrow('Failed to create requirements specification')
    await expect(
      updateSpecification(db, 404, { name: 'Missing update' }),
    ).resolves.toBeNull()
  })

  it('creates a specification without optional metadata or a person record', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      {
        createdAt: null,
        id: 12,
        name: 'Minimal specification',
        responsibleHsaId: 'SE5560000001-ada1',
        specificationCode: 'SPEC-012',
        specificationLifecycleStatusId: 4,
        updatedAt: null,
      },
    ])

    await expect(
      createSpecification(db, {
        name: 'Minimal specification',
        responsibleHsaId: 'SE5560000001-ada1',
        specificationCode: 'SPEC-012',
        specificationLifecycleStatusId: 4,
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        createdAt: '',
        responsibleDisplayName: null,
        updatedAt: '',
      }),
    )
  })

  it('updates every optional specification field without changing the lead', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 11,
          responsibleHsaId: 'SE5560000001-ada1',
        },
      ])
      .mockResolvedValueOnce([
        specificationCatalogRow({
          businessNeedsReference: null,
          id: 11,
          name: 'Updated name',
          specificationCode: 'SPEC-UPDATED',
          specificationGovernanceObjectTypeId: null,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 5,
        }),
      ])

    await expect(
      updateSpecification(db, 11, {
        businessNeedsReference: null,
        name: 'Updated name',
        specificationCode: 'SPEC-UPDATED',
        specificationGovernanceObjectTypeId: null,
        specificationImplementationTypeId: null,
        specificationLifecycleStatusId: 5,
      }),
    ).resolves.toMatchObject({ name: 'Updated name' })
    expect(query.mock.calls[0]?.[1]).toEqual([
      'SPEC-UPDATED',
      'Updated name',
      null,
      null,
      5,
      null,
      expect.any(Date),
      11,
    ])
  })

  it('supports executor-based updates that leave responsibility unchanged', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ id: 11 }])
      .mockResolvedValueOnce([
        specificationCatalogRow({ id: 11, name: 'Executor update' }),
      ])

    await expect(
      updateSpecificationWithExecutor(db, 11, { name: 'Executor update' }),
    ).resolves.toMatchObject({ id: 11, name: 'Executor update' })
  })

  it('normalizes responsible HSA-ids before updating assignment fields', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: null,
          responsibleHsaId: 'SE5560000001-rita1',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: null,
          responsibleHsaId: 'SE5560000001-rita1',
          responsibleGivenName: 'Rita',
          responsibleMiddleName: null,
          responsibleSurname: 'Reviewer',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([])

    const result = await updateSpecificationResponsible(
      db,
      11,
      {
        responsibleHsaId: ' SE5560000001-rita1 ',
      },
      adminActor,
    )

    expect(transaction).toHaveBeenCalledWith('SERIALIZABLE', expect.anything())
    expect(query.mock.calls[1]?.[1]).toEqual([11, 'SE5560000001-rita1'])
    expect(query.mock.calls[2]?.[1]).toEqual([
      'SE5560000001-rita1',
      expect.any(Date),
      11,
    ])
    expect(result).toMatchObject({
      responsibleHsaId: 'SE5560000001-rita1',
      responsibleDisplayName: 'Rita Reviewer',
    })
  })

  it('returns null or rejects when a lead assignment cannot be changed', async () => {
    const missing = createSqlServerDb()
    missing.query.mockResolvedValueOnce([])
    await expect(
      updateSpecificationResponsible(
        missing.db,
        404,
        {
          responsibleHsaId: 'SE5560000001-rita1',
        },
        adminActor,
      ),
    ).resolves.toBeNull()

    const conflicting = createSqlServerDb()
    conflicting.query
      .mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])
      .mockResolvedValueOnce([{ specificationId: 11 }])
    await expect(
      updateSpecificationResponsible(
        conflicting.db,
        11,
        {
          responsibleHsaId: 'SE5560000001-coa1',
        },
        adminActor,
      ),
    ).rejects.toMatchObject({
      code: 'validation',
      details: { reason: 'specification_lead_cannot_be_co_author' },
    })
  })

  it('rolls back the person upsert when the responsible assignment fails', async () => {
    const state = { assignmentExists: false, personExists: false }
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM requirements_specifications WITH')) {
        return [{ responsibleHsaId: 'SE5560000001-old1' }]
      }
      if (sql.includes('FROM specification_co_authors WITH')) return []
      if (sql.includes('MERGE INTO requirement_responsibility_people')) {
        state.personExists = true
        return []
      }
      if (sql.includes('UPDATE requirements_specifications')) {
        state.assignmentExists = true
        throw new Error('responsible update failed')
      }
      return []
    })
    const transaction = vi.fn(
      async (
        _isolation: string,
        callback: (manager: { query: typeof query }) => Promise<unknown>,
      ) => {
        const snapshot = { ...state }
        try {
          return await callback({ query })
        } catch (error) {
          Object.assign(state, snapshot)
          throw error
        }
      },
    )
    const db = { transaction } as unknown as Parameters<
      typeof updateSpecificationResponsible
    >[0]

    await expect(
      updateSpecificationResponsible(
        db,
        11,
        {
          responsibleHsaId: 'SE5560000001-new1',
          responsiblePerson: {
            email: 'new.responsible@example.test',
            givenName: 'New',
            hsaId: 'SE5560000001-new1',
            middleName: null,
            surname: 'Responsible',
          },
        },
        adminActor,
      ),
    ).rejects.toThrow('responsible update failed')

    expect(transaction).toHaveBeenCalledWith('SERIALIZABLE', expect.anything())
    expect(state).toEqual({ assignmentExists: false, personExists: false })
  })

  it('rejects invalid specification co-author HSA-ids before syncing assignments', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])

    await expect(
      replaceSpecificationCoAuthors(
        db,
        11,
        {
          coAuthorHsaIds: ['not-a-hsa-id'],
        },
        adminActor,
      ),
    ).rejects.toMatchObject({
      code: 'validation',
      details: { reason: 'invalid_responsible_hsa_id' },
    })

    expect(query).toHaveBeenCalledTimes(1)
    expect(
      query.mock.calls.some(([sql]) =>
        String(sql).includes('INSERT INTO specification_co_authors'),
      ),
    ).toBe(false)
  })

  it('normalizes and deduplicates specification co-author HSA-ids before persisting', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    const result = await replaceSpecificationCoAuthors(
      db,
      11,
      {
        coAuthorHsaIds: [' SE5560000001-coa1 ', 'SE5560000001-coa1'],
        coAuthorPeople: [
          {
            email: 'co.author@example.test',
            givenName: 'Co',
            hsaId: 'SE5560000001-coa1',
            middleName: null,
            surname: 'Author',
          },
        ],
      },
      adminActor,
    )

    expect(result).toEqual({
      coAuthorHsaIds: ['SE5560000001-coa1'],
      specificationId: 11,
    })
    expect(query.mock.calls[3]?.[1]).toEqual([
      11,
      'SE5560000001-coa1',
      expect.any(Date),
      null,
      null,
    ])
  })

  it('rolls back the person upsert when a specification co-author assignment fails', async () => {
    const state = { assignmentExists: false, personExists: false }
    const query = vi.fn(async (sql: string) => {
      if (sql.includes('FROM requirements_specifications WITH')) {
        return [{ responsibleHsaId: 'SE5560000001-owner1' }]
      }
      if (sql.includes('MERGE INTO requirement_responsibility_people')) {
        state.personExists = true
        return []
      }
      if (
        sql.includes('FROM specification_co_authors') &&
        sql.includes('SELECT hsa_id')
      ) {
        return []
      }
      if (sql.includes('INSERT INTO specification_co_authors')) {
        state.assignmentExists = true
        throw new Error('co-author insert failed')
      }
      return []
    })
    const transaction = vi.fn(
      async (
        _isolation: string,
        callback: (manager: { query: typeof query }) => Promise<unknown>,
      ) => {
        const snapshot = { ...state }
        try {
          return await callback({ query })
        } catch (error) {
          Object.assign(state, snapshot)
          throw error
        }
      },
    )
    const db = { transaction } as unknown as Parameters<
      typeof replaceSpecificationCoAuthors
    >[0]

    await expect(
      replaceSpecificationCoAuthors(
        db,
        11,
        {
          coAuthorHsaIds: ['SE5560000001-coa1'],
          coAuthorPeople: [
            {
              email: 'co.author@example.test',
              givenName: 'Co',
              hsaId: 'SE5560000001-coa1',
              middleName: null,
              surname: 'Author',
            },
          ],
        },
        adminActor,
      ),
    ).rejects.toThrow('co-author insert failed')

    expect(transaction).toHaveBeenCalledWith('SERIALIZABLE', expect.anything())
    expect(state).toEqual({ assignmentExists: false, personExists: false })
  })

  it('removes stale co-authors and handles a missing specification', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-ada1' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { hsaId: 'SE5560000001-old1' },
        { hsaId: 'SE5560000001-keep1' },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    await expect(
      replaceSpecificationCoAuthors(
        db,
        11,
        {
          changedBy: {
            displayName: 'Ada Admin',
            hsaId: 'SE5560000001-ada1',
          },
          coAuthorHsaIds: ['SE5560000001-keep1', 'SE5560000001-new1'],
          coAuthorPeople: [
            {
              email: 'new.coauthor@example.test',
              givenName: 'New',
              hsaId: 'SE5560000001-new1',
              middleName: null,
              surname: 'Coauthor',
            },
          ],
        },
        adminActor,
      ),
    ).resolves.toEqual({
      coAuthorHsaIds: ['SE5560000001-keep1', 'SE5560000001-new1'],
      specificationId: 11,
    })
    expect(query.mock.calls[3]?.[1]).toEqual([11, 'SE5560000001-old1'])

    const missing = createSqlServerDb()
    missing.query.mockResolvedValueOnce([])
    await expect(
      replaceSpecificationCoAuthors(
        missing.db,
        404,
        { coAuthorHsaIds: [] },
        adminActor,
      ),
    ).resolves.toBeUndefined()
  })

  it('rejects specification lead and co-author conflicts after normalization', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ responsibleHsaId: 'SE5560000001-Coa1' }])

    await expect(
      replaceSpecificationCoAuthors(
        db,
        11,
        {
          coAuthorHsaIds: [' SE5560000001-coa1 '],
        },
        adminActor,
      ),
    ).rejects.toMatchObject({
      code: 'validation',
      details: { reason: 'specification_lead_cannot_be_co_author' },
    })

    expect(query).toHaveBeenCalledTimes(1)
  })

  it('preserves responsible display name when partial updates omit responsibility fields', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven Updated',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: 'Need',
          responsibleHsaId: 'SE5560000001-ada1',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 11,
          specificationCode: 'SPEC-011',
          name: 'Specification Eleven Updated',
          specificationGovernanceObjectTypeId: 2,
          specificationImplementationTypeId: null,
          specificationLifecycleStatusId: 4,
          businessNeedsReference: 'Need',
          responsibleHsaId: 'SE5560000001-ada1',
          responsibleGivenName: 'Ada',
          responsibleMiddleName: null,
          responsibleSurname: 'Admin',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])

    const updated = await updateSpecification(db, 11, {
      name: 'Specification Eleven Updated',
    })

    expect(updated).toMatchObject({
      id: 11,
      name: 'Specification Eleven Updated',
      responsibleDisplayName: 'Ada Admin',
      responsibleHsaId: 'SE5560000001-ada1',
    })
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('UPDATE requirements_specifications'),
      ['Specification Eleven Updated', expect.any(Date), 11],
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('FROM requirements_specifications'),
      [11],
    )
  })

  it('deletes specification records inside a SQL Server transaction', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query.mockResolvedValue([])

    await deleteSpecification(db, 7)

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenCalledWith(
      'DELETE FROM specification_deviation_endings WHERE specification_id = @0',
      [7],
    )
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM specification_agreement_items'),
      [7],
    )
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('SELECT responsible_hsa_id AS hsaId'),
      [7],
    )
    expect(query).toHaveBeenNthCalledWith(
      4,
      'DELETE FROM specification_local_requirements WHERE specification_id = @0',
      [7],
    )
    expect(query).toHaveBeenNthCalledWith(
      5,
      'DELETE FROM requirements_specification_items WHERE requirements_specification_id = @0',
      [7],
    )
    expect(query).toHaveBeenNthCalledWith(
      6,
      expect.stringContaining(
        'DELETE FROM specification_needs_references WHERE specification_id = @0',
      ),
      [7],
    )
    expect(query).toHaveBeenNthCalledWith(
      7,
      'DELETE FROM requirements_specifications WHERE id = @0',
      [7],
    )
  })

  it('gets or creates a specification needs reference on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 33 }])

    const result = await getOrCreateSpecificationNeedsReference(
      db,
      5,
      'Shared specification need',
    )

    expect(result).toBe(33)
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO specification_needs_references'),
      [5, 'Shared specification need', null, expect.any(Date)],
    )
  })

  it('resolves concurrent needs-reference inserts and reports an unresolved race', async () => {
    const existing = createSqlServerDb()
    existing.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ id: 33 }])
    await expect(
      getOrCreateSpecificationNeedsReference(existing.db, 5, ' Shared need '),
    ).resolves.toBe(33)

    const missing = createSqlServerDb()
    missing.query.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    await expect(
      getOrCreateSpecificationNeedsReference(missing.db, 5, 'Missing need'),
    ).rejects.toThrow('Failed to resolve specification needs reference')
  })

  it('creates specification needs references with descriptions on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        createdAt: new Date('2026-04-20T10:00:00.000Z'),
        description: 'Access management work',
        id: 33,
        libraryItemCount: 0,
        specificationLocalRequirementCount: 0,
        text: 'IAM-42',
        updatedAt: new Date('2026-04-20T10:00:00.000Z'),
      },
    ])

    const result = await createSpecificationNeedsReference(db, 5, {
      description: ' Access management work ',
      text: ' IAM-42 ',
    })

    expect(result).toMatchObject({
      description: 'Access management work',
      id: 33,
      linkedItemCount: 0,
      text: 'IAM-42',
    })
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FROM specification_needs_references'),
      [5, 'IAM-42'],
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO specification_needs_references'),
      [5, 'IAM-42', 'Access management work', expect.any(Date)],
    )
  })

  it('rejects duplicate specification needs references before insert', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 33 }])

    await expect(
      createSpecificationNeedsReference(db, 5, {
        description: null,
        text: 'IAM-42',
      }),
    ).rejects.toMatchObject({
      code: 'conflict',
      message: 'Needs reference already exists in this specification',
    })

    expect(query).toHaveBeenCalledTimes(1)
  })

  it('updates specification needs references on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ id: 33, text: 'IAM-42' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          description: 'Updated context',
          id: 33,
          libraryItemCount: 1,
          specificationLocalRequirementCount: 1,
          text: 'IAM-43',
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
        },
      ])

    const result = await updateSpecificationNeedsReference(db, 5, 33, {
      description: ' Updated context ',
      text: ' IAM-43 ',
    })

    expect(result).toMatchObject({
      description: 'Updated context',
      id: 33,
      linkedItemCount: 2,
      text: 'IAM-43',
    })
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('AND needs_reference.id <> @2'),
      [5, 'IAM-43', 33],
    )
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('UPDATE specification_needs_references'),
      ['IAM-43', 'Updated context', expect.any(Date), 33, 5],
    )
  })

  it('deletes only unused specification needs references', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          description: null,
          id: 33,
          libraryItemCount: 0,
          specificationLocalRequirementCount: 0,
          text: 'IAM-42',
          updatedAt: new Date('2026-04-20T10:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([{ id: 33 }])

    await expect(deleteSpecificationNeedsReference(db, 5, 33)).resolves.toBe(
      true,
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('DELETE FROM specification_needs_references'),
      [33, 5],
    )
  })

  it('blocks deleting specification needs references that are in use', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      {
        createdAt: new Date('2026-04-20T10:00:00.000Z'),
        description: null,
        id: 33,
        libraryItemCount: 1,
        specificationLocalRequirementCount: 0,
        text: 'IAM-42',
        updatedAt: new Date('2026-04-20T10:00:00.000Z'),
      },
    ])

    await expect(
      deleteSpecificationNeedsReference(db, 5, 33),
    ).rejects.toMatchObject({
      code: 'conflict',
      message:
        'Needs reference is used by requirement applications or unique requirements',
    })
    expect(query).toHaveBeenCalledTimes(1)
  })

  it('validates missing and disappearing needs references', async () => {
    const blank = createSqlServerDb()
    await expect(
      createSpecificationNeedsReference(blank.db, 5, { text: ' ' }),
    ).rejects.toMatchObject({ code: 'validation' })

    const failedInsert = createSqlServerDb()
    failedInsert.query.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    await expect(
      createSpecificationNeedsReference(failedInsert.db, 5, {
        text: 'Missing insert',
      }),
    ).rejects.toThrow('Failed to create specification needs reference')

    const missingUpdate = createSqlServerDb()
    missingUpdate.query.mockResolvedValueOnce([])
    await expect(
      updateSpecificationNeedsReference(missingUpdate.db, 5, 404, {
        text: 'Missing update',
      }),
    ).rejects.toMatchObject({ code: 'not_found' })

    const disappearedUpdate = createSqlServerDb()
    disappearedUpdate.query
      .mockResolvedValueOnce([{ id: 33, text: 'Before' }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
    await expect(
      updateSpecificationNeedsReference(disappearedUpdate.db, 5, 33, {
        text: 'After',
      }),
    ).rejects.toMatchObject({ code: 'not_found' })

    const missingDelete = createSqlServerDb()
    missingDelete.query.mockResolvedValueOnce([])
    await expect(
      deleteSpecificationNeedsReference(missingDelete.db, 5, 404),
    ).resolves.toBe(false)
  })

  it('gets specification-local requirement detail on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 21,
          specificationId: 5,
          uniqueId: 'LOK-001',
          description: 'Local requirement',
          acceptanceCriteria: 'Must pass',
          verifiable: 1,
          verificationMethod: 'Manual test',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
          needsReferenceId: 3,
          needsReference: 'Shared need',
          specificationItemStatusId: 2,
          specificationItemStatusColor: '#f59e0b',
          specificationItemStatusIconName: 'Clock',
          specificationItemStatusDescriptionEn: 'In progress',
          specificationItemStatusDescriptionSv: 'Pågående',
          specificationItemStatusNameEn: 'Ongoing',
          specificationItemStatusNameSv: 'Pågående',
          qualityCharacteristicId: 4,
          qualityCharacteristicNameEn: 'Security',
          qualityCharacteristicNameSv: 'Säkerhet',
          requirementCategoryId: 8,
          requirementCategoryNameEn: 'Functional',
          requirementCategoryNameSv: 'Funktionell',
          requirementTypeId: 9,
          requirementTypeNameEn: 'Business',
          requirementTypeNameSv: 'Verksamhet',
          priorityLevelId: 10,
          priorityLevelCode: 'P4',
          priorityLevelColor: '#dc2626',
          priorityLevelIconName: 'ShieldAlert',
          priorityLevelNameEn: 'High',
          priorityLevelNameSv: 'Hög',
          priorityLevelSortOrder: 3,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 11,
          name: 'ISO 27001',
          normReferenceId: 'ISO-27001',
          uri: 'https://example.test/iso-27001',
        },
        { id: 12, name: null, normReferenceId: null, uri: null },
      ])

    const result = await getSpecificationLocalRequirementDetail(db, 5, 21)

    expect(result).toEqual({
      acceptanceCriteria: 'Must pass',
      createdAt: '2026-04-20T10:00:00.000Z',
      description: 'Local requirement',
      id: 21,
      isSpecificationLocal: true,
      itemRef: 'local:21',
      kind: 'specificationLocal',
      needsReference: 'Shared need',
      needsReferenceId: 3,
      normReferences: [
        {
          id: 12,
          name: '',
          normReferenceId: '',
          uri: null,
        },
        {
          id: 11,
          name: 'ISO 27001',
          normReferenceId: 'ISO-27001',
          uri: 'https://example.test/iso-27001',
        },
      ],
      specificationId: 5,
      specificationItemStatusColor: '#f59e0b',
      specificationItemStatusDescriptionEn: 'In progress',
      specificationItemStatusDescriptionSv: 'Pågående',
      specificationItemStatusIconName: 'Clock',
      specificationItemStatusId: 2,
      specificationItemStatusNameEn: 'Ongoing',
      specificationItemStatusNameSv: 'Pågående',
      qualityCharacteristic: {
        id: 4,
        nameEn: 'Security',
        nameSv: 'Säkerhet',
      },
      requirementArea: null,
      requirementCategory: {
        id: 8,
        nameEn: 'Functional',
        nameSv: 'Funktionell',
      },
      requirementType: {
        id: 9,
        nameEn: 'Business',
        nameSv: 'Verksamhet',
      },
      verifiable: true,
      priorityLevel: {
        code: 'P4',
        color: '#dc2626',
        iconName: 'ShieldAlert',
        id: 10,
        nameEn: 'High',
        nameSv: 'Hög',
        sortOrder: 3,
      },
      requirementPackages: [],
      uniqueId: 'LOK-001',
      updatedAt: '2026-04-21T10:00:00.000Z',
      verificationMethod: 'Manual test',
    })
  })

  it('creates and updates specification-local requirements on SQL Server', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ id: 11 }])
      .mockResolvedValueOnce([{ nextSequence: 2 }])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 41,
          specificationId: 5,
          uniqueId: 'LOK-001',
          description: 'Created local requirement',
          acceptanceCriteria: null,
          verifiable: 0,
          verificationMethod: null,
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-20T10:00:00.000Z'),
          needsReferenceId: null,
          needsReference: null,
          specificationItemStatusId: 1,
          specificationItemStatusColor: '#22c55e',
          specificationItemStatusDescriptionEn: 'Default',
          specificationItemStatusDescriptionSv: 'Standard',
          specificationItemStatusNameEn: 'Default',
          specificationItemStatusNameSv: 'Standard',
          qualityCharacteristicId: null,
          requirementCategoryId: null,
          requirementTypeId: null,
          priorityLevelId: null,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 41,
          specificationId: 5,
          sequenceNumber: 1,
          uniqueId: 'LOK-001',
          description: 'Created local requirement',
          verifiable: false,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([{ id: 42 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 42,
          specificationId: 5,
          uniqueId: 'LOK-001',
          description: 'Updated local requirement',
          acceptanceCriteria: 'Updated AC',
          verifiable: 1,
          verificationMethod: 'Checklist',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
          needsReferenceId: null,
          needsReference: null,
          specificationItemStatusId: 1,
          specificationItemStatusColor: '#22c55e',
          specificationItemStatusDescriptionEn: 'Default',
          specificationItemStatusDescriptionSv: 'Standard',
          specificationItemStatusNameEn: 'Default',
          specificationItemStatusNameSv: 'Standard',
          qualityCharacteristicId: null,
          requirementCategoryId: null,
          requirementTypeId: null,
          priorityLevelId: null,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    const created = await createSpecificationLocalRequirement(db, 5, {
      description: 'Created local requirement',
      normReferenceIds: [11],
    })

    const updated = await updateSpecificationLocalRequirement(db, 5, 41, {
      acceptanceCriteria: 'Updated AC',
      description: 'Updated local requirement',
      verifiable: true,
      verificationMethod: 'Checklist',
    })

    expect(transaction).toHaveBeenCalledTimes(2)
    expect(created).toMatchObject({
      id: 41,
      uniqueId: 'LOK-001',
      description: 'Created local requirement',
      itemRef: 'local:41',
      specificationItemStatusId: DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
    })
    expect(updated).toMatchObject({
      id: 42,
      description: 'Updated local requirement',
      acceptanceCriteria: 'Updated AC',
      verifiable: true,
      verificationMethod: 'Checklist',
    })
    const localInsertCall = query.mock.calls.find(([sql]) =>
      sql.includes('INSERT INTO specification_local_requirements'),
    )
    expect(localInsertCall?.[1]).toEqual([
      5,
      'KRAV0001',
      1,
      'Created local requirement',
      null,
      null,
      null,
      null,
      null,
      0,
      null,
      null,
      DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
      expect.any(Date),
    ])
  })

  it('creates specification-local requirements in an audited batch', async () => {
    const { db, query } = createSqlServerDb()
    const batchAudit = vi.fn().mockResolvedValue(undefined)
    query
      .mockResolvedValueOnce([{ nextSequence: 2 }])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([{ nextSequence: 3 }])
      .mockResolvedValueOnce([{ id: 42 }])

    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(
        db,
        5,
        [
          { description: ' First local requirement ' },
          {
            acceptanceCriteria: ' Accepted ',
            description: 'Second local requirement',
            verifiable: true,
            verificationMethod: ' Checklist ',
          },
        ],
        { batchAudit },
      ),
    ).resolves.toEqual([
      { id: 41, uniqueId: 'KRAV0001' },
      { id: 42, uniqueId: 'KRAV0002' },
    ])
    expect(batchAudit).toHaveBeenCalledWith(db, [41, 42])
    expect(
      query.mock.calls.filter(([sql]) =>
        String(sql).includes('INSERT INTO specification_local_requirements'),
      ),
    ).toHaveLength(2)

    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(db, 5, []),
    ).resolves.toEqual([])
  })

  it('returns created specification-local batch details and skips empty batches', async () => {
    const { db, query, transaction } = createSqlServerDb()
    const batchAudit = vi.fn()
    query
      .mockResolvedValueOnce([{ nextSequence: 2 }])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([
        {
          createdAt: null,
          description: 'Created local requirement',
          id: 41,
          specificationId: 5,
          specificationItemStatusId: 1,
          uniqueId: 'KRAV0001',
          updatedAt: null,
          verifiable: false,
        },
      ])
      .mockResolvedValueOnce([])

    await expect(
      createSpecificationLocalRequirementsBatch(
        db,
        5,
        [{ description: 'Created local requirement' }],
        { batchAudit },
      ),
    ).resolves.toEqual([
      expect.objectContaining({
        description: 'Created local requirement',
        id: 41,
        itemRef: 'local:41',
      }),
    ])
    await expect(
      createSpecificationLocalRequirementsBatch(db, 5, []),
    ).resolves.toEqual([])
    expect(transaction).toHaveBeenCalledTimes(1)
    expect(batchAudit).toHaveBeenCalledWith(expect.anything(), [41])
  })

  it('validates specification-local batch input before writing', async () => {
    const blank = createSqlServerDb()
    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(blank.db, 5, [
        { description: ' ' },
      ]),
    ).rejects.toMatchObject({ code: 'validation' })

    const missingVerification = createSqlServerDb()
    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(
        missingVerification.db,
        5,
        [{ description: 'Verifiable', verifiable: true }],
      ),
    ).rejects.toMatchObject({ code: 'validation' })

    const invalidForeignKey = createSqlServerDb()
    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(
        invalidForeignKey.db,
        5,
        [{ description: 'Invalid link', needsReferenceId: 0 }],
      ),
    ).rejects.toMatchObject({ code: 'validation' })

    const missingNeedsReference = createSqlServerDb()
    missingNeedsReference.query.mockResolvedValueOnce([])
    await expect(
      createSpecificationLocalRequirementsBatchWithExecutor(
        missingNeedsReference.db,
        5,
        [{ description: 'Missing link', needsReferenceId: 99 }],
      ),
    ).rejects.toMatchObject({
      code: 'validation',
      message:
        'needsReferenceId does not belong to this requirements specification',
    })
  })

  it('rejects unknown specification-local create references before inserts', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query.mockResolvedValueOnce([])

    await expect(
      createSpecificationLocalRequirement(db, 5, {
        description: 'Created local requirement',
        normReferenceIds: [13],
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'normReferenceIds references unknown norm reference id 13',
      status: 400,
    })

    expect(transaction).not.toHaveBeenCalled()
    expect(query.mock.calls.map(([sql]) => String(sql))).toEqual([
      expect.stringContaining('FROM norm_references'),
    ])
  })

  it('rejects unknown specification-local update references before updates', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 41,
          specificationId: 5,
          sequenceNumber: 1,
          uniqueId: 'LOK-001',
          description: 'Original',
          verifiable: false,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    await expect(
      updateSpecificationLocalRequirement(db, 5, 41, {
        description: 'Updated local requirement',
        qualityCharacteristicId: 9,
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      message:
        'qualityCharacteristicId references unknown quality characteristic id 9',
      status: 400,
    })

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(query.mock.calls.map(([sql]) => String(sql))).toEqual([
      expect.stringContaining('FROM current_specification_local_requirements'),
      expect.stringContaining(
        'FROM specification_local_requirement_norm_references',
      ),
      expect.stringContaining('FROM quality_characteristics'),
    ])
  })

  it('preserves specification-local verifiability fields when update omits them', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          id: 41,
          verifiable: 1,
          sequenceNumber: 1,
          specificationId: 5,
          uniqueId: 'LOK-001',
          description: 'Original local content',
          verificationMethod: 'Checklist',
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([{ id: 42 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: 41,
          specificationId: 5,
          uniqueId: 'LOK-001',
          description: 'Updated local requirement',
          acceptanceCriteria: null,
          verifiable: 1,
          verificationMethod: 'Checklist',
          createdAt: new Date('2026-04-20T10:00:00.000Z'),
          updatedAt: new Date('2026-04-21T10:00:00.000Z'),
          needsReferenceId: null,
          needsReference: null,
          specificationItemStatusId: 1,
          specificationItemStatusColor: '#22c55e',
          specificationItemStatusDescriptionEn: 'Default',
          specificationItemStatusDescriptionSv: 'Standard',
          specificationItemStatusNameEn: 'Default',
          specificationItemStatusNameSv: 'Standard',
          qualityCharacteristicId: null,
          requirementCategoryId: null,
          requirementTypeId: null,
          priorityLevelId: null,
        },
      ])
      .mockResolvedValueOnce([])

    const updated = await updateSpecificationLocalRequirement(db, 5, 41, {
      description: 'Updated local requirement',
    })

    const updateCall = query.mock.calls.find(([sql]) =>
      String(sql).includes('description = @0'),
    )
    expect(updateCall?.[1]?.at(6)).toBe(1)
    expect(updateCall?.[1]?.at(8)).toBe('Checklist')
    expect(updated).toMatchObject({
      verifiable: true,
      verificationMethod: 'Checklist',
    })
  })

  it('deletes specification-local requirements on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 41 }]).mockResolvedValueOnce([])

    await expect(deleteSpecificationLocalRequirement(db, 5, 41)).resolves.toBe(
      true,
    )
    await expect(deleteSpecificationLocalRequirement(db, 5, 99)).resolves.toBe(
      false,
    )
  })

  it('graduates an Included specification-local requirement as a draft library copy', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          acceptanceCriteria: 'Local AC',
          description: 'Local description',
          id: 41,
          qualityCharacteristicId: 5,
          requirementCategoryId: 3,
          requirementTypeId: 4,
          verifiable: 1,
          priorityLevelId: 2,
          specificationId: 5,
          specificationItemStatusId: 1,
          uniqueId: 'KRAV0001',
          verificationMethod: 'Inspection',
        },
      ])
      .mockResolvedValueOnce([{ normReferenceId: 11 }])
      .mockResolvedValueOnce([{ prefix: 'SEC', sequenceNumber: 9 }])
      .mockResolvedValueOnce([
        {
          id: 71,
          requirementAreaId: 8,
          sequenceNumber: 9,
          uniqueId: 'SEC0009',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 701,
          requirementId: 71,
          statusId: 1,
          versionNumber: 1,
        },
      ])
      .mockResolvedValueOnce([])

    const result = await graduateSpecificationLocalRequirementToLibrary(db, {
      actorDisplayName: 'Ada Admin',
      actorHsaId: 'SE5560000001-ada1',
      specificationId: 5,
      specificationLocalRequirementId: 41,
      targetRequirementAreaId: 8,
    })

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      requirement: {
        id: 71,
        requirementAreaId: 8,
        sequenceNumber: 9,
        uniqueId: 'SEC0009',
      },
      sourceLocalRequirement: {
        id: 41,
        specificationId: 5,
        uniqueId: 'KRAV0001',
      },
      version: {
        id: 701,
        requirementId: 71,
        statusId: 1,
        versionNumber: 1,
      },
    })
    expect(query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('UPDATE requirement_areas'),
      [8],
    )
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('INSERT INTO requirements'),
      ['SEC0009', 8, 9, expect.any(Date)],
    )
    expect(query).toHaveBeenNthCalledWith(
      5,
      expect.stringContaining('INSERT INTO requirement_versions'),
      [
        71,
        'Local description',
        'Local AC',
        3,
        4,
        5,
        2,
        1,
        1,
        'Inspection',
        expect.any(Date),
        'Ada Admin',
        'SE5560000001-ada1',
      ],
    )
    expect(query).toHaveBeenNthCalledWith(
      6,
      expect.stringContaining(
        'INSERT INTO requirement_version_norm_references',
      ),
      [701, 11],
    )
    expect(
      query.mock.calls.some(([sql]) =>
        /DELETE FROM specification_local_requirements|UPDATE specification_local_requirements/i.test(
          sql,
        ),
      ),
    ).toBe(false)
  })

  it('graduates a non-Included specification-local requirement as a draft library copy', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          acceptanceCriteria: null,
          description: 'Local description',
          id: 41,
          qualityCharacteristicId: null,
          requirementCategoryId: null,
          requirementTypeId: null,
          verifiable: 0,
          priorityLevelId: null,
          specificationId: 5,
          uniqueId: 'KRAV0001',
          verificationMethod: null,
        },
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ prefix: 'SEC', sequenceNumber: 9 }])
      .mockResolvedValueOnce([
        {
          id: 71,
          requirementAreaId: 8,
          sequenceNumber: 9,
          uniqueId: 'SEC0009',
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 701,
          requirementId: 71,
          statusId: 1,
          versionNumber: 1,
        },
      ])

    const result = await graduateSpecificationLocalRequirementToLibrary(db, {
      actorDisplayName: 'Ada Admin',
      actorHsaId: 'SE5560000001-ada1',
      specificationId: 5,
      specificationLocalRequirementId: 41,
      targetRequirementAreaId: 8,
    })

    expect(transaction).toHaveBeenCalledTimes(1)
    expect(result).toEqual({
      requirement: {
        id: 71,
        requirementAreaId: 8,
        sequenceNumber: 9,
        uniqueId: 'SEC0009',
      },
      sourceLocalRequirement: {
        id: 41,
        specificationId: 5,
        uniqueId: 'KRAV0001',
      },
      version: {
        id: 701,
        requirementId: 71,
        statusId: 1,
        versionNumber: 1,
      },
    })
    expect(
      query.mock.calls.some(([sql]) =>
        /DELETE FROM specification_local_requirements|UPDATE specification_local_requirements/i.test(
          sql,
        ),
      ),
    ).toBe(false)
  })

  it('links requirements to a specification atomically on SQL Server', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ id: 101 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 33 }])
      .mockResolvedValueOnce([{ id: 55 }])

    const addedCount = await linkRequirementsToSpecificationAtomically(db, 5, {
      requirementIds: [7],
      needsReferenceText: 'Shared need',
    })

    expect(addedCount).toBe(1)
    expect(transaction).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FROM requirement_versions requirement_version'),
      [7, 3],
    )
    expect(query).toHaveBeenNthCalledWith(
      4,
      expect.stringContaining('INSERT INTO requirements_specification_items'),
      [5, 7, 101, 33, DEFAULT_SPECIFICATION_ITEM_STATUS_ID, null, null],
    )
  })

  it('lists traceability report items in requested ref order on the SQL Server path', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          areaName: 'Security',
          deviationApproved: 1,
          deviationPending: 1,
          deviationRejected: 1,
          deviationTotal: 3,
          itemId: 31,
          needsReference: 'IAM-42',
          needsReferenceId: 77,
          note: 'Library note',
          verifiable: 1,
          priorityLevelCode: 'P1',
          priorityLevelColor: '#1e3a8a',
          priorityLevelIconName: 'CircleAlert',
          priorityLevelNameEn: 'High',
          priorityLevelNameSv: 'Hög',
          specificationItemStatusId: 2,
          specificationItemStatusNameEn: 'In progress',
          specificationItemStatusNameSv: 'Pågår',
          statusUpdatedAt: new Date('2026-06-03T10:00:00.000Z'),
          uniqueId: 'REQ-001',
          verificationMethod: 'Review evidence',
          versionNumber: 2,
        },
      ])
      .mockResolvedValueOnce([
        {
          areaName: null,
          deviationApproved: 0,
          deviationPending: 0,
          deviationRejected: 0,
          deviationTotal: 0,
          itemId: 41,
          needsReference: null,
          needsReferenceId: null,
          note: 'Local note',
          verifiable: 0,
          priorityLevelCode: null,
          priorityLevelColor: null,
          priorityLevelIconName: null,
          priorityLevelNameEn: null,
          priorityLevelNameSv: null,
          specificationItemStatusId: 1,
          specificationItemStatusNameEn: 'Not started',
          specificationItemStatusNameSv: 'Ej startad',
          statusUpdatedAt: '2026-06-04T10:00:00.000Z',
          uniqueId: 'KRAV0001',
          verificationMethod: null,
        },
      ])

    const result = await listSpecificationTraceabilityItems(db, 5, [
      'local:41',
      'lib:31',
    ])

    expect(query).toHaveBeenNthCalledWith(1, expect.any(String), [5, 1, 2, 31])
    expect(query).toHaveBeenNthCalledWith(2, expect.any(String), [5, 1, 2, 41])
    expect(result).toEqual([
      expect.objectContaining({
        deviationCounts: {
          applicable: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
          total: 0,
        },
        itemRef: 'local:41',
        kind: 'specificationLocal',
        needsReferenceId: null,
        note: 'Local note',
        verifiable: false,
        statusUpdatedAt: '2026-06-04T10:00:00.000Z',
        uniqueId: 'KRAV0001',
        versionNumber: null,
      }),
      expect.objectContaining({
        deviationCounts: {
          applicable: 0,
          approved: 1,
          pending: 1,
          rejected: 1,
          total: 3,
        },
        itemRef: 'lib:31',
        kind: 'library',
        needsReference: 'IAM-42',
        needsReferenceId: 77,
        priorityLevelCode: 'P1',
        priorityLevelColor: '#1e3a8a',
        priorityLevelIconName: 'CircleAlert',
        verifiable: true,
        statusUpdatedAt: '2026-06-03T10:00:00.000Z',
        uniqueId: 'REQ-001',
        verificationMethod: 'Review evidence',
        versionNumber: 2,
      }),
    ])
  })

  it('ignores malformed and missing traceability refs while preserving boolean values', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          deviationApproved: 'not-a-number',
          deviationPending: null,
          deviationRejected: undefined,
          deviationTotal: 0,
          itemId: 31,
          specificationItemStatusId: 'not-a-number',
          uniqueId: null,
          verifiable: true,
          versionNumber: null,
        },
      ])
      .mockResolvedValueOnce([])

    await expect(
      listSpecificationTraceabilityItems(db, 5, [
        'bad-ref' as never,
        'lib:31',
        'local:999',
      ]),
    ).resolves.toEqual([
      expect.objectContaining({
        deviationCounts: {
          applicable: 0,
          approved: 0,
          pending: 0,
          rejected: 0,
          total: 0,
        },
        itemRef: 'lib:31',
        specificationItemStatusId: null,
        uniqueId: '',
        verifiable: true,
        versionNumber: null,
      }),
    ])
    expect(query).toHaveBeenCalledTimes(2)

    query.mockClear()
    await expect(
      listSpecificationTraceabilityItems(db, 5, []),
    ).resolves.toEqual([])
    expect(query).not.toHaveBeenCalled()
  })

  it('updates library requirement application fields on SQL Server', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 2 }]).mockResolvedValueOnce([])

    await updateSpecificationItemFields(db, 31, {
      note: 'Follow-up',
      specificationItemStatusId: 2,
    })

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining(
        'FROM specification_item_statuses specification_item_status',
      ),
      [2],
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('UPDATE requirements_specification_items'),
      [2, expect.any(String), 'Follow-up', 31],
    )
  })

  it('returns no needs-reference identity for another specification', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([])

    await expect(
      findSpecificationNeedsReferenceIdentity(db, 5, 99),
    ).resolves.toBeNull()

    expect(query).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('FROM specification_needs_references'),
      [99, 5],
    )
  })

  it('rejects clearing library usage status before SQL update', async () => {
    const { db, query } = createSqlServerDb()

    await expect(
      updateSpecificationItemFields(db, 31, {
        specificationItemStatusId: null,
      } as never),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'Usage status cannot be cleared',
    })

    expect(query).not.toHaveBeenCalled()
  })

  it('rejects custom library usage status before status lookup', async () => {
    const { db, query } = createSqlServerDb()

    await expect(
      updateSpecificationItemFields(db, 31, {
        specificationItemStatusId: 7,
      }),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'Invalid usage status ID',
    })

    expect(query).not.toHaveBeenCalled()
  })

  it('rejects clearing specification-local item status before SQL update', async () => {
    const { db, query } = createSqlServerDb()

    await expect(
      updateSpecificationLocalRequirementFields(db, 41, {
        specificationItemStatusId: null,
      } as never),
    ).rejects.toMatchObject({
      code: 'validation',
      message: 'Usage status cannot be cleared',
    })

    expect(query).not.toHaveBeenCalled()
  })

  it('unlinks the maximum bounded requirement collection with one SQL Server query', async () => {
    const { db, query } = createSqlServerDb()
    const requirementIds = Array.from(
      { length: ARRAY_INPUT_MAX_ITEMS },
      (_, index) => index + 1,
    )
    query.mockResolvedValueOnce(requirementIds.map(id => ({ id })))

    const removedCount = await unlinkRequirementsFromSpecification(
      db,
      5,
      requirementIds,
    )

    expect(removedCount).toBe(ARRAY_INPUT_MAX_ITEMS)
    expect(query).toHaveBeenCalledTimes(1)
    expect(query).toHaveBeenCalledWith(
      expect.stringMatching(
        /UPDATE item SET valid_until = SYSUTCDATETIME\(\)[\s\S]*WHERE item.requirements_specification_id = @0 AND item.requirement_id IN \(@1,[\s\S]*@200\)/u,
      ),
      [5, ...requirementIds],
    )
  })

  it('deletes scoped library and local requirement application ids', async () => {
    const { db, query, transaction } = createSqlServerDb()
    query.mockResolvedValueOnce([{ id: 31 }]).mockResolvedValueOnce([{ id: 4 }])

    await expect(
      deleteLibrarySpecificationItemsByIds(db, 5, [31]),
    ).resolves.toBe(1)
    await expect(
      deleteSpecificationLocalRequirementsByIds(db, 5, [4]),
    ).resolves.toBe(1)
    expect(transaction).not.toHaveBeenCalled()
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(
        /UPDATE item SET valid_until = SYSUTCDATETIME\(\)[\s\S]*FROM requirements_specification_items item[\s\S]*WHERE item.requirements_specification_id = @0 AND item.id IN \(@1\)/u,
      ),
      [5, 31],
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(
        /UPDATE item SET valid_until = SYSUTCDATETIME\(\)[\s\S]*FROM specification_local_requirements item[\s\S]*WHERE item.specification_id = @0 AND item.id IN \(@1\)/u,
      ),
      [5, 4],
    )
  })

  it('round-trips canonical specification item references and rejects malformed refs', () => {
    expect(createLibraryItemRef(31)).toBe('lib:31')
    expect(createSpecificationLocalItemRef(41)).toBe('local:41')
    expect(parseSpecificationItemRef('lib:31')).toEqual({
      id: 31,
      kind: 'library',
    })
    expect(parseSpecificationItemRef('local:41')).toEqual({
      id: 41,
      kind: 'specificationLocal',
    })
    expect(parseSpecificationItemRef('lib:0')).toBeNull()
    expect(parseSpecificationItemRef('unknown:3')).toBeNull()
  })

  it('reads specifications by code and exposes bounded forbidden summaries', async () => {
    const { db, query } = createSqlServerDb()
    const row = specificationCatalogRow({
      responsibleEmail: 'ada@example.test',
    })
    query
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([row])
      .mockResolvedValueOnce([])

    await expect(getSpecificationByCode(db, 'SPEC-001')).resolves.toMatchObject(
      { id: 1, specificationCode: 'SPEC-001' },
    )
    await expect(getSpecificationByCode(db, 'MISSING')).resolves.toBeNull()
    await expect(getSpecificationForbiddenSummaryById(db, 1)).resolves.toEqual(
      expect.objectContaining({
        id: 1,
        responsible: expect.objectContaining({
          displayName: 'Ada Admin',
          email: 'ada@example.test',
        }),
      }),
    )
    await expect(
      getSpecificationForbiddenSummaryById(db, 404),
    ).resolves.toBeNull()
    await expect(
      getSpecificationForbiddenSummaryByCode(db, 'SPEC-001'),
    ).resolves.toMatchObject({ id: 1 })
    await expect(
      getSpecificationForbiddenSummaryByCode(db, 'MISSING'),
    ).resolves.toBeNull()
  })

  it('maps partial specification metadata returned by a code lookup', async () => {
    const { db, query } = createSqlServerDb()
    query.mockResolvedValueOnce([
      specificationCatalogRow({
        createdAt: null,
        governanceObjectTypeNameSv: 'Plattform',
        implementationTypeNameSv: 'Införande',
        lifecycleStatusNameSv: 'Planerad',
        responsibleGivenName: null,
        specificationGovernanceObjectTypeId: 4,
        specificationImplementationTypeId: 2,
        specificationLifecycleStatusId: 3,
        updatedAt: null,
      }),
    ])

    await expect(getSpecificationByCode(db, 'SPEC-001')).resolves.toEqual(
      expect.objectContaining({
        createdAt: '',
        governanceObjectType: { id: 4, nameEn: '', nameSv: 'Plattform' },
        implementationType: { id: 2, nameEn: '', nameSv: 'Införande' },
        lifecycleStatus: { id: 3, nameEn: '', nameSv: 'Planerad' },
        responsibleDisplayName: null,
        updatedAt: '',
      }),
    )
  })

  it('lists responsibility assignments and evaluates author policies', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([
        {
          hsaId: 'SE5560000001-coauthor1',
          responsibleHsaId: 'SE5560000001-coauthor1',
          responsibleEmail: 'coauthor@example.test',
          responsibleGivenName: 'Co',
          responsibleMiddleName: null,
          responsibleSurname: 'Author',
        },
      ])
      .mockResolvedValueOnce([{ hsaId: 'SE5560000001-coauthor1' }])
      .mockResolvedValueOnce([{ id: 5 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 5 }])
      .mockResolvedValueOnce([])

    await expect(listSpecificationCoAuthors(db, 5)).resolves.toEqual([
      {
        displayName: 'Co Author',
        email: 'coauthor@example.test',
        hsaId: 'SE5560000001-coauthor1',
      },
    ])
    await expect(listSpecificationCoAuthorHsaIds(db, 5)).resolves.toEqual([
      'SE5560000001-coauthor1',
    ])
    await expect(canAuthorSpecification(db, 5, null, true)).resolves.toBe(true)
    await expect(canAuthorSpecification(db, 5, null, false)).resolves.toBe(
      false,
    )
    await expect(
      canAuthorSpecification(db, 5, 'SE5560000001-coauthor1', false),
    ).resolves.toBe(true)
    await expect(
      canAuthorSpecification(db, 5, 'SE5560000001-other1', false),
    ).resolves.toBe(false)
    await expect(
      canManageSpecificationAssignments(db, 5, null, true),
    ).resolves.toBe(true)
    await expect(
      canManageSpecificationAssignments(db, 5, null, false),
    ).resolves.toBe(false)
    await expect(
      canManageSpecificationAssignments(db, 5, 'SE5560000001-owner1', false),
    ).resolves.toBe(true)
    await expect(
      canManageSpecificationAssignments(db, 5, 'SE5560000001-other1', false),
    ).resolves.toBe(false)
  })

  it('returns the actor-filtered specification array convenience shape', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([specificationCatalogRow()])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])

    await expect(
      listSpecificationsForActor(db, {
        actorHsaId: 'SE5560000001-ada1',
        canReadAll: false,
      }),
    ).resolves.toEqual([expect.objectContaining({ id: 1 })])
    await expect(
      listSpecificationsForActor(db, { actorHsaId: ' ', canReadAll: false }),
    ).resolves.toEqual([])
  })

  it('reads published versions and needs-reference identities with null fallbacks', async () => {
    const { db, query } = createSqlServerDb()
    query
      .mockResolvedValueOnce([{ id: 71 }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 11, text: null }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          description: null,
          id: 11,
          libraryItemCount: 2,
          specificationLocalRequirementCount: 1,
          text: 'Business need',
          updatedAt: new Date('2026-01-02T00:00:00.000Z'),
        },
      ])
      .mockResolvedValueOnce([])

    await expect(getPublishedVersionIdForRequirement(db, 7)).resolves.toBe(71)
    await expect(getPublishedVersionIdForRequirement(db, 8)).resolves.toBeNull()
    await expect(
      findSpecificationNeedsReferenceIdentity(db, 5, 11),
    ).resolves.toEqual({ id: 11, text: '' })
    await expect(
      findSpecificationNeedsReferenceIdentity(db, 5, 99),
    ).resolves.toBeNull()
    await expect(getSpecificationNeedsReference(db, 5, 11)).resolves.toEqual(
      expect.objectContaining({ id: 11, linkedItemCount: 3 }),
    )
    await expect(getSpecificationNeedsReference(db, 5, 99)).resolves.toBeNull()
  })

  it('reads library and specification-local items by bounded references', async () => {
    const { db, query } = createSqlServerDb()
    const itemRow = {
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      id: 31,
      needsReferenceId: null,
      note: null,
      requirementId: 7,
      requirementVersionId: 71,
      specificationId: 5,
      specificationItemStatusId: 1,
      statusUpdatedAt: null,
    }
    query
      .mockResolvedValueOnce([itemRow])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([itemRow])
      .mockResolvedValueOnce([itemRow])
      .mockResolvedValueOnce([{ id: 41 }])
      .mockResolvedValueOnce([])

    await expect(getSpecificationItemById(db, 31)).resolves.toMatchObject({
      id: 31,
      requirementId: 7,
      specificationId: 5,
    })
    await expect(getSpecificationItemById(db, 999)).resolves.toBeNull()
    await expect(getSpecificationItemByRef(db, 5, 'bad')).resolves.toBeNull()
    await expect(getSpecificationItemByRef(db, 5, 'lib:31')).resolves.toEqual({
      id: 31,
      itemRef: 'lib:31',
      kind: 'library',
    })
    await expect(getSpecificationItemByRef(db, 6, 'lib:31')).resolves.toBeNull()
    await expect(getSpecificationItemByRef(db, 5, 'local:41')).resolves.toEqual(
      {
        id: 41,
        itemRef: 'local:41',
        kind: 'specificationLocal',
      },
    )
    await expect(
      getSpecificationItemByRef(db, 5, 'local:99'),
    ).resolves.toBeNull()
  })

  it('updates library and local item fields through validated SQL paths', async () => {
    const { db, query, transaction } = createSqlServerDb()

    await expect(updateSpecificationItemFields(db, 31, {})).resolves.toBe(0)
    await expect(
      updateSpecificationLocalRequirementFields(db, 41, {}),
    ).resolves.toBe(0)
    expect(transaction).not.toHaveBeenCalled()
    expect(query).not.toHaveBeenCalled()

    await expect(
      updateSpecificationItemFields(db, 31, {
        specificationItemStatusId: null,
      } as never),
    ).rejects.toMatchObject({ code: 'validation' })
    await expect(
      updateSpecificationLocalRequirementFields(db, 41, {
        specificationItemStatusId: 999,
      }),
    ).rejects.toMatchObject({ code: 'validation' })

    query.mockResolvedValueOnce([{ id: 2 }]).mockResolvedValueOnce([])
    await updateSpecificationItemFields(db, 31, {
      needsReferenceId: null,
      note: null,
      specificationItemStatusId: 2,
    })
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('UPDATE requirements_specification_items'),
      expect.arrayContaining([2, null, null, 31]),
    )

    query.mockResolvedValueOnce([{ id: 2 }]).mockResolvedValueOnce([])
    await updateSpecificationLocalRequirementFields(db, 41, {
      needsReferenceId: null,
      note: 'Follow-up',
      specificationItemStatusId: 2,
    })
    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('UPDATE specification_local_requirements'),
      expect.arrayContaining([2, 'Follow-up', null, 41]),
    )
  })

  it('returns zero without SQL for empty scoped delete primitives', async () => {
    const { db, transaction } = createSqlServerDb()

    await expect(deleteLibrarySpecificationItemsByIds(db, 5, [])).resolves.toBe(
      0,
    )
    await expect(
      deleteSpecificationLocalRequirementsByIds(db, 5, []),
    ).resolves.toBe(0)
    expect(transaction).not.toHaveBeenCalled()
  })
})

describe('specification assignment writes', () => {
  it.each(['lead', 'co-authors'])(
    'rejects a revoked assignment before the specification %s write',
    async operation => {
      const { db, query } = createSqlServerDb()
      query
        .mockResolvedValueOnce([{ responsibleHsaId: 'new-lead' }])
        .mockResolvedValue([])
      const actor = { hsaId: 'former-lead', roles: [] }
      const update =
        operation === 'lead'
          ? updateSpecificationResponsible(
              db,
              11,
              { responsibleHsaId: 'SE5560000001-rita1' },
              actor,
            )
          : replaceSpecificationCoAuthors(db, 11, { coAuthorHsaIds: [] }, actor)
      await expect(update).rejects.toMatchObject({ code: 'forbidden' })
      expect(query.mock.calls[0][0]).toContain('UPDLOCK')
      expect(query.mock.calls.map(call => call[0]).join(' ')).not.toMatch(
        /\b(?:UPDATE|INSERT|DELETE)\b/i,
      )
    },
  )
})

describe('application follow-up transaction boundary', () => {
  it.each([
    ['library', updateSpecificationItemFields],
    ['local', updateSpecificationLocalRequirementFields],
  ] as const)(
    'keeps %s policy checks and writes on the transaction manager',
    async (_kind, update) => {
      let active = false
      const transactionalQuery = vi.fn(async (sql: string) => {
        expect(active).toBe(true)
        if (sql.includes('AS specificationId')) return [{ specificationId: 5 }]
        if (sql.includes('AS requiresReassessment'))
          return [{ requiresReassessment: false }]
        return [{ id: 17 }]
      })
      const query = vi.fn()
      const transaction = vi.fn(
        async (
          work: (manager: {
            query: typeof transactionalQuery
          }) => Promise<number>,
        ) => {
          active = true
          try {
            return await work({ query: transactionalQuery })
          } finally {
            active = false
          }
        },
      )
      const db = { query, transaction } as unknown as Parameters<
        typeof update
      >[0]
      await expect(
        update(db, 17, { specificationItemStatusId: 2 }),
      ).resolves.toBe(1)
      expect(query).not.toHaveBeenCalled()
      expect(transactionalQuery).toHaveBeenCalledWith(
        expect.stringContaining('UPDLOCK, HOLDLOCK'),
        [5],
      )
      expect(transactionalQuery).toHaveBeenLastCalledWith(
        expect.stringMatching(/UPDATE[\s\S]*SET specification_item_status_id/),
        [2, expect.any(String), 17],
      )
      const failure = new Error('update failed')
      transactionalQuery.mockRejectedValueOnce(failure)
      await expect(update(db, 17, { note: 'Follow-up' })).rejects.toBe(failure)
      expect(active).toBe(false)
    },
  )
})
