import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps, ForwardedRef, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import RequirementDetailClient from '@/app/[locale]/requirements/[id]/requirement-detail-client'
import { ConfirmModalProvider } from '@/components/ConfirmModal'
import {
  DetailResourceCache,
  type RequirementDetailPrefetchEvent,
} from '@/lib/requirements/detail-prefetch'
import type {
  DeleteDraftResult,
  RequirementDetailResponse,
  RequirementLocalizedEntity,
  RequirementVersionDetail,
} from '@/lib/requirements/types'

const routerPush = vi.fn()
const routerReplace = vi.fn()
const routerRefresh = vi.fn()
const pdfDownloadState = vi.hoisted(() => ({
  clearError: vi.fn(),
  download: vi.fn(),
}))
const localeState = vi.hoisted(() => ({ value: 'sv' }))
let resizeObserverCallback: ResizeObserverCallback | null = null
let mutationObserverCallback: MutationCallback | null = null

vi.mock('next-intl', () => ({
  useFormatter: () => ({
    dateTime: (date: Date, opts?: Intl.DateTimeFormatOptions) =>
      date.toLocaleDateString('sv', opts),
  }),
  useLocale: () => localeState.value,
  useTranslations: (namespace: string) => {
    const translations: Record<
      string,
      string | ((values?: Record<string, number | string>) => string)
    > = {
      'common.archive': 'Archive',
      'common.archiveTooltip': 'Archive requirement',
      'common.cancel': 'Cancel',
      'common.close': 'Close',
      'common.confirm': 'Confirm',
      'common.delete': 'Delete',
      'common.edit': 'Edit',
      'common.editTooltip': 'Edit requirement',
      'common.loading': 'Loading',
      'common.no': 'No',
      'common.noResults': 'No results',
      'common.reactivate': 'Restore',
      'common.reports': 'Reports',
      'common.restoreVersion': 'Restore version',
      'common.copied': 'Copied',
      'common.share': 'Share',
      'common.version': 'Version',
      'requirement.acceptanceCriteria': 'Acceptance criteria',
      'requirement.archiveConfirm': 'Archive this requirement?',
      'requirement.archiveInitiateConfirm':
        'Initiate archiving review for this requirement?',
      'requirement.approveArchiving': 'Approve Archiving',
      'requirement.approveArchivingConfirm':
        'Archive this requirement? This is final.',
      'requirement.approveArchivingTooltip': 'Approve archiving',
      'requirement.cancelArchiving': 'Cancel Archiving',
      'requirement.cancelArchivingConfirm':
        'Cancel archiving and return to Published?',
      'requirement.cancelArchivingTooltip': 'Cancel archiving',
      'requirement.area': 'Requirement area',
      'requirement.backToLatest': 'Back to latest',
      'requirement.category': 'Category',
      'requirement.deleteDraftConfirm': 'Delete this draft?',
      'requirement.deleteDraftCascadeWarning': values =>
        `Deleting this draft will also delete the requirement and ${values?.count} linked improvement suggestions.`,
      'requirement.deleteDraftSuggestionCheckFailed':
        'Linked improvement suggestions could not be checked. The draft was not deleted.',
      'requirement.description': 'Requirement text',
      'requirement.draftVersionAvailableBanner': values =>
        `Draft version v${values?.version} is available`,
      'requirement.displayedVersion': 'Displayed version',
      'requirement.pendingVersionBanner': values =>
        `Pending version v${values?.version} ${values?.status}`,
      'requirement.specificationItemStatus': 'Usage status',
      'requirement.publishedVersionAvailableBanner': values =>
        `Published version v${values?.version} is available`,
      'requirement.noPublishedVersion':
        'There is no published version of this requirement.',
      'requirement.downloadHistoryReportPdf': 'History Report',
      'requirement.downloadReviewReportPdf': 'Review Report',
      'requirement.downloadSuggestionHistoryReportPdf':
        'Improvement Suggestion History',
      'requirement.readOnlyNotice':
        'You can read this requirement, but you cannot change it.',
      'requirement.specificationCount': 'Used in specification',
      'requirement.publishConfirm': 'Publish this requirement?',
      'requirement.reactivateConfirm':
        'Restore this requirement? A new draft version will be created.',
      'requirement.reference': 'Reference',
      'requirement.reviewVersionAvailableBanner': values =>
        `Review version v${values?.version} is available`,
      'requirement.verifiable': 'Verifiable',
      'requirement.restoreConfirm': 'Restore this version?',
      'requirement.requirementPackage': 'RequirementPackage',
      'requirement.shareLinkInline': 'Copy link (list view)',
      'requirement.shareLinkPage': 'Copy link (detail page)',
      'requirement.sendBackToDraftConfirm': 'Send back to draft?',
      'requirement.transitionToGranskning': 'Send to review',
      'requirement.transitionToPublicerad': 'Publish',
      'requirement.transitionToUtkast': 'Send back to draft',
      'requirement.type': 'Type',
      'requirement.qualityCharacteristic': 'Quality characteristic',
      'requirement.viewingOlderVersion': values =>
        `Viewing older version v${values?.version}`,
      'improvementSuggestion.fetchFailed':
        'Kunde inte ladda förbättringsförslag.',
      'improvementSuggestion.noSuggestions':
        'Det finns inga förbättringsförslag att visa.',
      'improvementSuggestion.title': 'Förbättringsförslag',
      'specification.needsReference': 'Needs reference',
      'specification.unlinkLibraryRequirementAction':
        'Remove from specification',
      'deviation.downloadDeviationReviewReportPdf': 'Deviation Review Report',
      'deviation.requestDeviation': 'Request deviation',
    }

    return (key: string, values?: Record<string, number | string>) => {
      const entry = translations[`${namespace}.${key}`]
      if (typeof entry === 'function') return entry(values)
      return entry ?? `${namespace}.${key}`
    }
  },
}))

vi.mock('@/components/generated-output/useGeneratedOutputDownload', () => ({
  useGeneratedOutputDownload: () => ({
    clearError: pdfDownloadState.clearError,
    dialog: null,
    download: pdfDownloadState.download,
    downloading: false,
    error: null,
  }),
}))

vi.mock('@/i18n/routing', () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) =>
    `/${locale}${href}`,
  Link: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode
    href: string
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  useRouter: () => ({
    push: routerPush,
    replace: routerReplace,
    refresh: routerRefresh,
  }),
}))

vi.mock('@/components/StatusStepper', () => ({
  default: ({
    currentStatusId,
    statuses,
  }: {
    currentStatusId: number
    statuses: { id: number }[]
  }) => (
    <div data-testid="status-stepper">
      {`status:${currentStatusId};count:${statuses.length}`}
    </div>
  ),
}))

vi.mock('@/components/VersionHistory', () => {
  const React = require('react')

  return {
    default: React.forwardRef(function MockVersionHistory(
      {
        onVersionSelect,
        versions,
      }: {
        onVersionSelect: (versionNumber: number) => void
        versions: { id: number; versionNumber: number }[]
      },
      ref: ForwardedRef<HTMLDivElement>,
    ) {
      return (
        <div data-testid="version-history" ref={ref}>
          {versions.map(version => (
            <button
              data-version-number={version.versionNumber}
              key={version.id}
              onClick={() => onVersionSelect(version.versionNumber)}
              type="button"
            >
              {`v${version.versionNumber}`}
            </button>
          ))}
        </div>
      )
    }),
  }
})

type RequirementLocalizedEntityOverride = {
  id?: number
  nameEn: string | null
  nameSv: string | null
}

type RequirementPackageOverride = {
  requirementPackage: {
    id: number
    name: string | null
    ownerId?: number | null
    purposeAndScope?: string | null
  }
}

type RequirementVersionOverrides = Omit<
  Partial<RequirementVersionDetail>,
  'category' | 'qualityCharacteristic' | 'type' | 'versionRequirementPackages'
> & {
  id?: number
  category?: RequirementLocalizedEntityOverride | null
  qualityCharacteristic?: RequirementLocalizedEntityOverride | null
  type?: RequirementLocalizedEntityOverride | null
  versionRequirementPackages?: RequirementPackageOverride[]
}

function toLocalizedEntity(
  value: RequirementLocalizedEntityOverride | null | undefined,
  fallbackId: number,
): RequirementLocalizedEntity | null {
  if (value == null) {
    return null
  }

  return {
    id: value.id ?? fallbackId,
    nameEn: value.nameEn,
    nameSv: value.nameSv,
  }
}

function toVersionRequirementPackages(
  requirementPackages: RequirementPackageOverride[] | undefined,
): RequirementVersionDetail['versionRequirementPackages'] {
  return (requirementPackages ?? []).map(({ requirementPackage }) => ({
    requirementPackage: {
      id: requirementPackage.id,
      name: requirementPackage.name,
      ownerId: requirementPackage.ownerId ?? null,
      purposeAndScope: requirementPackage.purposeAndScope ?? null,
    },
  }))
}

function makeVersion(
  versionNumber: number,
  overrides: RequirementVersionOverrides = {},
): RequirementVersionDetail {
  const {
    category,
    qualityCharacteristic,
    type,
    versionRequirementPackages,
    ...rest
  } = overrides

  return {
    acceptanceCriteria: `Acceptance ${versionNumber}`,
    archiveInitiatedAt: null,
    archivedAt: null,
    category: toLocalizedEntity(category, 10),
    createdAt: `2026-03-${String(versionNumber).padStart(2, '0')}`,
    createdBy: 'Owner',
    description: `Description ${versionNumber}`,
    editedAt: null,
    id: versionNumber,
    ownerName: 'Owner',
    publishedAt: null,
    verifiable: false,
    revisionToken: `11111111-1111-4111-8111-${String(versionNumber).padStart(12, '0')}`,
    qualityCharacteristic: toLocalizedEntity(qualityCharacteristic, 30),
    priorityLevel: null,
    status: 1,
    statusColor: '#3b82f6',
    statusNameEn: 'Draft',
    statusNameSv: 'Utkast',
    type: toLocalizedEntity(type, 20),
    verificationMethod: null,
    versionNumber,
    versionRequirementPackages: toVersionRequirementPackages(
      versionRequirementPackages,
    ),
    versionNormReferences: [],
    ...rest,
  }
}

function makeRequirement(
  versions: RequirementDetailResponse['versions'],
  overrides: Partial<Omit<RequirementDetailResponse, 'area' | 'versions'>> & {
    area?: {
      id?: number
      name: string
      ownerHsaId?: string
      ownerName?: string | null
      prefix?: string
    } | null
  } = {},
): RequirementDetailResponse {
  const { area, ...rest } = overrides

  return {
    area:
      area === null
        ? null
        : {
            id: area?.id ?? 1,
            name: area?.name ?? 'Core platform',
            ownerHsaId: area?.ownerHsaId ?? 'SE5560000001-area1',
            ownerName: area?.ownerName ?? 'SE5560000001-area1',
            prefix: area?.prefix ?? 'CORE',
          },
    createdAt: '2026-03-01T00:00:00Z',
    id: 123,
    isArchived: false,
    specificationCount: 0,
    uniqueId: 'REQ-123',
    versions,
    permissions: {
      allowedTransitionStatusIds: [1, 2, 3, 4],
      canArchive: true,
      canDeleteDraft: true,
      canEdit: true,
      canManageSuggestions: true,
      canReactivate: true,
      canRestore: true,
      canViewHistory: true,
    },
    ...rest,
  }
}

const draftStatus = {
  color: '#3b82f6',
  id: 1,
  nameEn: 'Draft',
  nameSv: 'Utkast',
  sortOrder: 1,
}
const reviewStatus = {
  color: '#eab308',
  id: 2,
  nameEn: 'Review',
  nameSv: 'Granskning',
  sortOrder: 2,
}
const publishedStatus = {
  color: '#22c55e',
  id: 3,
  nameEn: 'Published',
  nameSv: 'Publicerad',
  sortOrder: 3,
}
const archivedStatus = {
  color: '#6b7280',
  id: 4,
  nameEn: 'Archived',
  nameSv: 'Arkiverad',
  sortOrder: 4,
}

const statusesPayload = {
  statuses: [publishedStatus, archivedStatus, draftStatus, reviewStatus],
  transitions: [
    { fromStatus: draftStatus, toStatus: reviewStatus },
    { fromStatus: reviewStatus, toStatus: draftStatus },
    { fromStatus: reviewStatus, toStatus: publishedStatus },
    { fromStatus: publishedStatus, toStatus: reviewStatus },
    { fromStatus: reviewStatus, toStatus: archivedStatus },
  ],
}

function response(body: unknown, ok = true) {
  return {
    json: async () => structuredClone(body),
    ok,
  } as Response
}

function createDeferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(resolver => {
    resolve = resolver
  })

  return { promise, resolve }
}

type RequirementDetailTestDeviation = {
  createdAt: string
  createdBy: string | null
  decidedAt: string | null
  decidedBy: string | null
  decision: number | null
  decisionMotivation: string | null
  id: number
  isReviewRequested: number
  motivation: string
}

type RequirementDetailTestSuggestion = {
  content: string
  createdAt: string
  createdBy: string | null
  id: number
  isReviewRequested: number
  requirementVersionId: number | null
  resolution: number | null
  resolutionMotivation: string | null
  resolvedAt: string | null
  resolvedBy: string | null
}

function setupFetch({
  addToSpecificationHandler,
  archiveHandler,
  deleteDraftNextRequirement,
  deleteDraftResponse = {
    deleted: [
      {
        requirementUniqueId: 'REQ-123',
        type: 'draftRequirementVersion',
        versionNumber: 2,
      },
    ],
  },
  deviations = [],
  initialRequirement,
  needsReferencesHandler,
  specificationItemDetail,
  specifications = [],
  specificationsHandler,
  reactivateNextRequirement,
  restoreHandler,
  restoreNextRequirement,
  suggestions = [],
  suggestionsHandler,
  transitionNextRequirement,
  transitionHandler,
}: {
  addToSpecificationHandler?: (
    specificationId: string,
    init?: RequestInit,
  ) => Promise<Response> | Response
  archiveHandler?: (init?: RequestInit) => Promise<Response> | Response
  deleteDraftNextRequirement?: ReturnType<typeof makeRequirement>
  deleteDraftResponse?: DeleteDraftResult
  deviations?: RequirementDetailTestDeviation[]
  initialRequirement: ReturnType<typeof makeRequirement>
  needsReferencesHandler?: (
    specificationId: string,
    signal?: AbortSignal,
  ) => Promise<Response> | Response
  specificationItemDetail?: {
    needsReference: string | null
    needsReferenceId: number | null
    specificationItemId: number
    specificationItemStatusColor: string | null
    specificationItemStatusId: number | null
    specificationItemStatusNameEn: string | null
    specificationItemStatusNameSv: string | null
  }
  specifications?: { id: number; name: string }[]
  specificationsHandler?: () => Promise<Response> | Response
  reactivateNextRequirement?: ReturnType<typeof makeRequirement>
  restoreHandler?: (init?: RequestInit) => Promise<Response> | Response
  restoreNextRequirement?: ReturnType<typeof makeRequirement>
  suggestions?: RequirementDetailTestSuggestion[]
  suggestionsHandler?: () => Promise<Response> | Response
  transitionNextRequirement?: ReturnType<typeof makeRequirement>
  transitionHandler?: (init?: RequestInit) => Promise<Response> | Response
}) {
  let currentRequirement = structuredClone(initialRequirement)

  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'

      if (url === '/api/requirement-statuses') {
        return response(statusesPayload)
      }

      const requirementDetailUrls = new Set([
        `/api/requirements/${currentRequirement.id}`,
        `/api/requirements/${currentRequirement.uniqueId}`,
      ])
      if (requirementDetailUrls.has(url) && method === 'GET') {
        return response(currentRequirement)
      }

      if (
        url === `/api/requirements/${currentRequirement.id}` &&
        method === 'DELETE'
      ) {
        if (archiveHandler) {
          return archiveHandler(init)
        }
        return response({})
      }

      if (
        url === `/api/requirements/${currentRequirement.id}/delete-draft` &&
        method === 'POST'
      ) {
        if (deleteDraftNextRequirement) {
          currentRequirement = structuredClone(deleteDraftNextRequirement)
        }
        return response(deleteDraftResponse)
      }

      if (
        url === `/api/requirement-transitions/${currentRequirement.id}` &&
        method === 'POST'
      ) {
        if (transitionHandler) {
          return transitionHandler(init)
        }
        if (transitionNextRequirement) {
          currentRequirement = structuredClone(transitionNextRequirement)
        }
        return response({})
      }

      if (
        url === `/api/requirements/${currentRequirement.id}/restore` &&
        method === 'POST'
      ) {
        if (restoreHandler) {
          return restoreHandler(init)
        }
        if (restoreNextRequirement) {
          currentRequirement = structuredClone(restoreNextRequirement)
        }
        return response({})
      }

      if (
        url === `/api/requirements/${currentRequirement.id}/reactivate` &&
        method === 'POST'
      ) {
        if (reactivateNextRequirement) {
          currentRequirement = structuredClone(reactivateNextRequirement)
        }
        return response({})
      }

      if (url === '/api/requirements-specifications' && method === 'GET') {
        if (specificationsHandler) {
          return specificationsHandler()
        }
        return response({ specifications })
      }

      const needsReferencesMatch = url.match(
        /^\/api\/requirements-specifications\/([^/]+)\/needs-references$/,
      )
      if (needsReferencesMatch) {
        if (needsReferencesHandler) {
          return needsReferencesHandler(
            needsReferencesMatch[1] ?? '',
            init?.signal ?? undefined,
          )
        }
        return response({ needsReferences: [] })
      }

      const specificationItemDetailMatch = url.match(
        /^\/api\/requirements-specifications\/([^/]+)\/items\/(\d+)$/,
      )
      if (method === 'GET' && specificationItemDetailMatch) {
        return response(
          specificationItemDetail ?? {
            needsReference: null,
            needsReferenceId: null,
            specificationItemId: Number(specificationItemDetailMatch[2] ?? 0),
            specificationItemStatusColor: null,
            specificationItemStatusId: null,
            specificationItemStatusNameEn: null,
            specificationItemStatusNameSv: null,
          },
        )
      }

      const specificationItemDeviationsMatch = url.match(
        /^\/api\/specification-item-deviations\/(\d+)$/,
      )
      if (method === 'GET' && specificationItemDeviationsMatch) {
        return response({ deviations })
      }

      const addToSpecificationMatch = url.match(
        /^\/api\/requirements-specifications\/([^/]+)\/items$/,
      )
      if (method === 'POST' && addToSpecificationMatch) {
        if (addToSpecificationHandler) {
          return addToSpecificationHandler(
            addToSpecificationMatch[1] ?? '',
            init,
          )
        }
        return response({})
      }

      if (
        url === `/api/requirement-suggestions/${currentRequirement.id}` &&
        method === 'GET'
      ) {
        if (suggestionsHandler) {
          return suggestionsHandler()
        }
        return response({ suggestions })
      }

      throw new Error(`Unhandled fetch: ${method} ${url}`)
    },
  )

  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function renderSubject(
  props?: Partial<ComponentProps<typeof RequirementDetailClient>>,
) {
  const merged = { requirementId: 123 as number | string, ...props }
  return render(
    <ConfirmModalProvider>
      <RequirementDetailClient
        {...(merged as ComponentProps<typeof RequirementDetailClient>)}
      />
    </ConfirmModalProvider>,
  )
}

describe('RequirementDetailClient', () => {
  beforeEach(() => {
    localeState.value = 'sv'
    routerPush.mockReset()
    routerReplace.mockReset()
    routerRefresh.mockReset()
    pdfDownloadState.clearError.mockReset()
    pdfDownloadState.download.mockReset()
    pdfDownloadState.download.mockResolvedValue(undefined)
    resizeObserverCallback = null
    mutationObserverCallback = null

    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        constructor(callback: ResizeObserverCallback) {
          resizeObserverCallback = callback
        }

        disconnect() {}
        observe() {}
        unobserve() {}
      },
    )
    vi.stubGlobal(
      'MutationObserver',
      class MutationObserver {
        constructor(callback: MutationCallback) {
          mutationObserverCallback = callback
        }

        disconnect() {}
        observe() {}
        takeRecords() {
          return []
        }
      },
    )
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 1
    })
    vi.stubGlobal('cancelAnimationFrame', vi.fn())
  })

  afterEach(async () => {
    // The mocked router never commits the destination.
    window.dispatchEvent(new Event('pagehide'))
    await Promise.resolve()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows the inline loading state while the requirement request is pending', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )

    renderSubject({ inline: true })

    expect(screen.getByText('Loading')).toBeInTheDocument()
  })

  it('keeps loading modal document events from closing the overlay', () => {
    const onClose = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )

    renderSubject({ onClose })

    const document = screen.getByRole('document')
    fireEvent.click(document)
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('shows the published version and disables editing while a draft is pending', async () => {
    const requirement = makeRequirement([
      makeVersion(3, {
        description: 'Draft description',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(2, {
        acceptanceCriteria: 'Published acceptance',
        description: 'Published description',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        versionRequirementPackages: [
          {
            requirementPackage: {
              id: 1,
              name: 'Bestallning',
            },
          },
        ],
      }),
    ])

    setupFetch({ initialRequirement: requirement })

    renderSubject({ inline: true })

    expect(await screen.findByText('Published description')).toBeInTheDocument()

    expect(
      screen.getByRole('heading', {
        name: /Verification method|verificationMethod/u,
      }),
    ).toBeInTheDocument()

    // Edit button is disabled (pending draft exists above published)
    const editBtn = screen.getByRole('button', { name: 'Edit' })
    expect(editBtn).toBeDisabled()

    expect(resizeObserverCallback).not.toBeNull()
    expect(mutationObserverCallback).not.toBeNull()

    act(() => {
      resizeObserverCallback?.([], {} as ResizeObserver)
      mutationObserverCallback?.([], {} as MutationObserver)
    })

    expect(screen.getByText('Published description')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'v2' })).toBeInTheDocument()
  })

  it('shows type and quality characteristic in the detail view when present', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Test description',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        type: { nameEn: 'Functional', nameSv: 'Funktionellt' },
        qualityCharacteristic: {
          nameEn: 'Maintainability',
          nameSv: 'Underhållbarhet',
        },
        priorityLevel: {
          code: 'P4',
          color: '#f97316',
          iconName: 'ArrowUpRight',
          id: 4,
          nameEn: 'High',
          nameSv: 'Hög',
          sortOrder: 4,
        },
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: true })

    expect(await screen.findByText('Test description')).toBeInTheDocument()
    expect(screen.getByText('Type')).toBeInTheDocument()
    expect(screen.getByText('Funktionellt')).toBeInTheDocument()
    expect(screen.getByText('Quality characteristic')).toBeInTheDocument()
    expect(screen.getByText('Underhållbarhet')).toBeInTheDocument()
    const priorityBadge = screen.getByText('P4 – Hög').closest('.status-badge')
    expect(priorityBadge).toHaveAttribute('data-accent-color', '#f97316')
    expect(priorityBadge?.querySelector('svg')).toBeTruthy()
  })

  it('shows a priority code without a dangling separator when names are missing', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Priority code fallback requirement',
        priorityLevel: {
          code: 'P4',
          color: '#f97316',
          iconName: null,
          id: 4,
          nameEn: '',
          nameSv: '',
          sortOrder: 4,
        },
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: true })

    await screen.findByText('Priority code fallback requirement')
    const priorityBadge = screen.getByText('P4').closest('.status-badge')
    expect(priorityBadge).toBeInTheDocument()
    expect(priorityBadge).not.toHaveTextContent('–')
  })

  it('renders English and nullable detail fallbacks while navigating versions', async () => {
    localeState.value = 'en'
    const current = makeVersion(2, {
      acceptanceCriteria: null,
      category: null,
      description: null,
      publishedAt: '2026-03-02',
      qualityCharacteristic: null,
      status: 3,
      statusColor: null,
      statusNameEn: 'Published',
      statusNameSv: null,
      type: null,
      verificationMethod: null,
    })
    current.versionNormReferences = undefined as never
    current.versionRequirementPackages = undefined as never
    const older = makeVersion(1, {
      description: 'Older English requirement',
      publishedAt: '2026-03-01',
      status: 3,
      statusColor: '#22c55e',
      statusNameEn: 'Published',
      statusNameSv: null,
      versionNormReferences: [
        {
          normReference: {
            id: 9,
            issuer: 'Issuer',
            name: 'Norm name',
            normReferenceId: 'NORM-9',
            reference: 'Section 9',
            type: 'law',
            uri: null,
            version: null,
          },
        },
      ],
      versionRequirementPackages: [
        { requirementPackage: { id: 55, name: '   ' } },
      ],
    })
    const requirement = makeRequirement([current, older], { area: null })
    requirement.permissions = undefined as never
    setupFetch({ initialRequirement: requirement })

    renderSubject({ defaultVersion: 2 })

    await screen.findByText('REQ-123')
    expect(screen.queryByText('Core platform')).not.toBeInTheDocument()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('button', { name: 'v1' }))

    expect(screen.getByText('Older English requirement')).toBeInTheDocument()
    expect(screen.getByText('55')).toBeInTheDocument()
    expect(screen.getByText('NORM-9')).toBeInTheDocument()
    expect(routerReplace).toHaveBeenCalledWith('/requirements/123/1', {
      scroll: false,
    })
  })

  it('renders the specification count in the detail view', async () => {
    const requirement = makeRequirement(
      [
        makeVersion(1, {
          description: 'Specification count requirement',
          publishedAt: '2026-03-01',
          status: 3,
          statusColor: '#22c55e',
          statusNameEn: 'Published',
          statusNameSv: 'Publicerad',
        }),
      ],
      { specificationCount: 5 },
    )

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: true })

    expect(
      await screen.findByText('Specification count requirement'),
    ).toBeInTheDocument()
    expect(screen.getByText('Used in specification')).toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()
  })

  it.each([undefined, 1])(
    'reports a usable history opening when the requested version is rendered (expected ID: %s)',
    async expectedVersionId => {
      const requirement = makeRequirement([
        makeVersion(2, { description: 'Published requirement', status: 3 }),
        makeVersion(1, { description: 'Requested history version', status: 4 }),
      ])
      setupFetch({ initialRequirement: requirement })
      const usable: boolean[] = []
      vi.stubGlobal('fetchLater', (_url: string, init: RequestInit) => {
        const report = JSON.parse(String(init.body))
        if (
          report.view === 'requirement_history' &&
          report.outcome === 'success'
        ) {
          usable.push(screen.queryByText('Requested history version') !== null)
        }
      })

      renderSubject({ defaultVersion: 1, expectedVersionId })
      await screen.findByText('Requested history version')

      expect(usable).toEqual([true])
    },
  )

  it.each([true, false])(
    'reports a missing standalone version as rejected while showing the published fallback (can read history: %s)',
    async canViewHistory => {
      const requirement = makeRequirement([
        makeVersion(2, { description: 'Published requirement', status: 3 }),
      ])
      requirement.permissions.canViewHistory = canViewHistory
      setupFetch({ initialRequirement: requirement })
      const outcomes: string[] = []
      vi.stubGlobal('fetchLater', (_url: string, init: RequestInit) => {
        const report = JSON.parse(String(init.body))
        if (report.view === 'requirement_history') outcomes.push(report.outcome)
      })

      renderSubject({ defaultVersion: 1 })

      await screen.findByText('Published requirement')
      window.dispatchEvent(new Event('pagehide'))
      expect(outcomes).toEqual(['rejected'])
    },
  )

  it('rejects a link whose version number exists with a different version ID', async () => {
    const requirement = makeRequirement([
      makeVersion(2, { description: 'Published requirement', status: 3 }),
      makeVersion(1, { description: 'Other history version', status: 4 }),
    ])
    setupFetch({ initialRequirement: requirement })
    const outcomes: string[] = []
    vi.stubGlobal('fetchLater', (_url: string, init: RequestInit) => {
      const report = JSON.parse(String(init.body))
      if (report.view === 'requirement_history') outcomes.push(report.outcome)
    })

    renderSubject({ defaultVersion: 1, expectedVersionId: 3 })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'improvementSuggestion.implementationUnavailable',
    )
    expect(screen.queryByText('Other history version')).not.toBeInTheDocument()
    expect(outcomes).toEqual(['rejected'])
  })

  it('shows read-only state and hides lifecycle controls when mutation permissions are denied', async () => {
    const requirement = makeRequirement(
      [
        makeVersion(1, {
          description: 'Read-only published requirement',
          publishedAt: '2026-03-01',
          status: 3,
          statusColor: '#22c55e',
          statusNameEn: 'Published',
          statusNameSv: 'Publicerad',
        }),
      ],
      {
        permissions: {
          allowedTransitionStatusIds: [],
          canArchive: false,
          canDeleteDraft: false,
          canEdit: false,
          canManageSuggestions: false,
          canReactivate: false,
          canRestore: false,
          canViewHistory: false,
        },
      },
    )

    setupFetch({ initialRequirement: requirement })
    renderSubject()

    expect(
      await screen.findByText('Read-only published requirement'),
    ).toBeInTheDocument()
    expect(
      screen.getByText(
        'You can read this requirement, but you cannot change it.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Archive' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Publish' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument()
  })

  it('shows needs reference and usage status in specification-context inline detail metadata', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Specification context requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specificationItemDetail: {
        needsReference: 'Shared specification need',
        needsReferenceId: 81,
        specificationItemId: 31,
        specificationItemStatusColor: '#f59e0b',
        specificationItemStatusId: 2,
        specificationItemStatusNameEn: 'Ongoing',
        specificationItemStatusNameSv: 'Pågående',
      },
    })

    renderSubject({
      inline: true,
      specificationItemId: 31,
      specificationId: 1,
      requirementId: 123,
    })

    expect(
      await screen.findByText('Specification context requirement'),
    ).toBeInTheDocument()
    expect(screen.getByText('Needs reference')).toBeInTheDocument()
    expect(screen.getByText('Shared specification need')).toBeInTheDocument()
    expect(screen.getByText('Usage status')).toBeInTheDocument()
    expect(screen.getByText('Pågående')).toBeInTheDocument()
  })

  it('places the standard remove action directly after request deviation in the specification rail', async () => {
    const onRemoveFromSpecification = vi.fn()
    setupFetch({
      initialRequirement: makeRequirement([
        makeVersion(1, {
          description: 'Removable specification requirement',
          publishedAt: '2026-03-01',
          status: 3,
          statusColor: '#22c55e',
          statusNameEn: 'Published',
          statusNameSv: 'Publicerad',
        }),
      ]),
    })

    renderSubject({
      inline: true,
      onRemoveFromSpecification,
      requirementId: 123,
      specificationItemId: 31,
      specificationId: 1,
      specificationPermissions: {
        canEditContent: true,
        canReviewDecisions: false,
      },
    })

    const requestDeviation = await screen.findByRole('button', {
      name: 'Request deviation',
    })
    const removeFromSpecification = screen.getByRole('button', {
      name: 'Remove from specification',
    })

    expect(requestDeviation.nextElementSibling).toBe(removeFromSpecification)

    fireEvent.click(removeFromSpecification)
    expect(onRemoveFromSpecification).toHaveBeenCalledWith(
      removeFromSpecification,
    )
  })

  it('falls back to the alternate locale label when localized taxonomy names are missing', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        category: { nameEn: 'Operations', nameSv: null },
        description: 'Taxonomy fallback requirement',
        publishedAt: '2026-03-01',
        qualityCharacteristic: {
          nameEn: 'Maintainability',
          nameSv: null,
        },
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        type: { nameEn: 'Functional', nameSv: null },
        versionRequirementPackages: [
          {
            requirementPackage: { id: 1, name: 'Ordering' },
          },
        ],
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: true })

    expect(
      await screen.findByText('Taxonomy fallback requirement'),
    ).toBeInTheDocument()
    expect(screen.getByText('Operations')).toBeInTheDocument()
    expect(screen.getByText('Functional')).toBeInTheDocument()
    expect(screen.getByText('Maintainability')).toBeInTheDocument()
    expect(screen.getByText('Ordering')).toBeInTheDocument()
  })

  it.each([true, false])(
    'keeps retry focus after repeated failure and recovers in place (inline=%s)',
    async inline => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({}, { status: 500 })),
      )
      const onClose = vi.fn()
      renderSubject({ inline, onClose, defaultVersion: 1 })
      const retry = await screen.findByRole('button', {
        name: 'requirement.detailRecovery.retry',
      })

      await userEvent.click(retry)
      await waitFor(() =>
        expect(retry).toHaveAttribute('aria-disabled', 'false'),
      )
      expect(retry).toHaveFocus()
      setupFetch({ initialRequirement: makeRequirement([makeVersion(1)]) })
      await userEvent.click(retry)
      expect(await screen.findByText('Description 1')).toBeInTheDocument()
      expect(onClose).not.toHaveBeenCalled()
      expect(routerPush).not.toHaveBeenCalled()
    },
  )

  it.each(
    (
      [
        [403, 'denied'],
        [404, 'missing'],
        [401, 'expired'],
        [500, 'error'],
      ] as const
    ).flatMap(([status, state]) =>
      [false, true].map(specificationContext => ({
        status,
        state,
        specificationContext,
      })),
    ),
  )(
    'renders an alert for HTTP $status without protected content (specification context: $specificationContext)',
    async ({ status, state, specificationContext }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => Response.json({}, { status })),
      )
      renderSubject({
        inline: true,
        ...(specificationContext
          ? { specificationId: 1, specificationItemId: 31 }
          : {}),
      })
      expect(await screen.findByRole('alert')).toHaveTextContent(
        `requirement.detailRecovery.${state}`,
      )
      expect(
        screen.queryByRole('link', { name: 'Edit' }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Request deviation' }),
      ).not.toBeInTheDocument()
    },
  )

  it('does not retain a snapshot when supplied specification permissions change', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    setupFetch({ initialRequirement: makeRequirement([makeVersion(1)]) })
    const { rerender } = renderSubject({
      inline: true,
      specificationPermissions: {
        canEditContent: true,
        canReviewDecisions: true,
      },
    })
    expect(await screen.findByText('Description 1')).toBeInTheDocument()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}, { status: 500 })),
    )
    rerender(
      <ConfirmModalProvider>
        <RequirementDetailClient
          inline
          requirementId={123}
          specificationPermissions={{
            canEditContent: false,
            canReviewDecisions: false,
          }}
        />
      </ConfirmModalProvider>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.error',
    )
    expect(screen.queryByText('Description 1')).not.toBeInTheDocument()
  })

  it('recovers workflow actions locally while preserving readable detail', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = setupFetch({
      initialRequirement: makeRequirement([makeVersion(1)]),
    })
    const normalFetch = fetchMock.getMockImplementation()
    if (!normalFetch) throw new Error('Missing request fixture')
    let failure = true
    fetchMock.mockImplementation(async (url, init) =>
      String(url) === '/api/requirement-statuses' && failure
        ? Response.json({}, { status: 500 })
        : normalFetch(url, init),
    )
    renderSubject({ inline: true })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.statusesError',
    )
    expect(screen.getByText('Description 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
    const retry = screen.getByRole('button', {
      name: 'requirement.detailRecovery.retry',
    })

    failure = false
    await userEvent.click(retry)
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Send to review' }),
      ).toBeEnabled(),
    )
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it.each([403, 500])(
    'keeps specification actions available while workflow statuses load and fail with HTTP %s',
    async status => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const onRemoveFromSpecification = vi.fn()
      const fetchMock = setupFetch({
        initialRequirement: makeRequirement([makeVersion(1)]),
      })
      const normalFetch = fetchMock.getMockImplementation()
      if (!normalFetch) throw new Error('Missing request fixture')
      const pendingStatuses = Promise.withResolvers<Response>()
      fetchMock.mockImplementation(async (url, init) =>
        String(url) === '/api/requirement-statuses'
          ? pendingStatuses.promise
          : normalFetch(url, init),
      )
      renderSubject({
        inline: true,
        onRemoveFromSpecification,
        specificationId: 1,
        specificationItemId: 31,
        specificationPermissions: {
          canEditContent: true,
          canReviewDecisions: false,
        },
      })

      const requestDeviation = await screen.findByRole('button', {
        name: 'Request deviation',
      })
      const remove = screen.getByRole('button', {
        name: 'Remove from specification',
      })
      expect(requestDeviation).toBeEnabled()
      expect(remove).toBeEnabled()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(
        screen.queryByText('requirement.detailRecovery.actionsUnavailable'),
      ).not.toBeInTheDocument()

      await act(async () => {
        pendingStatuses.resolve(Response.json({}, { status }))
      })

      expect(requestDeviation).toBeEnabled()
      expect(remove).toBeEnabled()
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(
        screen.queryByRole('button', {
          name: 'requirement.detailRecovery.retry',
        }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText('requirement.detailRecovery.actionsUnavailable'),
      ).not.toBeInTheDocument()
      await userEvent.click(remove)
      expect(onRemoveFromSpecification).toHaveBeenCalledWith(remove)
    },
  )

  it('marks a failed refresh stale, blocks actions, and removes the snapshot after denial', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = setupFetch({
      initialRequirement: makeRequirement([makeVersion(1)]),
    })
    const normalFetch = fetchMock.getMockImplementation()
    if (!normalFetch) throw new Error('Missing request fixture')
    let detailStatus = 200
    fetchMock.mockImplementation(async (url, init) => {
      if (String(url) === '/api/requirement-transitions/123') detailStatus = 500
      if (String(url) === '/api/requirements/123' && detailStatus !== 200)
        return Response.json({}, { status: detailStatus })
      return normalFetch(url, init)
    })
    renderSubject({ inline: true })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Send to review' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.stale',
    )
    expect(screen.getByText('Description 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    detailStatus = 403
    await userEvent.click(
      screen.getByRole('button', { name: 'requirement.detailRecovery.retry' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.denied',
    )
    expect(screen.queryByText('Description 1')).not.toBeInTheDocument()
  })

  it('renders recoverable modal feedback when the requirement request fails', async () => {
    const onClose = vi.fn()
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({}, false)),
    )

    renderSubject({ onClose })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.error',
    )
    expect(
      screen.getByRole('button', { name: 'requirement.detailRecovery.retry' }),
    ).toBeEnabled()

    fireEvent.click(screen.getByRole('dialog'))
    expect(onClose).toHaveBeenCalledOnce()
    expect(consoleErrorSpy).toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('renders recoverable modal feedback when the requirement request rejects', async () => {
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network down')
      }),
    )

    renderSubject({ onClose: vi.fn() })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'requirement.detailRecovery.error',
    )
    expect(
      screen.getByRole('button', { name: 'requirement.detailRecovery.retry' }),
    ).toBeEnabled()
    expect(consoleErrorSpy).toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('keeps empty modal document events from closing the overlay', async () => {
    const onClose = vi.fn()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({}, false)),
    )

    renderSubject({ onClose })

    const document = await screen.findByRole('document')
    fireEvent.click(document)
    fireEvent.keyDown(document, { key: 'Enter' })
    expect(onClose).not.toHaveBeenCalled()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes the full-page detail modal when Escape is pressed inside it', async () => {
    const onClose = vi.fn()
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ onClose })

    await screen.findByText('Published requirement')

    fireEvent.keyDown(screen.getByRole('button', { name: 'Close' }), {
      key: 'Escape',
    })

    expect(onClose).toHaveBeenCalledOnce()
  })

  it('renders the full-page detail close button with touch target and focus styles', async () => {
    const onClose = vi.fn()
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ onClose })

    await screen.findByText('Published requirement')

    const closeButton = screen.getByRole('button', { name: 'Close' })
    expect(closeButton.className).toContain('min-h-11')
    expect(closeButton.className).toContain('min-w-11')
    expect(closeButton.className).toContain('focus:outline-none')
    expect(closeButton.className).toContain('focus-visible:ring-2')
    expect(closeButton.className).toContain('focus-visible:ring-offset-2')
  })

  it('renders the published display version, switches history views, and restores an older version', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(3, {
        description: 'Draft description',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(2, {
        category: { nameEn: 'Category', nameSv: 'Kategori' },
        description: 'Published description',
        publishedAt: '2026-03-02',
        verifiable: true,
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
        type: { nameEn: 'Functional', nameSv: 'Funktionell' },
        qualityCharacteristic: { nameEn: 'Business', nameSv: 'Verksamhet' },
        versionRequirementPackages: [
          {
            requirementPackage: {
              id: 1,
              name: 'Bestallning',
            },
          },
        ],
      }),
      makeVersion(1, {
        archivedAt: '2026-03-01',
        description: 'Archived description',
        verifiable: false,
        status: 4,
        statusColor: '#6b7280',
        statusNameEn: 'Archived',
        statusNameSv: 'Arkiverad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      restoreNextRequirement: requirement,
    })

    renderSubject({ onChange })

    expect(await screen.findByText('Published description')).toBeInTheDocument()
    expect(screen.getByText(/Pending version v3 Utkast/)).toBeInTheDocument()
    expect(screen.getByText('Bestallning')).toBeInTheDocument()
    expect(screen.getByText('Core platform')).toBeInTheDocument()
    expect(screen.getByText('Kategori')).toBeInTheDocument()
    expect(screen.getByText('Funktionell')).toBeInTheDocument()
    expect(screen.getByText('Verksamhet')).toBeInTheDocument()
    // Edit button is disabled because there's a pending draft version above published
    const editBtn = screen.getByRole('button', { name: 'Edit' })
    expect(editBtn).toBeDisabled()
    expect(editBtn).toHaveAttribute(
      'title',
      'requirement.editBlockedByPendingWork',
    )
    expect(screen.queryByText('No')).toBeNull()
    await waitFor(() =>
      expect(screen.getByTestId('status-stepper')).toHaveTextContent(
        'status:3;count:3',
      ),
    )

    await userEvent.click(screen.getByRole('button', { name: 'v1' }))

    expect(screen.getByText('Archived description')).toBeInTheDocument()
    expect(
      screen.getByText(/Published version v2 is available/),
    ).toBeInTheDocument()
    expect(screen.getByText('No')).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Back to latest' }),
    )
    expect(screen.getByText('Draft description')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'v1' }))
    // Restore is disabled when there's a pending draft version
    const restoreBtn = screen.getByRole('button', { name: 'Restore version' })
    expect(restoreBtn).toBeDisabled()
    expect(restoreBtn).toHaveAttribute(
      'title',
      'requirement.restoreBlockedByPendingWork',
    )
  })

  it('allows editing published content when pending work is not above the published version', async () => {
    const requirement = makeRequirement([
      makeVersion(3, {
        description: 'Published description',
        publishedAt: '2026-03-03',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
      makeVersion(2, {
        description: 'Older draft description',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject()

    expect(await screen.findByText('Published description')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/requirements/REQ-123/edit',
    )
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument()
  })

  it('initiates archiving review and stays on page after confirmation', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Published description',
        publishedAt: '2026-03-02',
        verifiable: true,
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    const fetchMock = setupFetch({ initialRequirement: requirement })

    renderSubject()

    expect(await screen.findByText('Published description')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    expect(
      screen.getByText('Initiate archiving review for this requirement?'),
    ).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/requirements/123',
      expect.objectContaining({ method: 'DELETE' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirements/123',
        expect.objectContaining({ method: 'DELETE' }),
      ),
    )
    // Should stay on page (refresh requirement) instead of navigating away
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('keeps the requirement open when archive initiation fails', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Published description',
        publishedAt: '2026-03-02',
        verifiable: true,
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      archiveHandler: () => response({ error: 'Archive failed' }, false),
    })

    renderSubject({ onChange })

    expect(await screen.findByText('Published description')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(screen.getByText('Archive failed')).toBeInTheDocument()
    })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('uses the translated fallback when archive failure has no response detail', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Archive fallback error',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      archiveHandler: () => response({}, false),
    })

    renderSubject()
    await screen.findByText('Archive fallback error')
    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(
      await screen.findByText('requirement.transitionFailed'),
    ).toBeInTheDocument()
  })

  it('approves an archiving review and closes an open detail modal', async () => {
    const events: RequirementDetailPrefetchEvent[] = []
    const onChange = vi.fn()
    const onClose = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        archiveInitiatedAt: '2026-03-03',
        description: 'Archiving requirement',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const fetchMock = setupFetch({ initialRequirement: requirement })
    const detailCache = new DetailResourceCache<
      number,
      RequirementDetailResponse
    >({
      fetchDetail: vi.fn(async () => requirement),
      keyOf: String,
      onEvent: event => events.push(event),
    })
    const detailPrefetchContext = {
      resource: 'library-requirement' as const,
      surface: 'requirements-library' as const,
    }
    await detailCache.load(123, 'prefetch', {
      ...detailPrefetchContext,
      trigger: 'pointer',
    })

    renderSubject({
      detailCache,
      detailPrefetchContext,
      onChange,
      onClose,
    })
    await screen.findByText('Archiving requirement')

    await userEvent.click(
      screen.getByRole('button', { name: 'Approve Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getByRole('button', { name: 'Approve Archiving' }),
    )
    events.length = 0
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce())
    expect(onChange).toHaveBeenCalledOnce()
    expect(events.filter(event => event.type === 'invalidated')).toEqual([
      expect.objectContaining({
        key: '123',
        type: 'invalidated',
      }),
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/requirement-transitions/123',
      expect.objectContaining({
        body: JSON.stringify({ statusId: 4 }),
        method: 'POST',
      }),
    )
  })

  it('returns to requirements after approving archiving outside a modal', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        archiveInitiatedAt: '2026-03-03',
        description: 'Archiving page requirement',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({ initialRequirement: requirement })

    renderSubject()
    await screen.findByText('Archiving page requirement')
    await userEvent.click(
      screen.getByRole('button', { name: 'Approve Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(routerPush).toHaveBeenCalledWith('/requirements'),
    )
  })

  it('reports a failed cancellation of an archiving review', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        archiveInitiatedAt: '2026-03-03',
        description: 'Archiving requirement',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      transitionHandler: () =>
        response({ error: 'Cancellation failed' }, false),
    })

    renderSubject({ onChange })
    await screen.findByText('Archiving requirement')

    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Cancellation failed')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reports a failed approval of an archiving review', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        archiveInitiatedAt: '2026-03-03',
        description: 'Archiving approval failure',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      transitionHandler: () => response({ error: 'Approval failed' }, false),
    })

    renderSubject()
    await screen.findByText('Archiving approval failure')
    await userEvent.click(
      screen.getByRole('button', { name: 'Approve Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    expect(await screen.findByText('Approval failed')).toBeInTheDocument()
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('cancels an archiving review and refreshes the requirement', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        archiveInitiatedAt: '2026-03-03',
        description: 'Archiving cancellation success',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({ initialRequirement: requirement })

    renderSubject({ onChange })
    await screen.findByText('Archiving cancellation success')
    await userEvent.click(
      screen.getByRole('button', { name: 'Cancel Archiving' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
  })

  it('refreshes after an archive response without a JSON body', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Archive without JSON',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      archiveHandler: () =>
        ({
          json: async () => {
            throw new SyntaxError('No JSON')
          },
          ok: true,
        }) as unknown as Response,
    })

    renderSubject({ onChange })
    await screen.findByText('Archive without JSON')
    await userEvent.click(screen.getByRole('button', { name: 'Archive' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(undefined))
  })

  it('keeps archived requirements actionable while a newer draft replacement exists', async () => {
    const requirement = makeRequirement(
      [
        makeVersion(2, {
          description: 'Draft replacement',
          editedAt: '2026-03-04',
          status: 1,
          statusColor: '#3b82f6',
          statusNameEn: 'Draft',
          statusNameSv: 'Utkast',
        }),
        makeVersion(1, {
          archivedAt: '2026-03-01',
          description: 'Archived description',
          publishedAt: '2026-02-28',
          status: 4,
          statusColor: '#6b7280',
          statusNameEn: 'Archived',
          statusNameSv: 'Arkiverad',
        }),
      ],
      { isArchived: true },
    )

    const fetchMock = setupFetch({
      initialRequirement: requirement,
      transitionNextRequirement: requirement,
    })

    renderSubject({ defaultVersion: 1 })

    expect(await screen.findByText('Archived description')).toBeInTheDocument()
    expect(
      screen.getByText(/Draft version v2 is available/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/requirements/REQ-123/edit',
    )

    await userEvent.click(screen.getByRole('button', { name: 'v2' }))

    expect(screen.getByText('Draft replacement')).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Send to review' }),
    )

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-transitions/123',
        expect.objectContaining({
          body: JSON.stringify({ statusId: 2 }),
          method: 'POST',
        }),
      ),
    )
  })

  it('hides the pending version banner when the latest review version is selected', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Review description',
        editedAt: '2026-03-04',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
      makeVersion(1, {
        description: 'Published description',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })

    renderSubject()

    expect(await screen.findByText('Published description')).toBeInTheDocument()
    expect(
      screen.getByText(/Pending version v2 Granskning/),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'v2' }))

    expect(screen.getByText('Review description')).toBeInTheDocument()
    expect(
      screen.queryByText(/Pending version v2 Granskning/),
    ).not.toBeInTheDocument()
  })

  it('shows the published availability banner when viewing an archived version even if a newer review version exists', async () => {
    const requirement = makeRequirement([
      makeVersion(10, {
        description: 'Review description',
        editedAt: '2026-03-04',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
      makeVersion(9, {
        description: 'Published description',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
      makeVersion(8, {
        archivedAt: '2026-02-17',
        description: 'Archived description',
        status: 4,
        statusColor: '#6b7280',
        statusNameEn: 'Archived',
        statusNameSv: 'Arkiverad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })

    renderSubject()

    expect(await screen.findByText('Published description')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'v8' }))

    const bannerText = screen.getByText(/Published version v9 is available/)
    const bannerIcon = bannerText.closest('div')?.querySelector('svg')

    expect(bannerText).toBeInTheDocument()
    expect(screen.queryByText('Viewing older version v8')).toBeNull()
    expect(bannerIcon).toBeNull()
  })

  it('falls back to the review availability banner when no newer published version exists', async () => {
    const requirement = makeRequirement([
      makeVersion(10, {
        description: 'Review description',
        editedAt: '2026-03-04',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
      makeVersion(8, {
        archivedAt: '2026-02-17',
        description: 'Archived description',
        status: 4,
        statusColor: '#6b7280',
        statusNameEn: 'Archived',
        statusNameSv: 'Arkiverad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })

    renderSubject({ defaultVersion: 8 })

    expect(await screen.findByText('Archived description')).toBeInTheDocument()

    const bannerText = screen.getByText(/Review version v10 is available/)
    const bannerIcon = bannerText.closest('div')?.querySelector('svg')

    expect(bannerText).toBeInTheDocument()
    expect(screen.queryByText('Viewing older version v8')).toBeNull()
    expect(bannerIcon).toBeNull()
  })

  it('falls back to the draft availability banner when no newer published or review version exists', async () => {
    const requirement = makeRequirement([
      makeVersion(10, {
        description: 'Draft description',
        editedAt: '2026-03-04',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(8, {
        archivedAt: '2026-02-17',
        description: 'Archived description',
        status: 4,
        statusColor: '#6b7280',
        statusNameEn: 'Archived',
        statusNameSv: 'Arkiverad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })

    renderSubject({ defaultVersion: 8 })

    expect(await screen.findByText('Archived description')).toBeInTheDocument()

    const bannerText = screen.getByText(/Draft version v10 is available/)
    const bannerIcon = bannerText.closest('div')?.querySelector('svg')

    expect(bannerText).toBeInTheDocument()
    expect(screen.queryByText('Viewing older version v8')).toBeNull()
    expect(bannerIcon).toBeNull()
  })

  it('transitions a draft requirement to review and deletes the draft version after confirmation', async () => {
    const events: RequirementDetailPrefetchEvent[] = []
    const onChange = vi.fn()
    const initialRequirement = makeRequirement([
      makeVersion(2, {
        description: 'Draft description',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(1, {
        description: 'Review description',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
    ])
    const nextRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Review description',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
    ])

    const fetchMock = setupFetch({
      deleteDraftNextRequirement: nextRequirement,
      initialRequirement,
      transitionNextRequirement: initialRequirement,
    })
    const detailCache = new DetailResourceCache<
      number,
      RequirementDetailResponse
    >({
      fetchDetail: vi.fn(async () => initialRequirement),
      keyOf: String,
      onEvent: event => events.push(event),
    })
    const detailPrefetchContext = {
      resource: 'library-requirement' as const,
      surface: 'requirements-library' as const,
    }
    await detailCache.load(123, 'prefetch', {
      ...detailPrefetchContext,
      trigger: 'pointer',
    })

    renderSubject({
      defaultVersion: 2,
      detailCache,
      detailPrefetchContext,
      onChange,
    })

    expect(await screen.findByText('Draft description')).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Send to review' }),
    )

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-transitions/123',
        expect.objectContaining({
          body: JSON.stringify({ statusId: 2 }),
          method: 'POST',
        }),
      ),
    )
    await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
    events.length = 0

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this draft?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/requirements/123/delete-draft',
      expect.objectContaining({ method: 'POST' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirements/123/delete-draft',
        expect.objectContaining({ method: 'POST' }),
      ),
    )
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2))
    expect(routerRefresh).toHaveBeenCalledOnce()
    expect(events.filter(event => event.type === 'invalidated')).toHaveLength(1)
  })

  it('shows a red cascade warning before deleting the only draft when improvement suggestions exist', async () => {
    const initialRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Only draft with suggestions',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])
    const suggestionsHandler = vi.fn(() =>
      response({
        suggestions: [
          {
            content: 'Improve contrast',
            createdAt: '2026-03-02',
            createdBy: 'Reviewer',
            id: 1,
            isReviewRequested: 0,
            requirementVersionId: 1,
            resolution: null,
            resolutionMotivation: null,
            resolvedAt: null,
            resolvedBy: null,
          },
          {
            content: 'Clarify mobile acceptance criteria',
            createdAt: '2026-03-03',
            createdBy: 'Reviewer',
            id: 2,
            isReviewRequested: 1,
            requirementVersionId: 1,
            resolution: null,
            resolutionMotivation: null,
            resolvedAt: null,
            resolvedBy: null,
          },
        ],
      }),
    )

    setupFetch({
      initialRequirement,
      suggestionsHandler,
    })

    renderSubject({ defaultVersion: 1 })

    expect(
      await screen.findByText('Only draft with suggestions'),
    ).toBeInTheDocument()
    await waitFor(() => expect(suggestionsHandler).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    await screen.findByText('Delete this draft?')
    expect(suggestionsHandler).toHaveBeenCalledTimes(2)
    expect(
      screen.getByText(
        'Deleting this draft will also delete the requirement and 2 linked improvement suggestions.',
      ),
    ).toHaveClass('text-red-700')
  })

  it('treats a missing suggestions collection as empty before deleting a draft', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Only draft without suggestions payload',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      suggestionsHandler: vi
        .fn()
        .mockReturnValueOnce(response({ suggestions: [] }))
        .mockReturnValue(response({})),
    })

    renderSubject({ defaultVersion: 1 })
    await screen.findByText('Only draft without suggestions payload')
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.getByText('Delete this draft?')).toBeInTheDocument()
    expect(
      screen.queryByText(/linked improvement suggestions/),
    ).not.toBeInTheDocument()
  })

  it('leaves the detail view when deleting the only draft also deletes the requirement', async () => {
    const onChange = vi.fn()
    const initialRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Only draft',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])

    setupFetch({
      deleteDraftResponse: {
        deleted: [
          {
            requirementUniqueId: 'REQ-123',
            type: 'draftRequirementVersion',
            versionNumber: 1,
          },
          { requirementUniqueId: 'REQ-123', type: 'requirement' },
        ],
      },
      initialRequirement,
    })

    renderSubject({ defaultVersion: 1, onChange })

    expect(await screen.findByText('Only draft')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this draft?')).toBeInTheDocument()
    expect(
      screen.queryByText(/linked improvement suggestions/),
    ).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(routerPush).toHaveBeenCalledWith('/requirements')
  })

  it('closes inline detail before refreshing parents after deleting the whole requirement', async () => {
    const events: RequirementDetailPrefetchEvent[] = []
    const onChange = vi.fn()
    const onClose = vi.fn()
    const initialRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Only draft',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])

    setupFetch({
      deleteDraftResponse: {
        deleted: [
          {
            requirementUniqueId: 'REQ-123',
            type: 'draftRequirementVersion',
            versionNumber: 1,
          },
          { requirementUniqueId: 'REQ-123', type: 'requirement' },
        ],
      },
      initialRequirement,
    })

    const detailCache = new DetailResourceCache<
      number,
      RequirementDetailResponse
    >({
      fetchDetail: vi.fn(async () => initialRequirement),
      keyOf: String,
      onEvent: event => events.push(event),
    })
    const detailPrefetchContext = {
      resource: 'library-requirement' as const,
      surface: 'requirements-library' as const,
    }
    await detailCache.load(123, 'prefetch', {
      ...detailPrefetchContext,
      trigger: 'pointer',
    })

    renderSubject({
      defaultVersion: 1,
      detailCache,
      detailPrefetchContext,
      onChange,
      onClose,
    })

    expect(await screen.findByText('Only draft')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    events.length = 0
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => expect(onChange).toHaveBeenCalled())
    expect(onClose.mock.invocationCallOrder[0]).toBeLessThan(
      onChange.mock.invocationCallOrder[0],
    )
    expect(events.filter(event => event.type === 'invalidated')).toEqual([
      expect.objectContaining({
        key: '123',
        type: 'invalidated',
      }),
    ])
    expect(routerPush).not.toHaveBeenCalled()
  })

  it('does not run the delete-draft suggestion pre-check when another version remains', async () => {
    const initialRequirement = makeRequirement([
      makeVersion(2, {
        description: 'Draft description',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(1, {
        description: 'Published description',
        publishedAt: '2026-03-03',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const suggestionsHandler = vi.fn(() => response({ suggestions: [] }))

    setupFetch({
      initialRequirement,
      suggestionsHandler,
    })

    renderSubject({ defaultVersion: 2 })

    expect(await screen.findByText('Draft description')).toBeInTheDocument()
    await waitFor(() => expect(suggestionsHandler).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(screen.getByText('Delete this draft?')).toBeInTheDocument()
    expect(suggestionsHandler).toHaveBeenCalledTimes(1)
  })

  it('blocks delete-draft when linked improvement suggestions cannot be checked', async () => {
    const initialRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Only draft',
        editedAt: '2026-03-02',
        verifiable: false,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])
    const suggestionsHandler = vi.fn(() =>
      response({ error: 'suggestion lookup failed' }, false),
    )
    const fetchMock = setupFetch({
      initialRequirement,
      suggestionsHandler,
    })

    renderSubject({ defaultVersion: 1 })

    expect(await screen.findByText('Only draft')).toBeInTheDocument()
    await waitFor(() => expect(suggestionsHandler).toHaveBeenCalledTimes(1))

    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(
      await screen.findByText(
        'Linked improvement suggestions could not be checked. The draft was not deleted.',
      ),
    ).toBeInTheDocument()
    expect(suggestionsHandler).toHaveBeenCalledTimes(2)
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/requirements/123/delete-draft',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it.each(['preflight', 'write'] as const)(
    'shows the SQL failure reference and retains the draft after a failed deletion %s',
    async stage => {
      const initialRequirement = makeRequirement([
        makeVersion(1, {
          description: 'Only draft',
          status: 1,
          statusNameEn: 'Draft',
          statusNameSv: 'Utkast',
        }),
      ])
      const baseFetch = setupFetch({ initialRequirement })
      const fail = () =>
        response(
          {
            code: 'sql_failure',
            correlationId: 'draft-delete-reference',
            timestamp: '2026-12-10T12:00:00.000Z',
            error: 'Private database fixture detail',
          },
          false,
        )
      let writes = 0
      vi.stubGlobal(
        'fetch',
        async (input: RequestInfo | URL, init?: RequestInit) => {
          if (String(input) === '/api/requirements/123/delete-draft') {
            writes++
            return fail()
          }
          if (
            stage === 'preflight' &&
            String(input) === '/api/requirement-suggestions/123'
          )
            return fail()
          return baseFetch(input, init)
        },
      )

      renderSubject({ defaultVersion: 1 })

      expect(await screen.findByText('Only draft')).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
      if (stage === 'write') {
        expect(
          await screen.findByText('Delete this draft?'),
        ).toBeInTheDocument()
        await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
      }

      const dialog = await screen.findByRole('alertdialog')
      expect(dialog).toHaveTextContent('draft-delete-reference')
      expect(dialog).toHaveTextContent('2026-12-10T12:00:00.000Z')
      expect(dialog).not.toHaveTextContent('Private database fixture detail')
      expect(screen.getByText('Only draft')).toBeInTheDocument()
      expect(writes).toBe(stage === 'write' ? 1 : 0)
    },
  )

  it('requires confirmation for review transitions back to draft and forward to published', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Review description',
        verifiable: false,
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
    ])

    const fetchMock = setupFetch({
      initialRequirement: requirement,
      transitionNextRequirement: requirement,
    })

    renderSubject({ defaultVersion: 2, onChange })

    expect(await screen.findByText('Review description')).toBeInTheDocument()

    await userEvent.click(
      await screen.findByRole('button', { name: 'Send back to draft' }),
    )
    expect(screen.getByText('Send back to draft?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/requirement-transitions/123',
      expect.objectContaining({ body: JSON.stringify({ statusId: 1 }) }),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Send back to draft' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-transitions/123',
        expect.objectContaining({
          body: JSON.stringify({ statusId: 1 }),
          method: 'POST',
        }),
      ),
    )

    await userEvent.click(
      await screen.findByRole('button', { name: 'Publish' }),
    )
    expect(screen.getByText('Publish this requirement?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Publish' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/requirement-transitions/123',
        expect.objectContaining({
          body: JSON.stringify({ statusId: 3 }),
          method: 'POST',
        }),
      ),
    )
    expect(onChange).toHaveBeenCalled()
  })

  it('reports a failed lifecycle transition', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Draft transition failure',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])
    setupFetch({
      initialRequirement: requirement,
      transitionHandler: () => response({ error: 'Transition failed' }, false),
    })

    renderSubject({ defaultVersion: 1, onChange })
    await screen.findByText('Draft transition failure')
    await userEvent.click(
      await screen.findByRole('button', { name: 'Send to review' }),
    )

    expect(await screen.findByText('Transition failed')).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps the workflow stepper visible after a status transition refresh', async () => {
    const onChange = vi.fn().mockResolvedValue(undefined)
    const initialRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Draft description',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])
    const nextRequirement = makeRequirement([
      makeVersion(1, {
        description: 'Review description',
        status: 2,
        statusColor: '#eab308',
        statusNameEn: 'Review',
        statusNameSv: 'Granskning',
      }),
    ])

    setupFetch({
      initialRequirement,
      transitionNextRequirement: nextRequirement,
    })

    renderSubject({ inline: true, onChange })

    expect(await screen.findByText('Draft description')).toBeInTheDocument()

    const animationFrameCallbacks: FrameRequestCallback[] = []
    const scrollIntoView = vi.fn()
    const originalScrollIntoView = HTMLElement.prototype.scrollIntoView
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      animationFrameCallbacks.push(cb)
      return animationFrameCallbacks.length
    })

    expect(
      screen
        .getByTestId('status-stepper')
        .closest('[data-requirement-detail-stepper-anchor="true"]'),
    ).toBeTruthy()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      function getBoundingClientRect(this: HTMLElement) {
        if (this.dataset.requirementDetailStepperAnchor === 'true') {
          return {
            bottom: 24,
            height: 40,
            left: 0,
            right: 640,
            top: -16,
            width: 640,
            x: 0,
            y: -16,
            toJSON: () => ({}),
          } as DOMRect
        }

        return new DOMRect()
      },
    )
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    })

    await userEvent.click(
      screen.getByRole('button', { name: 'Send to review' }),
    )

    await waitFor(() =>
      expect(screen.getByTestId('status-stepper')).toHaveTextContent(
        'status:2',
      ),
    )
    await waitFor(() =>
      expect(animationFrameCallbacks.length).toBeGreaterThan(0),
    )

    act(() => {
      while (animationFrameCallbacks.length > 0) {
        const callback = animationFrameCallbacks.shift()
        callback?.(performance.now())
      }
    })

    expect(scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'nearest',
      inline: 'nearest',
    })

    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
        configurable: true,
        value: originalScrollIntoView,
      })
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView')
    }
  })

  it('renders share button and menu', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Shareable requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: true })

    await screen.findByText('Shareable requirement')

    const shareBtn = screen.getByRole('button', { name: /Share/ })
    expect(shareBtn).toBeInTheDocument()

    await userEvent.click(shareBtn)

    expect(screen.getByText('Copy link (list view)')).toBeInTheDocument()
    expect(screen.getByText('Copy link (detail page)')).toBeInTheDocument()
  })

  it('generates standalone report PDFs with the locale prefix', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Reportable requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject()

    await screen.findByText('Reportable requirement')
    await userEvent.click(screen.getByRole('button', { name: 'Reports' }))
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: 'History Report',
      }),
    )

    expect(pdfDownloadState.download).toHaveBeenCalledWith({
      fallbackFilename: 'history-report-123.pdf',
      url: '/sv/requirements/reports/pdf/history/123',
    })
  })

  it('generates specification-context deviation review report PDFs', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published specification requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      deviations: [
        {
          createdAt: '2026-03-01',
          createdBy: 'Deviation Owner',
          decidedAt: null,
          decidedBy: null,
          decision: null,
          decisionMotivation: null,
          id: 41,
          isReviewRequested: 1,
          motivation: 'Deviation under review',
        },
      ],
      initialRequirement: requirement,
    })
    renderSubject({
      inline: true,
      specificationItemId: 31,
      specificationId: 1,
    })

    await screen.findByText('Deviation under review')
    await userEvent.click(screen.getByRole('button', { name: 'Reports' }))
    await userEvent.click(
      screen.getByRole('menuitem', {
        name: 'Deviation Review Report',
      }),
    )

    expect(pdfDownloadState.download).toHaveBeenCalledWith({
      fallbackFilename: 'deviation-review-report-123.pdf',
      url: '/sv/requirements/reports/pdf/deviation-review/123?spec=1&item=31',
    })
  })

  it('shows a neutral empty suggestions message for draft versions reached by unique id', async () => {
    const requirement = makeRequirement(
      [
        makeVersion(1, {
          description: 'Draft description',
          status: 1,
          statusColor: '#3b82f6',
          statusNameEn: 'Draft',
          statusNameSv: 'Utkast',
        }),
      ],
      { uniqueId: 'SPR0003' },
    )

    const fetchMock = setupFetch({
      initialRequirement: requirement,
      suggestions: [],
    })
    renderSubject({
      defaultVersion: 1,
      requirementId: 'SPR0003',
    })

    expect(
      await screen.findByText('Det finns inga förbättringsförslag att visa.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByText('Kunde inte ladda förbättringsförslag.'),
    ).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/api/requirement-suggestions/123')
    expect(fetchMock).not.toHaveBeenCalledWith(
      '/api/requirement-suggestions/SPR0003',
    )
  })

  it('filters improvement suggestions to the selected requirement version', async () => {
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Draft description',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(1, {
        description: 'Published description',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      suggestions: [
        {
          content: 'Published suggestion',
          createdAt: '2026-03-02',
          createdBy: 'Reviewer',
          id: 11,
          isReviewRequested: 0,
          requirementVersionId: 1,
          resolution: null,
          resolutionMotivation: null,
          resolvedAt: null,
          resolvedBy: null,
        },
        {
          content: 'Draft suggestion',
          createdAt: '2026-03-03',
          createdBy: 'Reviewer',
          id: 12,
          isReviewRequested: 0,
          requirementVersionId: 2,
          resolution: null,
          resolutionMotivation: null,
          resolvedAt: null,
          resolvedBy: null,
        },
      ],
    })
    renderSubject()

    expect(await screen.findByText('Published suggestion')).toBeInTheDocument()
    expect(screen.queryByText('Draft suggestion')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'v2' }))

    expect(await screen.findByText('Draft suggestion')).toBeInTheDocument()
    expect(screen.queryByText('Published suggestion')).toBeNull()
  })

  it('shows help affordances in the add-to-specification dialog', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')

    const addToSpecificationButton = screen.getByRole('button', {
      name: 'specification.addToSpecification',
    })

    await userEvent.click(addToSpecificationButton)

    const dialog = await screen.findByRole('dialog', {
      name: 'specification.addToSpecification',
    })
    expect(dialog).toHaveAttribute(
      'aria-labelledby',
      'add-to-specification-dialog-title',
    )
    const heading = screen.getByRole('heading', {
      name: 'specification.addToSpecification',
    })
    expect(heading).toHaveAttribute('id', 'add-to-specification-dialog-title')
    const panel = dialog.querySelector('[role="document"]')
    if (!panel) {
      throw new Error('Expected add-to-specification dialog document panel')
    }
    expect(panel).toHaveClass('max-h-[calc(100vh-2rem)]')
    expect(panel).toHaveClass('overflow-y-auto')

    expect(
      await screen.findByRole('button', {
        name: 'common.help: specification.selectSpecification',
      }),
    ).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', {
        name: 'common.help: specification.selectSpecification',
      }),
    )

    expect(
      screen.getByText('specification.selectSpecificationHelp'),
    ).toBeInTheDocument()
  })

  it('shows an inline error when loading specifications for the add-to-specification dialog fails', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)

    setupFetch({
      initialRequirement: requirement,
      specificationsHandler: () =>
        response({ error: 'Specification lookup failed' }, false),
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'specification.loadSpecificationsFailed: Specification lookup failed',
    )
    expect(
      screen.queryByText('specification.noSpecificationsAvailable'),
    ).toBeNull()
    expect(consoleErrorSpy).toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('shows an inline error when loading specifications for the add-to-specification dialog fails with a plain-text response body', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)

    setupFetch({
      initialRequirement: requirement,
      specificationsHandler: () =>
        new Response('Specification lookup failed', {
          headers: { 'content-type': 'text/plain' },
          status: 503,
          statusText: 'Service Unavailable',
        }),
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'specification.loadSpecificationsFailed: Specification lookup failed',
    )
    expect(
      screen.queryByText('specification.noSpecificationsAvailable'),
    ).toBeNull()
    expect(consoleErrorSpy).toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('renders the add-to-specification close button with touch target and focus styles', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const closeButton = await screen.findByRole('button', { name: 'Close' })
    expect(closeButton.className).toContain('min-h-11')
    expect(closeButton.className).toContain('min-w-11')
    expect(closeButton.className).toContain('focus-visible:outline-none')
    expect(closeButton.className).toContain('focus-visible:ring-2')
    expect(closeButton.className).toContain('focus-visible:ring-primary-500')
  })

  it('keeps the add-to-specification cancel button visible on dark-mode hover', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const cancelButton = await screen.findByRole('button', { name: 'Cancel' })

    expect(cancelButton.className).toContain('dark:hover:bg-secondary-800')
    expect(cancelButton.className).toContain('dark:hover:border-secondary-600')
    expect(cancelButton.className).toContain('dark:hover:text-secondary-100')
  })

  it('adds explicit dark-mode border and text classes to add-to-specification form fields', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const specificationSelect = await screen.findByRole('combobox', {
      name: /specification\.selectSpecification/,
    })
    const needsReferenceSelect = screen.getByRole('combobox', {
      name: /specification\.needsReferenceLabel/,
    })

    await userEvent.selectOptions(needsReferenceSelect, 'new')

    const needsReferenceText = screen.getByRole('textbox', {
      name: /specification\.addNeedsRefTextLabel/,
    })
    const needsReferenceDescription = screen.getByRole('textbox', {
      name: /specification\.needsReferenceDescription/,
    })

    for (const field of [
      specificationSelect,
      needsReferenceSelect,
      needsReferenceText,
      needsReferenceDescription,
    ]) {
      expect(field.className).toContain('border-secondary-200')
      expect(field.className).toContain('text-secondary-900')
      expect(field.className).toContain('dark:border-secondary-700')
      expect(field.className).toContain('dark:text-secondary-100')
    }
    expect(specificationSelect.className).toContain('min-h-11')
    expect(needsReferenceSelect.className).toContain('min-h-11')
  })

  it('submits a new needs reference description when adding to a specification', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const submittedBodies: unknown[] = []

    setupFetch({
      addToSpecificationHandler: (_specificationId, init) => {
        submittedBodies.push(JSON.parse(String(init?.body)))
        return response({})
      },
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const dialog = await screen.findByRole('dialog')
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', {
        name: /specification\.selectSpecification/,
      }),
      '7',
    )
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', {
        name: /specification\.needsReferenceLabel/,
      }),
      'new',
    )
    await userEvent.type(
      within(dialog).getByRole('textbox', {
        name: /specification\.addNeedsRefTextLabel/,
      }),
      'IAM-42',
    )
    await userEvent.type(
      within(dialog).getByRole('textbox', {
        name: /specification\.needsReferenceDescription/,
      }),
      'Access management work',
    )
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    expect(submittedBodies).toEqual([
      {
        needsReferenceDescription: 'Access management work',
        needsReferenceText: 'IAM-42',
        requirementIds: [requirement.id],
      },
    ])
  })

  it('ignores stale needs-reference responses when switching specifications quickly', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const firstNeedsReferences = createDeferred<Response>()
    const secondNeedsReferences = createDeferred<Response>()
    const signals: AbortSignal[] = []

    setupFetch({
      initialRequirement: requirement,
      needsReferencesHandler: (specificationId, signal) => {
        if (signal) {
          signals.push(signal)
        }
        return specificationId === '7'
          ? firstNeedsReferences.promise
          : secondNeedsReferences.promise
      },
      specifications: [
        { id: 7, name: 'IAM Specification' },
        { id: 8, name: 'Security Specification' },
      ],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const specificationSelect = screen.getByRole('combobox', {
      name: /specification\.selectSpecification/,
    })

    await userEvent.selectOptions(specificationSelect, '7')
    await userEvent.selectOptions(specificationSelect, '8')

    await waitFor(() => {
      expect(signals).toHaveLength(2)
    })
    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)

    secondNeedsReferences.resolve(
      response({ needsReferences: [{ id: 81, text: 'Current ref' }] }),
    )
    expect(
      await screen.findByRole('option', { name: 'Current ref' }),
    ).toBeInTheDocument()

    firstNeedsReferences.resolve(
      response({ needsReferences: [{ id: 71, text: 'Stale ref' }] }),
    )

    await waitFor(() => {
      expect(
        screen.getByRole('option', { name: 'Current ref' }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('option', { name: 'Stale ref' }),
      ).not.toBeInTheDocument()
    })
  })

  it('shows an inline error when loading needs references fails', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const consoleErrorSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined)

    setupFetch({
      initialRequirement: requirement,
      needsReferencesHandler: () => response({ error: 'Lookup failed' }, false),
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    await userEvent.selectOptions(
      screen.getByRole('combobox', {
        name: /specification\.selectSpecification/,
      }),
      '7',
    )

    expect(await screen.findByRole('alert')).toHaveTextContent('Lookup failed')
    expect(consoleErrorSpy).toHaveBeenCalled()

    consoleErrorSpy.mockRestore()
  })

  it('aborts pending needs-reference requests when cancelling the add-to-specification dialog', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])
    const pendingNeedsReferences = createDeferred<Response>()
    const signals: AbortSignal[] = []

    setupFetch({
      initialRequirement: requirement,
      needsReferencesHandler: (_specificationId, signal) => {
        if (signal) {
          signals.push(signal)
        }
        return pendingNeedsReferences.promise
      },
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    await userEvent.selectOptions(
      screen.getByRole('combobox', {
        name: /specification\.selectSpecification/,
      }),
      '7',
    )

    await waitFor(() => {
      expect(signals).toHaveLength(1)
    })
    expect(signals[0]?.aborted).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(signals[0]?.aborted).toBe(true)

    pendingNeedsReferences.resolve(response({ needsReferences: [] }))
  })

  it('ignores stale add-to-specification submit responses after the dialog is reopened', async () => {
    try {
      const requirement = makeRequirement([
        makeVersion(1, {
          description: 'Published requirement',
          publishedAt: '2026-03-01',
          status: 3,
          statusColor: '#22c55e',
          statusNameEn: 'Published',
          statusNameSv: 'Publicerad',
        }),
      ])
      const pendingAddToSpecification = createDeferred<Response>()
      const submitSignals: AbortSignal[] = []

      setupFetch({
        addToSpecificationHandler: (_specificationId, init) => {
          if (init?.signal) {
            submitSignals.push(init.signal)
          }
          return pendingAddToSpecification.promise
        },
        initialRequirement: requirement,
        specifications: [{ id: 7, name: 'IAM Specification' }],
      })
      renderSubject({ inline: true })

      await screen.findByText('Published requirement')
      await userEvent.click(
        screen.getByRole('button', {
          name: 'specification.addToSpecification',
        }),
      )

      let dialog = await screen.findByRole('dialog')
      await userEvent.selectOptions(
        within(dialog).getByRole('combobox', {
          name: /specification\.selectSpecification/,
        }),
        '7',
      )
      await userEvent.click(
        within(dialog).getByRole('button', {
          name: 'specification.addToSpecification',
        }),
      )

      await waitFor(() => {
        expect(submitSignals).toHaveLength(1)
      })
      expect(submitSignals[0]?.aborted).toBe(false)

      await userEvent.click(
        within(dialog).getByRole('button', { name: 'Cancel' }),
      )

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      })
      expect(submitSignals[0]?.aborted).toBe(true)

      await userEvent.click(
        screen.getByRole('button', {
          name: 'specification.addToSpecification',
        }),
      )
      dialog = await screen.findByRole('dialog')

      vi.useFakeTimers()
      await act(async () => {
        pendingAddToSpecification.resolve(response({}))
        await Promise.resolve()
      })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200)
      })

      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(
        within(dialog).getByRole('combobox', {
          name: /specification\.selectSpecification/,
        }),
      ).toHaveValue('')
      expect(
        screen.queryByText('specification.addToSpecificationSuccess'),
      ).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('announces add-to-specification submit failures as alerts', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      addToSpecificationHandler: () =>
        response({ error: 'Already linked' }, false),
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const dialog = await screen.findByRole('dialog')
    await userEvent.selectOptions(
      within(dialog).getByRole('combobox', {
        name: /specification\.selectSpecification/,
      }),
      '7',
    )
    await userEvent.click(
      within(dialog).getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Already linked',
    )
  })

  it('closes the add-to-specification dialog when Escape is pressed inside it', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      specifications: [{ id: 7, name: 'IAM Specification' }],
    })
    renderSubject({ inline: true })

    await screen.findByText('Published requirement')
    await userEvent.click(
      screen.getByRole('button', {
        name: 'specification.addToSpecification',
      }),
    )

    const specificationSelect = screen.getByRole('combobox', {
      name: /specification\.selectSpecification/,
    })
    fireEvent.keyDown(specificationSelect, { key: 'Escape' })

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('hides add-to-specification for historical published versions that cannot be persisted exactly', async () => {
    const requirement = makeRequirement([
      makeVersion(4, {
        description: 'Draft replacement',
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
      makeVersion(3, {
        description: 'Current published requirement',
        publishedAt: '2026-03-03',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
      makeVersion(2, {
        description: 'Historical published requirement',
        publishedAt: '2026-03-01',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject()

    expect(
      await screen.findByText('Current published requirement'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'specification.addToSpecification' }),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'v2' }))

    expect(
      await screen.findByText('Historical published requirement'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', {
        name: 'specification.addToSpecification',
      }),
    ).not.toBeInTheDocument()
  })

  it('renders noPublishedVersion fallback for full-page view without published version', async () => {
    const requirement = makeRequirement([
      makeVersion(1, {
        description: 'Only a draft',
        publishedAt: null,
        status: 1,
        statusColor: '#3b82f6',
        statusNameEn: 'Draft',
        statusNameSv: 'Utkast',
      }),
    ])

    setupFetch({ initialRequirement: requirement })
    renderSubject({ inline: false })

    expect(
      await screen.findByText(
        'There is no published version of this requirement.',
      ),
    ).toBeInTheDocument()
  })

  it('keeps the requirement open when restore fails', async () => {
    const onChange = vi.fn()
    const requirement = makeRequirement([
      makeVersion(2, {
        description: 'Published description',
        publishedAt: '2026-03-02',
        status: 3,
        statusColor: '#22c55e',
        statusNameEn: 'Published',
        statusNameSv: 'Publicerad',
      }),
      makeVersion(1, {
        archivedAt: '2026-03-01',
        description: 'Archived description',
        status: 4,
        statusColor: '#6b7280',
        statusNameEn: 'Archived',
        statusNameSv: 'Arkiverad',
      }),
    ])

    setupFetch({
      initialRequirement: requirement,
      restoreHandler: () => response({ error: 'Restore failed' }, false),
    })

    renderSubject({ defaultVersion: 1, onChange })

    expect(await screen.findByText('Archived description')).toBeInTheDocument()

    await userEvent.click(
      screen.getByRole('button', { name: 'Restore version' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onChange).not.toHaveBeenCalled()
    await userEvent.click(
      screen.getByRole('button', { name: 'Restore version' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))

    await waitFor(() => {
      expect(screen.getByText('Restore failed')).toBeInTheDocument()
    })
    expect(onChange).not.toHaveBeenCalled()
  })
})
