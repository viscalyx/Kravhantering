import { getTranslations } from 'next-intl/server'
import { DEFAULT_AI_REQUIREMENT_GENERATION_AVAILABILITY } from '@/lib/ai/generation-availability'
import { getAiGenerationAvailability } from '@/lib/dal/ai-settings'
import {
  countLinkedRequirements,
  listNormReferences,
} from '@/lib/dal/norm-references'
import { listAreas } from '@/lib/dal/requirement-areas'
import { listRequirementPackages } from '@/lib/dal/requirement-packages'
import {
  findSpecificationIdentity,
  getSpecificationByCode,
  getSpecificationById,
  getSpecificationCodeById,
  getSpecificationForbiddenSummaryById,
  listSpecificationCoAuthorHsaIds,
  listSpecificationNeedsReferences,
  listSpecificationsForActorCatalog,
} from '@/lib/dal/requirements-specifications'
import { listSpecificationGovernanceObjectTypes } from '@/lib/dal/specification-governance-object-types'
import { listSpecificationImplementationTypes } from '@/lib/dal/specification-implementation-types'
import { listSpecificationItemStatuses } from '@/lib/dal/specification-item-statuses'
import { listSpecificationLifecycleStatuses } from '@/lib/dal/specification-lifecycle-statuses'
import type { SqlServerDatabase } from '@/lib/db'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { logSanitizedError } from '@/lib/http/safe-errors'
import { positiveIntegerStringSchema } from '@/lib/http/validation'
import { specificationOperations } from '@/lib/observability/specification-operations'
import { observeSpecificationPageRead } from '@/lib/observability/write-ingress'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import {
  type AreaOption,
  DEFAULT_REQUIREMENT_SORT,
  type RequirementPackageOption,
  type RequirementRow,
  type SpecificationItemStatusOption,
} from '@/lib/requirements/list-view'
import { createRequirementsRuntime } from '@/lib/requirements/server'
import { createServerComponentRequestContext } from '@/lib/requirements/server-component-context'
import { DEFAULT_SPECIFICATION_ITEM_PAGE_LIMIT } from '@/lib/requirements/specification-item-page'
import {
  DEFAULT_SPECIFICATION_REQUIREMENT_PACKAGE_PAGE_LIMIT,
  querySpecificationRequirementPackagePage,
} from '@/lib/requirements/specification-requirement-packages'
import { DEVIATED_SPECIFICATION_ITEM_STATUS_ID } from '@/lib/specification-item-status-constants'
import {
  canCreateSpecification,
  canReadAllSpecifications,
  specificationPermissions,
} from '@/lib/specifications/permissions'
import {
  type NormReferenceOption,
  type RequirementsSpecificationDetailInitialData,
  type RequirementsSpecificationsInitialData,
  SPECIFICATION_PRELOAD_ERROR_KEYS,
  type Specification,
  type SpecificationListItem,
  type SpecificationMeta,
  type SpecificationNeedsReference,
  type SpecificationPreloadError,
  type SpecificationTaxonomyItem,
} from '@/lib/specifications/preload-types'

const PAGE_SIZE = 200

interface CaptureResult<T> {
  error?: SpecificationPreloadError
  value: T
}

type Capture = <T>(
  key: string,
  fallback: T,
  load: () => Promise<T>,
) => Promise<CaptureResult<T>>

function createCapture(errorMessage: string): Capture {
  return async function capture<T>(
    key: string,
    fallback: T,
    load: () => Promise<T>,
  ): Promise<CaptureResult<T>> {
    try {
      return { value: await load() }
    } catch (error) {
      logSanitizedError('Failed to preload specification data', error, {
        resourceKey: key,
      })
      return {
        error: { key, message: errorMessage },
        value: fallback,
      }
    }
  }
}

async function specificationPreloadErrorMessage(
  locale: 'en' | 'sv',
): Promise<string> {
  const t = await getTranslations({ locale, namespace: 'specification' })
  return t('partialDataLoadWarning')
}

async function listLinkedNormReferenceOptions(
  db: SqlServerDatabase,
  statuses?: number[],
): Promise<NormReferenceOption[]> {
  const [normReferences, counts] = await Promise.all([
    listNormReferences(db),
    countLinkedRequirements(db, statuses?.length ? { statuses } : undefined),
  ])

  return normReferences
    .map(reference => ({
      id: reference.id,
      linkedRequirementCount: counts[reference.id] ?? 0,
      name: reference.name,
      normReferenceId: reference.normReferenceId,
    }))
    .filter(reference => reference.linkedRequirementCount > 0)
    .map(
      ({ linkedRequirementCount: _linkedRequirementCount, ...reference }) =>
        reference,
    )
}

async function listSpecificationItemStatusOptions(
  db: SqlServerDatabase,
): Promise<SpecificationItemStatusOption[]> {
  const statuses = await listSpecificationItemStatuses(db)
  return statuses.map(status => ({
    ...status,
    isDeviationStatus: status.id === DEVIATED_SPECIFICATION_ITEM_STATUS_ID,
  }))
}

async function loadAvailableRequirements(
  locale: 'en' | 'sv',
  specificationId: number,
  service: Pick<
    ReturnType<typeof createRequirementsRuntime>['service'],
    'getAvailableSpecificationRequirements'
  >,
  context: Awaited<ReturnType<typeof createServerComponentRequestContext>>,
): Promise<
  RequirementsSpecificationDetailInitialData['availableRequirements']
> {
  const result = await service.getAvailableSpecificationRequirements(context, {
    capacitySurface: 'editor-preload',
    limit: PAGE_SIZE,
    locale,
    sort: DEFAULT_REQUIREMENT_SORT,
    specificationId,
  })
  return {
    hasMore: result.pagination.hasMore,
    nextCursor: result.pagination.nextCursor,
    rows: result.requirements as RequirementRow[],
    selectionFilter: result.selectionFilter,
  }
}

function emptyDetailInitialData(
  spec: SpecificationMeta | null,
  errors: SpecificationPreloadError[] = [],
  extras: Pick<
    RequirementsSpecificationDetailInitialData,
    'forbidden' | 'notFound'
  > = {},
): RequirementsSpecificationDetailInitialData {
  return {
    aiGenerationAvailability: DEFAULT_AI_REQUIREMENT_GENERATION_AVAILABILITY,
    areas: [],
    availableNeedsRefs: [],
    availableRequirements: { hasMore: false, nextCursor: null, rows: [] },
    errors,
    leftRequirementPackageCatalog: {
      pagination: {
        count: 0,
        hasMore: false,
        limit: DEFAULT_SPECIFICATION_REQUIREMENT_PACKAGE_PAGE_LIMIT,
        nextCursor: null,
      },
      requirementPackages: [],
      selectedRequirementPackages: [],
    },
    leftNormReferenceOptions: [],
    requirementPackages: [],
    rightNormReferenceOptions: [],
    spec,
    ...extras,
    specificationImplementationTypes: [],
    specificationItemStatuses: [],
    specificationItems: {
      items: [],
      pagination: {
        count: 0,
        hasMore: false,
        limit: DEFAULT_SPECIFICATION_ITEM_PAGE_LIMIT,
        nextCursor: null,
      },
    },
    specificationLifecycleStatuses: [],
    specificationGovernanceObjectTypes: [],
  }
}

async function readRequirementsSpecificationDetailInitialData({
  locale,
  specificationId,
}: {
  locale: 'en' | 'sv'
  specificationId: number
}): Promise<RequirementsSpecificationDetailInitialData> {
  const partialDataErrorMessage = await specificationPreloadErrorMessage(locale)
  const capture = createCapture(partialDataErrorMessage)
  const db = await getRequestSqlServerDataSource()
  const runtime = createRequirementsRuntime(db)
  const { service } = runtime
  const context = await createServerComponentRequestContext({
    path: `/specifications/${specificationId}`,
  })
  const specResult = await capture<SpecificationMeta | null>(
    'specification',
    null,
    async () =>
      (await getSpecificationById(
        db,
        specificationId,
      )) as SpecificationMeta | null,
  )

  if (!specResult.value) {
    return emptyDetailInitialData(
      null,
      specResult.error ? [specResult.error] : [],
      { notFound: true },
    )
  }

  const availableRequirementsPromise = loadAvailableRequirements(
    locale,
    specResult.value.id,
    service,
    context,
  )
  void availableRequirementsPromise.catch(() => undefined)

  const coAuthorHsaIds = await listSpecificationCoAuthorHsaIds(
    db,
    specResult.value.id,
  )

  const spec: SpecificationMeta = {
    ...specResult.value,
    permissions: specificationPermissions(context, {
      coAuthorHsaIds,
      responsibleHsaId: specResult.value.responsibleHsaId,
    }),
  }

  const [
    aiGenerationAvailability,
    areas,
    requirementPackages,
    needsRefs,
    specificationGovernanceObjectTypes,
    specificationImplementationTypes,
    specificationLifecycleStatuses,
    specificationItemStatuses,
    specificationItems,
    leftRequirementPackageCatalog,
    leftNormReferenceOptions,
    rightNormReferenceOptions,
  ] = await Promise.all([
    capture(
      'AI requirement generation availability',
      DEFAULT_AI_REQUIREMENT_GENERATION_AVAILABILITY,
      () => getAiGenerationAvailability(db),
    ),
    capture<AreaOption[]>('requirement areas', [], async () =>
      (await listAreas(db)).map(area => ({ id: area.id, name: area.name })),
    ),
    capture<RequirementPackageOption[]>(
      SPECIFICATION_PRELOAD_ERROR_KEYS.requirementPackages,
      [],
      async () =>
        (await listRequirementPackages(db)).map(pkg => ({
          id: pkg.id,
          name: pkg.name,
          purposeAndScope: pkg.purposeAndScope,
        })),
    ),
    capture<SpecificationNeedsReference[]>(
      SPECIFICATION_PRELOAD_ERROR_KEYS.needsReferences,
      [],
      () => listSpecificationNeedsReferences(db, spec.id),
    ),
    capture<SpecificationTaxonomyItem[]>(
      'specification governance object types',
      [],
      () => listSpecificationGovernanceObjectTypes(db),
    ),
    capture<SpecificationTaxonomyItem[]>(
      'specification implementation types',
      [],
      () => listSpecificationImplementationTypes(db),
    ),
    capture<SpecificationTaxonomyItem[]>(
      'specification lifecycle statuses',
      [],
      () => listSpecificationLifecycleStatuses(db),
    ),
    capture<SpecificationItemStatusOption[]>('usage statuses', [], () =>
      listSpecificationItemStatusOptions(db),
    ),
    capture<RequirementsSpecificationDetailInitialData['specificationItems']>(
      SPECIFICATION_PRELOAD_ERROR_KEYS.specificationItems,
      {
        items: [],
        pagination: {
          count: 0,
          hasMore: false,
          limit: DEFAULT_SPECIFICATION_ITEM_PAGE_LIMIT,
          nextCursor: null,
        },
      },
      async () => {
        const page = await service.getSpecificationItems(context, {
          capacitySurface: 'editor-preload',
          limit: DEFAULT_SPECIFICATION_ITEM_PAGE_LIMIT,
          locale,
          responseFormat: 'json',
          specificationId: spec.id,
        })
        return {
          items: page.items as SpecificationListItem[],
          pagination: page.pagination,
        }
      },
    ),
    capture<
      RequirementsSpecificationDetailInitialData['leftRequirementPackageCatalog']
    >(
      SPECIFICATION_PRELOAD_ERROR_KEYS.specificationRequirementPackages,
      {
        pagination: {
          count: 0,
          hasMore: false,
          limit: DEFAULT_SPECIFICATION_REQUIREMENT_PACKAGE_PAGE_LIMIT,
          nextCursor: null,
        },
        requirementPackages: [],
        selectedRequirementPackages: [],
      },
      () =>
        querySpecificationRequirementPackagePage(db, {
          limit: DEFAULT_SPECIFICATION_REQUIREMENT_PACKAGE_PAGE_LIMIT,
          specificationId: spec.id,
        }),
    ),
    capture<NormReferenceOption[]>('left norm references', [], () =>
      listLinkedNormReferenceOptions(db),
    ),
    capture<NormReferenceOption[]>('right norm references', [], () =>
      listLinkedNormReferenceOptions(db, [3]),
    ),
  ])

  let availableRequirements: CaptureResult<
    RequirementsSpecificationDetailInitialData['availableRequirements']
  >
  try {
    availableRequirements = {
      value: await availableRequirementsPromise,
    }
  } catch (error) {
    if (
      isRequirementsServiceError(error) &&
      (error.status === 401 || error.status === 403)
    ) {
      const summary = await getSpecificationForbiddenSummaryById(
        db,
        specResult.value.id,
      )
      return emptyDetailInitialData(
        null,
        specResult.error ? [specResult.error] : [],
        {
          forbidden: summary
            ? {
                responsible: summary.responsible,
                specification: {
                  name: summary.name,
                  specificationCode: summary.specificationCode,
                },
              }
            : undefined,
        },
      )
    }
    logSanitizedError('Failed to preload specification data', error, {
      resourceKey: 'available requirements',
    })
    availableRequirements = {
      error: {
        key: 'available requirements',
        message: partialDataErrorMessage,
      },
      value: { hasMore: false, nextCursor: null, rows: [] },
    }
  }

  return {
    aiGenerationAvailability: aiGenerationAvailability.value,
    areas: areas.value,
    availableNeedsRefs: needsRefs.value,
    availableRequirements: availableRequirements.value,
    errors: [
      specResult.error,
      areas.error,
      requirementPackages.error,
      needsRefs.error,
      specificationGovernanceObjectTypes.error,
      specificationImplementationTypes.error,
      specificationLifecycleStatuses.error,
      specificationItemStatuses.error,
      specificationItems.error,
      availableRequirements.error,
      leftRequirementPackageCatalog.error,
      leftNormReferenceOptions.error,
      rightNormReferenceOptions.error,
      aiGenerationAvailability.error,
    ].filter((error): error is SpecificationPreloadError => !!error),
    leftRequirementPackageCatalog: leftRequirementPackageCatalog.value,
    leftNormReferenceOptions: leftNormReferenceOptions.value,
    requirementPackages: requirementPackages.value,
    rightNormReferenceOptions: rightNormReferenceOptions.value,
    spec,
    specificationImplementationTypes: specificationImplementationTypes.value,
    specificationItemStatuses: specificationItemStatuses.value,
    specificationItems: specificationItems.value,
    specificationLifecycleStatuses: specificationLifecycleStatuses.value,
    specificationGovernanceObjectTypes:
      specificationGovernanceObjectTypes.value,
  }
}

export async function loadAuthorizedSpecificationCode(
  routeParam: string,
): Promise<string | null> {
  const id = positiveIntegerStringSchema.safeParse(routeParam)
  if (!id.success || routeParam !== String(id.data)) return null
  const context = await createServerComponentRequestContext({
    path: `/specifications/${id.data}`,
  })
  try {
    const db = await getRequestSqlServerDataSource()
    const { authorization } = createRequirementsRuntime(db)
    await authorization.assertAuthorized(
      { kind: 'get_specification_items', specificationId: id.data },
      context,
    )
    return await getSpecificationCodeById(db, id.data)
  } catch (error) {
    if (!isRequirementsServiceError(error) || error.status >= 500) {
      logSanitizedError('Failed to resolve specification title', error)
    }
    return null
  }
}

export async function resolveRequirementsSpecificationRouteParam(
  value: string,
  expectedCode?: string,
): Promise<{
  fromCode: boolean
  id: number
  matchesExpectedCode?: boolean
} | null> {
  const db = await getRequestSqlServerDataSource()
  if (/^\d+$/.test(value)) {
    const parsedId = positiveIntegerStringSchema.safeParse(value)
    if (!parsedId.success) return null
    const specification = await findSpecificationIdentity(
      db,
      parsedId.data,
      expectedCode,
    )
    return specification ? { fromCode: false, ...specification } : null
  }

  const specification = await getSpecificationByCode(db, value)
  return specification ? { fromCode: true, id: specification.id } : null
}

async function readRequirementsSpecificationsInitialData(
  locale: 'en' | 'sv',
): Promise<RequirementsSpecificationsInitialData> {
  const capture = createCapture(await specificationPreloadErrorMessage(locale))
  const db = await getRequestSqlServerDataSource()
  const context = await createServerComponentRequestContext({
    path: '/specifications',
  })
  const [
    specifications,
    governanceObjectTypes,
    implementationTypes,
    lifecycleStatuses,
  ] = await Promise.all([
    capture<Specification[]>('requirements specifications', [], async () => {
      const catalog = await listSpecificationsForActorCatalog(db, {
        actorHsaId: context.actor.hsaId,
        canReadAll: canReadAllSpecifications(context),
      })
      const specs = catalog.specifications as Specification[]
      const coAuthorIdsBySpecification = catalog.coAuthorHsaIdsBySpecification
      return specs.map(spec => ({
        ...spec,
        permissions: specificationPermissions(context, {
          coAuthorHsaIds: coAuthorIdsBySpecification.get(spec.id) ?? [],
          responsibleHsaId: spec.responsibleHsaId,
        }),
      }))
    }),
    capture<SpecificationTaxonomyItem[]>(
      'specification governance object types',
      [],
      () => listSpecificationGovernanceObjectTypes(db),
    ),
    capture<SpecificationTaxonomyItem[]>(
      'specification implementation types',
      [],
      () => listSpecificationImplementationTypes(db),
    ),
    capture<SpecificationTaxonomyItem[]>(
      'specification lifecycle statuses',
      [],
      () => listSpecificationLifecycleStatuses(db),
    ),
  ])

  return {
    collectionPermissions: {
      canCreateSpecification: canCreateSpecification(context),
    },
    errors: [
      specifications.error,
      governanceObjectTypes.error,
      implementationTypes.error,
      lifecycleStatuses.error,
    ].filter((error): error is SpecificationPreloadError => !!error),
    implementationTypes: implementationTypes.value,
    lifecycleStatuses: lifecycleStatuses.value,
    governanceObjectTypes: governanceObjectTypes.value,
    specifications: specifications.value,
  }
}

export function loadRequirementsSpecificationsInitialData(
  locale: 'en' | 'sv',
): Promise<RequirementsSpecificationsInitialData> {
  return observeSpecificationPageRead(
    specificationOperations.list,
    () => readRequirementsSpecificationsInitialData(locale),
    data => (data.errors.length > 0 ? 500 : 200),
  )
}

export function loadRequirementsSpecificationDetailInitialData(
  options: Parameters<typeof readRequirementsSpecificationDetailInitialData>[0],
): Promise<RequirementsSpecificationDetailInitialData> {
  return observeSpecificationPageRead(
    specificationOperations.detail,
    () => readRequirementsSpecificationDetailInitialData(options),
    data =>
      data.errors.length > 0
        ? 500
        : data.notFound
          ? 404
          : !data.spec
            ? 403
            : 200,
  )
}
