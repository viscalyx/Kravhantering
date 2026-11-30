'use client'

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Download,
  Ellipsis,
  Info,
  Link2,
  Link2Off,
  Pencil,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'
import RequirementDetailClient from '@/app/[locale]/requirements/[id]/requirement-detail-client'
import { createHttpSpecificationEditorAdapter } from '@/app/[locale]/specifications/[specificationId]/specification-editor-http-adapter'
import {
  createSpecificationEditorWorkflow,
  type SpecificationEditorWorkflowQuery,
} from '@/app/[locale]/specifications/[specificationId]/specification-editor-workflow'
import SpecificationRequirementSelectionPanel from '@/app/[locale]/specifications/[specificationId]/specification-requirement-selection-panel'
import SpecificationRfiListPanel from '@/app/[locale]/specifications/[specificationId]/specification-rfi-list-panel'
import SpecificationFormModal from '@/app/[locale]/specifications/specification-form-modal'
import AnimatedHelpPanel from '@/components/AnimatedHelpPanel'
import { useConfirmModal } from '@/components/ConfirmModal'
import DeviationFormModal, {
  type DeviationPriorityLevel,
} from '@/components/DeviationFormModal'
import DirtyStateButton from '@/components/DirtyStateButton'
import FieldHelpButton from '@/components/FieldHelpButton'
import { useGeneratedOutputDownload } from '@/components/generated-output/useGeneratedOutputDownload'
import { type HelpContent, useHelpContent } from '@/components/HelpPanel'
import LazyAiRequirementGenerator from '@/components/LazyAiRequirementGenerator'
import LazyRequirementsImportDialog, {
  type InitialRequirementsImport,
} from '@/components/LazyRequirementsImportDialog'
import RequirementRemovalButton from '@/components/RequirementRemovalButton'
import RequirementsPanelHeader from '@/components/RequirementsPanelHeader'
import dynamic from 'next/dynamic'
import RequirementsTable, {
  type FloatingActionItem,
  type FloatingActionMenuItem,
  FloatingActionPill,
} from '@/components/RequirementsTable'
import SpecificationAgreementBox, {
  type SpecificationAgreementHandle,
  type SpecificationAgreementView,
} from '@/components/SpecificationAgreementBox'
import SpecificationAgreementRequirement from '@/components/SpecificationAgreementRequirement'
import SpecificationLibraryVersionUpdate from '@/components/SpecificationLibraryVersionUpdate'
import SpecificationLocalRequirementDetailClient from '@/components/SpecificationLocalRequirementDetailClient'
import SpecificationLocalRequirementForm, {
  type SpecificationLocalRequirementSubmitPayload,
} from '@/components/SpecificationLocalRequirementForm'
import SpecificationPanels, {
  SpecificationPanelToggle,
} from '@/components/SpecificationPanels'
import { useAsyncResource } from '@/hooks/useAsyncResource'
import { useDiscardChangesConfirmation } from '@/hooks/useDiscardChangesConfirmation'
import { useModalFocus } from '@/hooks/useModalFocus'
import { useRequirementDetailPrefetchIntent } from '@/hooks/useRequirementDetailPrefetchIntent'
import { Link, useRouter } from '@/i18n/routing'
import { devMarker } from '@/lib/developer-mode-markers'
import { createDirtySnapshot } from '@/lib/forms/dirty-state'
import { apiFetch } from '@/lib/http/api-fetch'
import { readResponseMessage } from '@/lib/http/response-message'
import { formatActorDisplayNameForLocale } from '@/lib/privacy/display-name'
import {
  collapsiblePanelMotion,
  dialogPanelMotion,
  fadeMotion,
} from '@/lib/reduced-motion'
import {
  canExportProcurementCsvForLifecycleStatus,
  getSpecificationReportProfileForLifecycleStatus,
  type SpecificationCsvProfile,
  type SpecificationReportProfile,
} from '@/lib/reports/specification-profiles'
import {
  createLibraryRequirementDetailCache,
  createSpecificationLocalRequirementDetailCache,
  type DetailPrefetchIntentTarget,
  type DetailPrefetchTarget,
  type RequirementDetailPrefetchContext,
} from '@/lib/requirements/detail-prefetch'
import {
  type AreaOption,
  buildRequirementListParams,
  DEFAULT_REQUIREMENT_SORT,
  type FilterValues,
  isRequirementColumnId,
  type RequirementColumnId,
  type RequirementPackageOption,
  type RequirementRow,
  type RequirementSortState,
} from '@/lib/requirements/list-view'
import { DEFAULT_SPECIFICATION_ITEM_STATUS_ID } from '@/lib/specification-item-status-constants'
import { deviationApplicability } from '@/lib/specifications/deviation-applicability'
import {
  type AvailableRequirementsData,
  type NormReferenceOption,
  type RequirementsSpecificationDetailInitialData,
  SPECIFICATION_PRELOAD_ERROR_KEYS,
  type SpecificationItemsPageData,
  type SpecificationListItem,
  type SpecificationMeta,
  type SpecificationNeedsReference,
  type SpecificationTaxonomyItem,
} from '@/lib/specifications/preload-types'
import { SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT } from '@/lib/specifications/selection-action-limit'

const REQUIREMENT_SPECIFICATION_DETAIL_HELP: HelpContent = {
  sections: [
    {
      kind: 'text',
      headingKey: 'requirementsSpecificationDetail.deviations.heading',
      bodyKey: 'requirementsSpecificationDetail.deviations.body',
    },
    {
      kind: 'text',
      headingKey: 'requirementsSpecificationDetail.bulkResults.heading',
      bodyKey: 'requirementsSpecificationDetail.bulkResults.body',
    },
    {
      kind: 'text',
      headingKey: 'requirementsSpecificationDetail.agreements.heading',
      bodyKey: 'requirementsSpecificationDetail.agreements.body',
    },
    {
      kind: 'text',
      headingKey: 'requirementsSpecificationDetail.rfiAssessment.heading',
      bodyKey: 'requirementsSpecificationDetail.rfiAssessment.body',
    },
    {
      kind: 'text',
      bodyKey: 'requirementsSpecificationDetail.requirements.body',
      headingKey: 'requirementsSpecificationDetail.requirements.heading',
    },
    {
      kind: 'text',
      headingKey: 'requirementsSpecificationDetail.removal.heading',
      bodyKey: 'requirementsSpecificationDetail.removal.body',
    },
    {
      kind: 'text',
      bodyKey: 'requirementsSpecificationDetail.needsReference.body',
      headingKey: 'requirementsSpecificationDetail.needsReference.heading',
    },
    {
      kind: 'text',
      bodyKey: 'requirementsSpecificationDetail.referenceData.body',
      headingKey: 'requirementsSpecificationDetail.referenceData.heading',
    },
    {
      kind: 'text',
      bodyKey: 'requirementsSpecificationDetail.specificationItemStatus.body',
      headingKey:
        'requirementsSpecificationDetail.specificationItemStatus.heading',
    },
    {
      kind: 'text',
      bodyKey: 'requirementsSpecificationDetail.export.body',
      headingKey: 'requirementsSpecificationDetail.export.heading',
    },
  ],
  titleKey: 'requirementsSpecificationDetail.title',
}

const AVAILABLE_REQUIREMENTS_PAGE_SIZE = 200
const SPECIFICATION_ITEM_MATCH_PROBE_CHUNK_SIZE = 100
const SPECIFICATION_LEFT_LIBRARY_DETAIL_CONTEXT: RequirementDetailPrefetchContext =
  {
    resource: 'library-requirement',
    surface: 'specification-left',
  }
const SPECIFICATION_LEFT_LOCAL_DETAIL_CONTEXT: RequirementDetailPrefetchContext =
  {
    resource: 'specification-local-requirement',
    surface: 'specification-left',
  }
const SPECIFICATION_RIGHT_LIBRARY_DETAIL_CONTEXT: RequirementDetailPrefetchContext =
  {
    resource: 'library-requirement',
    surface: 'specification-right',
  }

const useClientLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect

const LEFT_VISIBLE_COLS_KEY =
  'requirement-specifications.visibleColumns.left.v1'
const RIGHT_VISIBLE_COLS_KEY =
  'requirement-specifications.visibleColumns.right.v1'
const DEFAULT_LEFT_COLS: RequirementColumnId[] = [
  'uniqueId',
  'description',
  'area',
  'needsReference',
  'specificationItemStatus',
]
const DEFAULT_RIGHT_COLS: RequirementColumnId[] = [
  'uniqueId',
  'description',
  'area',
]
type SpecificationDetailLeftTab = 'items' | 'needs-references' | 'rfi'

type SpecificationSelectionNotice =
  | {
      evaluatedQueryKey: string
      hiddenByFilters: boolean
      kind: 'requirementsAdded'
      requirementIds: number[]
      requirementUniqueIds: string[]
    }
  | {
      kind: 'message'
      text: string
    }

function groupedFloatingActionMenuItems(
  groups: Array<{ id: string; items: FloatingActionMenuItem[] }>,
): FloatingActionMenuItem[] {
  const menuItems: FloatingActionMenuItem[] = []

  for (const group of groups) {
    if (group.items.length === 0) continue
    if (menuItems.length > 0) {
      menuItems.push({ id: `separator-${group.id}`, kind: 'separator' })
    }
    menuItems.push(...group.items)
  }

  return menuItems
}

interface NeedsReferenceFormState {
  description: string
  id: number | null
  text: string
}

interface BulkNeedsReferenceModalProps {
  affectedRequirementIds: string[]
  error: string | null
  loading: boolean
  needsReferences: SpecificationNeedsReference[]
  onClose: () => void
  onSubmit: (needsReferenceId: number) => void
  open: boolean
}

function BulkNeedsReferenceModal({
  affectedRequirementIds,
  error,
  loading,
  needsReferences,
  onClose,
  onSubmit,
  open,
}: BulkNeedsReferenceModalProps) {
  const t = useTranslations('specification')
  const tc = useTranslations('common')
  const shouldReduceMotion = useReducedMotion()
  const modalRef = useRef<HTMLDivElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const [needsReferenceId, setNeedsReferenceId] = useState('')
  const [showHelp, setShowHelp] = useState(false)

  useClientLayoutEffect(() => {
    if (!open) return
    setNeedsReferenceId('')
    setShowHelp(false)
  }, [open])

  const { handleKeyDown } = useModalFocus({
    closeDisabled: loading,
    initialFocusRef: selectRef,
    modalRef,
    onClose,
    open,
  })

  if (typeof window === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          key="bulk-needs-reference-backdrop"
          {...fadeMotion(shouldReduceMotion)}
        >
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
          <motion.div
            aria-labelledby="bulk-needs-reference-title"
            aria-modal="true"
            className="relative z-50 max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-xl bg-white shadow-2xl dark:bg-secondary-900"
            {...devMarker({
              context: 'requirements specification detail',
              name: 'dialog',
              priority: 420,
              value: 'assign needs reference to selected items',
            })}
            onKeyDown={handleKeyDown}
            ref={modalRef}
            role="dialog"
            {...dialogPanelMotion(shouldReduceMotion)}
          >
            <div className="space-y-4 p-5">
              <h2
                className="text-base font-semibold text-secondary-900 dark:text-secondary-100"
                id="bulk-needs-reference-title"
              >
                {t('assignNeedsReferenceTitle')}
              </h2>
              <div>
                <p className="text-sm font-medium text-secondary-900 dark:text-secondary-100">
                  {t('affectedRequirementIds')}
                </p>
                <ul className="mt-1 max-h-36 overflow-y-auto rounded-lg border border-secondary-200 bg-secondary-50 px-3 py-2 font-mono text-xs text-secondary-700 dark:border-secondary-700 dark:bg-secondary-800 dark:text-secondary-200">
                  {affectedRequirementIds.map(requirementId => (
                    <li key={requirementId}>{requirementId}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1.5">
                  <label
                    className="text-sm font-medium text-secondary-900 dark:text-secondary-100"
                    htmlFor="bulk-needs-reference"
                  >
                    {t('needsReference')}
                  </label>
                  <FieldHelpButton
                    controls="bulk-needs-reference-help"
                    expanded={showHelp}
                    label={`${tc('help')}: ${t('needsReference')}`}
                    onClick={() => setShowHelp(value => !value)}
                  />
                </div>
                <AnimatedHelpPanel
                  id="bulk-needs-reference-help"
                  isOpen={showHelp}
                >
                  {t('assignNeedsReferenceHelp')}
                </AnimatedHelpPanel>
                <select
                  className="min-h-11 w-full rounded-lg border border-secondary-300 bg-white px-3 py-2 text-sm text-secondary-800 focus:outline-none focus:ring-2 focus:ring-primary-400/50 dark:border-secondary-600 dark:bg-secondary-900 dark:text-secondary-100"
                  disabled={loading}
                  id="bulk-needs-reference"
                  onChange={event => setNeedsReferenceId(event.target.value)}
                  ref={selectRef}
                  value={needsReferenceId}
                >
                  <option value="">{t('selectNeedsReference')}</option>
                  {needsReferences.map(reference => (
                    <option key={reference.id} value={reference.id}>
                      {reference.text}
                    </option>
                  ))}
                </select>
              </div>
              {error ? (
                <p
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}
              <div className="flex justify-end gap-2">
                <button
                  className="btn-secondary px-4 py-2 text-sm"
                  disabled={loading}
                  onClick={onClose}
                  type="button"
                >
                  {tc('cancel')}
                </button>
                <button
                  className="btn-primary px-4 py-2 text-sm"
                  disabled={needsReferenceId === '' || loading}
                  onClick={() => onSubmit(Number(needsReferenceId))}
                  type="button"
                >
                  {loading ? tc('saving') : tc('confirm')}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

const needsReferenceFormSignature = (form: NeedsReferenceFormState) =>
  createDirtySnapshot({
    description: form.description.trim() || null,
    text: form.text.trim(),
  })

interface RequirementSelectionFilterToggleProps {
  checked: boolean
  disabled: boolean
  label: string
  onToggle: (checked: boolean) => void
  title?: string
}

const RequirementSelectionFilterToggle = memo(
  function RequirementSelectionFilterToggle({
    checked,
    disabled,
    label,
    onToggle,
    title,
  }: RequirementSelectionFilterToggleProps) {
    return (
      <button
        aria-checked={checked}
        aria-label={label}
        className={`relative inline-flex min-h-11 min-w-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus:outline-none focus-visible:outline-none ${
          disabled
            ? 'cursor-not-allowed border-secondary-200 text-secondary-400 opacity-70 dark:border-secondary-800 dark:text-secondary-500'
            : 'cursor-pointer border-secondary-300 text-secondary-700 hover:bg-secondary-50 dark:border-secondary-700 dark:text-secondary-200 dark:hover:bg-secondary-800'
        }`}
        disabled={disabled}
        onClick={() => onToggle(!checked)}
        role="switch"
        title={title}
        type="button"
      >
        <span>{label}</span>
        <span
          aria-hidden="true"
          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full ${
            checked
              ? 'bg-primary-700 dark:bg-primary-500'
              : 'bg-secondary-300 dark:bg-secondary-700'
          } ${disabled ? 'opacity-60' : ''}`}
        >
          <span
            className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow ${
              checked ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </span>
      </button>
    )
  },
)

const ReplacementPrototype = dynamic(() => import('./replacement-prototype'), {
  ssr: false,
})

function readStoredCols(
  key: string,
  fallback: RequirementColumnId[],
): RequirementColumnId[] {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as unknown
    if (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      parsed.every(
        (column): column is RequirementColumnId =>
          typeof column === 'string' && isRequirementColumnId(column),
      )
    ) {
      return parsed
    }
  } catch {
    // ignore
  }
  return fallback
}

async function readJsonOrThrow<T>(response: Response, fallbackMessage: string) {
  if (!response.ok) {
    const details = await readResponseMessage(response)
    throw new Error(
      details ? `${fallbackMessage}: ${details}` : fallbackMessage,
    )
  }

  return (await response.json()) as T
}

function buildNormReferenceOptionsPath(statuses: number[] | undefined) {
  const params = new URLSearchParams()
  params.set('linked', 'true')
  for (const status of statuses ?? []) {
    params.append('statuses', String(status))
  }
  return `/api/norm-references?${params}`
}

function hasSpecificationListFilters(filters: FilterValues): boolean {
  return Object.values(filters).some(value =>
    Array.isArray(value)
      ? value.length > 0
      : typeof value === 'string' && value.trim().length > 0,
  )
}

export default function KravunderlagDetailClient({
  currentActorName,
  initialData,
  specificationId,
}: {
  currentActorName?: string | null
  initialData: RequirementsSpecificationDetailInitialData
  specificationId: number
}) {
  useHelpContent(REQUIREMENT_SPECIFICATION_DETAIL_HELP)
  const ta = useTranslations('agreement')
  const t = useTranslations('specification')
  const tc = useTranslations('common')
  const td = useTranslations('deviation')
  const router = useRouter()
  const locale = useLocale()
  const { confirm } = useConfirmModal()
  const confirmDiscardChanges = useDiscardChangesConfirmation()
  const searchParams = useSearchParams()
  const shouldReduceMotion = useReducedMotion()
  const libraryDetailCache = useMemo(createLibraryRequirementDetailCache, [])
  const localDetailCache = useMemo(
    createSpecificationLocalRequirementDetailCache,
    [],
  )
  const {
    activate: activateDetailIntent,
    cancel: cancelDetailIntent,
    schedule: scheduleDetailIntent,
  } = useRequirementDetailPrefetchIntent()
  useEffect(
    () => () => {
      libraryDetailCache.dispose()
      localDetailCache.dispose()
    },
    [libraryDetailCache, localDetailCache],
  )
  const preFilterAreaId = searchParams.get('areaId')
    ? Number(searchParams.get('areaId'))
    : null
  const initialLeftTab: SpecificationDetailLeftTab =
    searchParams.get('leftTab') === 'needs-references'
      ? 'needs-references'
      : searchParams.get('leftTab') === 'rfi'
        ? 'rfi'
        : 'items'

  const [spec, setSpec] = useState<SpecificationMeta | null>(initialData.spec)
  const permissions = spec?.permissions ?? {
    canEditContent: false,
    canManageAssignments: false,
    canReviewDecisions: false,
    canUseAi: false,
  }
  const canEditContent = permissions.canEditContent === true
  const [agreementContext, setAgreementContext] =
    useState<SpecificationAgreementView | null>(null)
  const agreementRef = useRef<SpecificationAgreementHandle>(null)
  const [agreementRefreshKey, setAgreementRefreshKey] = useState(0)
  const canChangeContent =
    canEditContent && agreementContext?.canEditContent === true
  const canFollowUp = canEditContent && agreementContext?.canFollowUp === true
  const canManageNeedsReferences = canChangeContent || canFollowUp
  const canManageDeviations =
    canEditContent &&
    !!agreementContext &&
    (!agreementContext.selectedAgreement ||
      ['draft', 'upcoming', 'current'].includes(
        agreementContext.selectedAgreement.state,
      ))
  const [
    restoreSpecificationItemsRetryFocus,
    setRestoreSpecificationItemsRetryFocus,
  ] = useState(false)
  const [availableRows, setAvailableRows] = useState<RequirementRow[]>(
    initialData.availableRequirements.rows,
  )
  const detailContext = useCallback(
    (
      row: RequirementRow,
      surface: 'specification-left' | 'specification-right',
    ): RequirementDetailPrefetchContext => ({
      resource:
        row.isSpecificationLocal && row.specificationLocalRequirementId != null
          ? 'specification-local-requirement'
          : 'library-requirement',
      surface,
    }),
    [],
  )
  const detailTarget = useCallback(
    (
      row: RequirementRow,
      surface: 'specification-left' | 'specification-right',
    ): DetailPrefetchTarget => ({
      ...detailContext(row, surface),
      key:
        row.isSpecificationLocal && row.specificationLocalRequirementId != null
          ? `${specificationId}:${row.specificationLocalRequirementId}`
          : String(row.id),
    }),
    [detailContext, specificationId],
  )
  const detailIntentTarget = useCallback(
    (
      row: RequirementRow,
      surface: 'specification-left' | 'specification-right',
      trigger: DetailPrefetchIntentTarget['trigger'],
    ): DetailPrefetchIntentTarget => ({
      ...detailTarget(row, surface),
      trigger,
    }),
    [detailTarget],
  )
  const prefetchRowDetail = useCallback(
    (
      row: RequirementRow,
      surface: 'specification-left' | 'specification-right',
      trigger: DetailPrefetchIntentTarget['trigger'],
    ) => {
      const context = { ...detailContext(row, surface), trigger }
      if (
        row.isSpecificationLocal &&
        row.specificationLocalRequirementId != null
      ) {
        void localDetailCache
          .load(
            {
              localRequirementId: row.specificationLocalRequirementId,
              specificationId,
            },
            'prefetch',
            context,
          )
          .catch(() => undefined)
        return
      }
      void libraryDetailCache
        .load(row.id, 'prefetch', context)
        .catch(() => undefined)
    },
    [detailContext, libraryDetailCache, localDetailCache, specificationId],
  )
  const invalidateItemDetail = useCallback(
    (item: RequirementRow) => {
      const context = detailContext(item, 'specification-left')
      if (
        item.isSpecificationLocal &&
        item.specificationLocalRequirementId != null
      ) {
        localDetailCache.invalidate(
          {
            localRequirementId: item.specificationLocalRequirementId,
            specificationId,
          },
          context,
        )
        return
      }
      libraryDetailCache.invalidate(item.id, context)
    },
    [detailContext, libraryDetailCache, localDetailCache, specificationId],
  )
  const [areas] = useState<AreaOption[]>(initialData.areas)
  const [requirementPackages] = useState<RequirementPackageOption[]>(
    initialData.requirementPackages,
  )
  const rightRequirementPackageCatalogStatus: 'failed' | 'loaded' | 'loading' =
    initialData.errors.some(
      error =>
        error.key === SPECIFICATION_PRELOAD_ERROR_KEYS.requirementPackages,
    )
      ? 'failed'
      : 'loaded'
  const [specificationGovernanceObjectTypes] = useState<
    SpecificationTaxonomyItem[]
  >(initialData.specificationGovernanceObjectTypes)
  const [specificationImplementationTypes] = useState<
    SpecificationTaxonomyItem[]
  >(initialData.specificationImplementationTypes)
  const [specificationLifecycleStatuses] = useState<
    SpecificationTaxonomyItem[]
  >(initialData.specificationLifecycleStatuses)
  const [specificationItemStatuses] = useState(
    initialData.specificationItemStatuses,
  )
  const [headerExpanded, setHeaderExpanded] = useState(false)
  const [showEditSpecificationForm, setShowEditSpecificationForm] =
    useState(false)
  const [showBulkDeviationModal, setShowBulkDeviationModal] = useState(false)
  const [rightPanelTab, setRightPanelTab] = useState<'available' | 'questions'>(
    'available',
  )
  const [bulkDeviationItems, setBulkDeviationItems] = useState<
    SpecificationListItem[]
  >([])
  const bulkDeviationPriorityLevels = useMemo(() => {
    const priorityLevelsById = new Map<number, DeviationPriorityLevel>()
    for (const item of bulkDeviationItems) {
      const version = item.version
      const name =
        locale === 'sv'
          ? (version?.priorityLevelNameSv ?? version?.priorityLevelNameEn ?? '')
          : (version?.priorityLevelNameEn ?? version?.priorityLevelNameSv ?? '')
      if (version?.priorityLevelId == null || !version.priorityLevelCode) {
        continue
      }
      priorityLevelsById.set(version.priorityLevelId, {
        code: version.priorityLevelCode,
        color: version.priorityLevelColor,
        iconName: version.priorityLevelIconName ?? null,
        id: version.priorityLevelId,
        name,
        sortOrder: version.priorityLevelSortOrder ?? Number.MAX_SAFE_INTEGER,
      })
    }
    return [...priorityLevelsById.values()].sort(
      (left, right) =>
        left.sortOrder - right.sortOrder || left.code.localeCompare(right.code),
    )
  }, [bulkDeviationItems, locale])

  // Left panel state
  const [leftExpandedItemRef, setLeftExpandedItemRef] = useState<string | null>(
    null,
  )
  const [leftFilters, setLeftFilters] = useState<FilterValues>(
    preFilterAreaId ? { areaIds: [preFilterAreaId] } : {},
  )
  const [leftSort, setLeftSort] = useState<RequirementSortState>(
    DEFAULT_REQUIREMENT_SORT,
  )
  const [leftTab, setLeftTab] =
    useState<SpecificationDetailLeftTab>(initialLeftTab)
  const [leftVisibleCols, setLeftVisibleCols] =
    useState<RequirementColumnId[]>(DEFAULT_LEFT_COLS)

  // Right panel state
  const [rightSelectedIds, setRightSelectedIds] = useState<Set<number>>(
    new Set(),
  )
  const [rightExpandedId, setRightExpandedId] = useState<number | null>(null)
  const [rightFilters, setRightFilters] = useState<FilterValues>({})
  const [applyRequirementSelectionFilter, setApplyRequirementSelectionFilter] =
    useState(false)
  const [
    availableRequirementsSelectionFilter,
    setAvailableRequirementsSelectionFilter,
  ] = useState(initialData.availableRequirements.selectionFilter)
  const [rightSort, setRightSort] = useState<RequirementSortState>(
    DEFAULT_REQUIREMENT_SORT,
  )
  const [rightHasMore, setRightHasMore] = useState(
    initialData.availableRequirements.hasMore,
  )
  const [rightNextCursor, setRightNextCursor] = useState<string | null>(
    initialData.availableRequirements.nextCursor,
  )
  const [rightLoadingMore, setRightLoadingMore] = useState(false)
  const [loadMoreWarning, setLoadMoreWarning] = useState<string | null>(null)
  const [rightVisibleCols, setRightVisibleCols] =
    useState<RequirementColumnId[]>(DEFAULT_RIGHT_COLS)
  const [columnPreferencesLoaded, setColumnPreferencesLoaded] = useState(false)

  // Add modal state
  const [showAddModal, setShowAddModal] = useState(false)
  const [showCreateLocalRequirementModal, setShowCreateLocalRequirementModal] =
    useState(false)
  const [
    showImportLocalRequirementsModal,
    setShowImportLocalRequirementsModal,
  ] = useState(false)
  const [showAiLocalRequirementsModal, setShowAiLocalRequirementsModal] =
    useState(false)
  const aiReturnFocusTargetRef = useRef<HTMLElement | null>(null)
  const importReturnFocusTargetRef = useRef<HTMLElement | null>(null)
  const [
    aiLocalRequirementsInitialImport,
    setAiLocalRequirementsInitialImport,
  ] = useState<InitialRequirementsImport | null>(null)
  const [createLocalRequirementFormDirty, setCreateLocalRequirementFormDirty] =
    useState(false)
  const [pendingAddIds, setPendingAddIds] = useState<number[]>([])
  const [pendingAddRequirementUniqueIds, setPendingAddRequirementUniqueIds] =
    useState<string[]>([])
  const [addNeedsRefMode, setAddNeedsRefMode] = useState<
    'none' | 'existing' | 'new'
  >('none')
  const [addNeedsRefId, setAddNeedsRefId] = useState<number | ''>('')
  const [addNeedsRefText, setAddNeedsRefText] = useState('')
  const [addNeedsRefDescription, setAddNeedsRefDescription] = useState('')
  const [availableNeedsRefs, setAvailableNeedsRefs] = useState<
    SpecificationNeedsReference[]
  >(initialData.availableNeedsRefs)
  const [expandedNeedsReferenceId, setExpandedNeedsReferenceId] = useState<
    number | null
  >(null)
  const [needsReferenceUsageById, setNeedsReferenceUsageById] = useState(
    new Map<number, SpecificationListItem[]>(),
  )
  const [needsReferenceUsageLoading, setNeedsReferenceUsageLoading] =
    useState(false)
  const [needsReferenceUsageError, setNeedsReferenceUsageError] = useState<
    string | null
  >(null)
  const [needsReferenceForm, setNeedsReferenceForm] =
    useState<NeedsReferenceFormState | null>(null)
  const [needsReferenceFormBaseline, setNeedsReferenceFormBaseline] = useState(
    () => needsReferenceFormSignature({ description: '', id: null, text: '' }),
  )
  const [needsReferenceSaving, setNeedsReferenceSaving] = useState(false)
  const [needsReferenceError, setNeedsReferenceError] = useState<string | null>(
    null,
  )
  const [showBulkNeedsReferenceModal, setShowBulkNeedsReferenceModal] =
    useState(false)
  const [bulkNeedsReferenceItems, setBulkNeedsReferenceItems] = useState<
    SpecificationListItem[]
  >([])
  const [selectionNotice, setSelectionNotice] =
    useState<SpecificationSelectionNotice | null>(null)
  const [openHelp, setOpenHelp] = useState<Set<string>>(() => new Set())
  const [addModalLoading, setAddModalLoading] = useState(false)
  const [addModalError, setAddModalError] = useState<string | null>(null)
  const generatedOutputDownload = useGeneratedOutputDownload()
  const specificationPathId = String(specificationId)
  const specificationItemsRetryRef = useRef<HTMLButtonElement>(null)
  const workflowRefreshRef = useRef({
    availableRequirements: async (): Promise<unknown> => undefined,
    needsReferences: async (): Promise<unknown> => undefined,
  })

  const availableRequirementsParams = useMemo(() => {
    const params = buildRequirementListParams({
      filters: rightFilters,
      limit: AVAILABLE_REQUIREMENTS_PAGE_SIZE,
      locale,
      sort: rightSort,
    })
    if (applyRequirementSelectionFilter) {
      params.set('applyRequirementSelectionFilter', 'true')
    }
    return params.toString()
  }, [applyRequirementSelectionFilter, locale, rightFilters, rightSort])
  const availableRequirementsKeyRef = useRef(availableRequirementsParams)

  const specificationItemsQuery = useMemo<SpecificationEditorWorkflowQuery>(
    () => ({
      agreementId: agreementContext?.selectedAgreement?.id,
      filters: leftFilters,
      locale,
      sort: leftSort,
    }),
    [agreementContext?.selectedAgreement?.id, leftFilters, leftSort, locale],
  )
  const specificationItemsParams = useMemo(() => {
    const params = buildRequirementListParams({
      filters: leftFilters,
      limit: 50,
      locale,
      sort: leftSort,
    })
    if (agreementContext?.selectedAgreement)
      params.set('agreementId', String(agreementContext.selectedAgreement.id))
    return params.toString()
  }, [agreementContext?.selectedAgreement, leftFilters, leftSort, locale])
  const [editorWorkflow] = useState(() => {
    const editorAdapter = createHttpSpecificationEditorAdapter({
      needsReferenceConflictMessage: t('bulkNeedsReferenceConflict'),
      removalRequiresIncludedMessage: ta('removalSelectionRequiresIncluded'),
      loadItemsFailedMessage: t('loadSpecificationItemsFailed'),
      loadRequirementPackagesFailedMessage: t('loadRequirementPackagesFailed'),
      refreshAvailableRequirements: () =>
        workflowRefreshRef.current.availableRequirements(),
      refreshNeedsReferences: () =>
        workflowRefreshRef.current.needsReferences(),
      refreshNeedsReferencesFailedMessage: t('failedToLoadNeedsReferences'),
      refreshSavedDetails: async () => {
        libraryDetailCache.clear()
        localDetailCache.clear()
        if (!(await agreementRef.current?.refresh()))
          throw new Error(t('bulkInspectRequired'))
        // Mounted details keep local state. Reopen from the invalidated cache
        // so inspection cannot present a pre-save needs reference or deviation.
        setLeftExpandedItemRef(null)
      },
      specificationId,
    })
    return createSpecificationEditorWorkflow({
      inspectSavedStateMessage: t('bulkInspectRequired'),
      adapter: editorAdapter,
      initialItems: initialData.specificationItems,
      initialPackageCatalog: initialData.leftRequirementPackageCatalog,
      initialPackageCatalogFailed: initialData.errors.some(
        error =>
          error.key ===
          SPECIFICATION_PRELOAD_ERROR_KEYS.specificationRequirementPackages,
      ),
      removalRequiresIncludedMessage: ta('removalSelectionRequiresIncluded'),
      onItemsRemoved: items => {
        for (const item of items) invalidateItemDetail(item)
      },
      query: specificationItemsQuery,
    })
  })
  const editorState = useSyncExternalStore(
    editorWorkflow.subscribe,
    editorWorkflow.getState,
    editorWorkflow.getState,
  )
  const specificationItems = editorState.items
  const specificationItemsHasMore = editorState.itemsHasMore
  const specificationItemsLoading = editorState.itemsLoading
  const specificationItemsLoadingMore = editorState.itemsLoadingMore
  const specificationItemsError = editorState.itemsError
  const specificationItemsContinuationError = editorState.itemsContinuationError
  const specificationItemsAnnouncement =
    editorState.announcement === 'pagination-restarted'
      ? t('paginationRestarted')
      : null
  const leftRequirementPackages = editorState.requirementPackages
  const leftRequirementPackageCatalogStatus =
    editorState.requirementPackageCatalogStatus
  const leftRequirementPackageCatalogError =
    editorState.requirementPackageCatalogError != null
      ? t('loadRequirementPackagesFailed')
      : null
  const leftSelectedItemRefs = editorState.selectedItemRefs
  const bulkActionResolving = editorState.bulkAction.phase === 'resolving'
  const bulkActionSaving = editorState.bulkAction.phase === 'mutating'
  const bulkOperation =
    editorState.bulkAction.phase === 'idle'
      ? null
      : editorState.bulkAction.operation
  const bulkDeviationSaving =
    bulkActionSaving && bulkOperation === 'create-deviations'
  const bulkNeedsReferenceError =
    editorState.bulkAction.phase === 'failed'
      ? editorState.bulkAction.error
      : null
  const bulkOutcome =
    editorState.bulkAction.phase === 'complete'
      ? editorState.bulkAction
      : editorState.bulkAction.phase === 'idle'
        ? editorState.inlineSaveOutcome
        : null

  const reconcileRequirementPackageFilters = useCallback(
    (selectedIds: ReadonlySet<number>) => {
      setLeftFilters(current => {
        const currentIds = current.requirementPackageIds ?? []
        const nextIds = currentIds.filter(id => selectedIds.has(id))
        if (nextIds.length === currentIds.length) return current
        return {
          ...current,
          requirementPackageIds: nextIds.length > 0 ? nextIds : undefined,
        }
      })
    },
    [],
  )

  useEffect(() => {
    const preloadFailed = initialData.errors.some(
      error =>
        error.key ===
        SPECIFICATION_PRELOAD_ERROR_KEYS.specificationRequirementPackages,
    )
    if (
      !preloadFailed &&
      initialData.leftRequirementPackageCatalog.pagination.hasMore
    ) {
      void editorWorkflow.actions.loadRequirementPackages()
    }
  }, [editorWorkflow, initialData])

  useEffect(() => {
    if (leftRequirementPackageCatalogStatus === 'loaded') {
      reconcileRequirementPackageFilters(
        editorState.selectedRequirementPackageIds,
      )
    }
  }, [
    editorState.selectedRequirementPackageIds,
    leftRequirementPackageCatalogStatus,
    reconcileRequirementPackageFilters,
  ])

  useEffect(() => () => editorWorkflow.dispose(), [editorWorkflow])

  const specResource = useAsyncResource<SpecificationMeta | null>({
    fetcher: async signal => {
      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}`,
        {
          signal,
        },
      )
      if (response.status === 404) return null
      return readJsonOrThrow<SpecificationMeta>(
        response,
        t('loadSpecificationFailed'),
      )
    },
    getErrorMessage: error =>
      error instanceof Error ? error.message : t('loadSpecificationFailed'),
    initialData: initialData.spec,
    key: `specification:${specificationId}`,
    loadOnMount: false,
  })

  const availableRequirementsResource =
    useAsyncResource<AvailableRequirementsData>({
      fetcher: async signal => {
        const response = await apiFetch(
          `/api/requirements-specifications/${specificationId}/available-requirements?${availableRequirementsParams}`,
          { signal },
        )
        const data = await readJsonOrThrow<{
          pagination?: { hasMore?: boolean; nextCursor?: string | null }
          requirements?: RequirementRow[]
          selectionFilter?: AvailableRequirementsData['selectionFilter']
        }>(response, t('loadAvailableRequirementsFailed'))
        return {
          hasMore: data.pagination?.hasMore ?? false,
          nextCursor: data.pagination?.nextCursor ?? null,
          rows: data.requirements ?? [],
          selectionFilter: data.selectionFilter,
        }
      },
      getErrorMessage: error =>
        error instanceof Error
          ? error.message
          : t('loadAvailableRequirementsFailed'),
      initialData: initialData.availableRequirements,
      key: `available-requirements:${availableRequirementsParams}`,
      loadOnMount: false,
    })

  const needsReferencesResource = useAsyncResource<
    SpecificationNeedsReference[]
  >({
    fetcher: async signal => {
      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}/needs-references`,
        { signal },
      )
      const data = await readJsonOrThrow<{
        needsReferences?: SpecificationNeedsReference[]
      }>(response, t('failedToLoadNeedsReferences'))
      return data.needsReferences ?? []
    },
    getErrorMessage: error =>
      error instanceof Error ? error.message : t('failedToLoadNeedsReferences'),
    ...(initialData.errors.some(
      error => error.key === SPECIFICATION_PRELOAD_ERROR_KEYS.needsReferences,
    )
      ? {}
      : { initialData: initialData.availableNeedsRefs }),
    key: `specification-needs-references:${specificationId}`,
    loadOnMount: false,
  })

  const leftNormReferenceStatusesKey = (leftFilters.statuses ?? []).join(',')
  const leftNormReferenceResource = useAsyncResource<NormReferenceOption[]>({
    fetcher: async signal => {
      const response = await apiFetch(
        buildNormReferenceOptionsPath(leftFilters.statuses),
        { signal },
      )
      const data = await readJsonOrThrow<{
        normReferences?: NormReferenceOption[]
      }>(response, t('loadNormReferencesFailed'))
      return data.normReferences ?? []
    },
    getErrorMessage: error =>
      error instanceof Error ? error.message : t('loadNormReferencesFailed'),
    initialData: initialData.leftNormReferenceOptions,
    key: `left-norm-references:${leftNormReferenceStatusesKey}`,
    loadOnMount: false,
  })

  const rightNormReferenceResource = useAsyncResource<NormReferenceOption[]>({
    fetcher: async signal => {
      const response = await apiFetch(buildNormReferenceOptionsPath([3]), {
        signal,
      })
      const data = await readJsonOrThrow<{
        normReferences?: NormReferenceOption[]
      }>(response, t('loadNormReferencesFailed'))
      return data.normReferences ?? []
    },
    getErrorMessage: error =>
      error instanceof Error ? error.message : t('loadNormReferencesFailed'),
    initialData: initialData.rightNormReferenceOptions,
    key: 'right-norm-references:published',
    loadOnMount: false,
  })

  const loading = specResource.loading
  const loadWarning =
    loadMoreWarning ??
    specResource.refreshError ??
    availableRequirementsResource.refreshError ??
    needsReferencesResource.refreshError ??
    leftNormReferenceResource.refreshError ??
    rightNormReferenceResource.refreshError ??
    leftRequirementPackageCatalogError ??
    (initialData.errors.length > 0 ? t('partialDataLoadWarning') : null)

  const leftNormReferenceOptions = leftNormReferenceResource.data ?? []
  const rightNormReferenceOptions = rightNormReferenceResource.data ?? []
  const selectionFilter = availableRequirementsSelectionFilter
  const hasRequirementSelectionAnswers =
    selectionFilter?.hasCurrentAnswers === true
  const canApplyRequirementSelectionFilter =
    selectionFilter?.hasRequirementSelection === true
  const isRequirementSelectionToggleDisabled =
    hasRequirementSelectionAnswers && !canApplyRequirementSelectionFilter
  const isRequirementSelectionToggleChecked =
    applyRequirementSelectionFilter && canApplyRequirementSelectionFilter
  const shouldShowRequirementSelectionEmptyWarning =
    selectionFilter?.applied === true &&
    (selectionFilter?.requirementIds.length ?? 0) === 0

  useEffect(() => {
    setSpec(specResource.data ?? null)
  }, [specResource.data])

  useEffect(() => {
    if (
      availableRequirementsResource.data &&
      !availableRequirementsResource.refreshing &&
      !availableRequirementsResource.refreshError
    ) {
      setAvailableRows(availableRequirementsResource.data.rows)
      setRightHasMore(availableRequirementsResource.data.hasMore)
      setRightNextCursor(availableRequirementsResource.data.nextCursor)
      setAvailableRequirementsSelectionFilter(
        availableRequirementsResource.data.selectionFilter,
      )
    }
  }, [
    availableRequirementsResource.data,
    availableRequirementsResource.refreshError,
    availableRequirementsResource.refreshing,
  ])

  useEffect(() => {
    if (
      applyRequirementSelectionFilter &&
      selectionFilter &&
      !selectionFilter.hasRequirementSelection
    ) {
      setApplyRequirementSelectionFilter(false)
    }
  }, [applyRequirementSelectionFilter, selectionFilter])

  useEffect(() => {
    if (needsReferencesResource.data) {
      setAvailableNeedsRefs(needsReferencesResource.data)
    }
  }, [needsReferencesResource.data])

  useEffect(() => {
    availableRequirementsKeyRef.current = availableRequirementsParams
  }, [availableRequirementsParams])

  useEffect(() => {
    workflowRefreshRef.current = {
      availableRequirements: () => availableRequirementsResource.reload(),
      needsReferences: () => needsReferencesResource.reload(),
    }
  }, [availableRequirementsResource.reload, needsReferencesResource.reload])

  const specificationItemsQueryKeyRef = useRef<string | null>(null)
  useEffect(() => {
    const previousQueryKey = specificationItemsQueryKeyRef.current
    specificationItemsQueryKeyRef.current = specificationItemsParams

    if (previousQueryKey === null) {
      const initialQueryKey = buildRequirementListParams({
        filters: {},
        limit: 50,
        locale,
        sort: DEFAULT_REQUIREMENT_SORT,
      }).toString()
      if (specificationItemsParams === initialQueryKey) return
    }

    void editorWorkflow.actions.setQuery(specificationItemsQuery)
  }, [
    editorWorkflow,
    locale,
    specificationItemsParams,
    specificationItemsQuery,
  ])

  useEffect(() => {
    if (
      leftExpandedItemRef &&
      !specificationItems.some(item => item.itemRef === leftExpandedItemRef)
    ) {
      setLeftExpandedItemRef(null)
    }
  }, [leftExpandedItemRef, specificationItems])

  const loadMoreSpecificationItems = useCallback(
    async () => editorWorkflow.actions.loadMoreItems(),
    [editorWorkflow],
  )

  const retrySpecificationItems = useCallback(async () => {
    await editorWorkflow.actions.retryItems()
    setRestoreSpecificationItemsRetryFocus(true)
  }, [editorWorkflow])

  useEffect(() => {
    if (!restoreSpecificationItemsRetryFocus) return

    if (specificationItemsError || specificationItemsContinuationError) {
      specificationItemsRetryRef.current?.focus()
    }
    setRestoreSpecificationItemsRetryFocus(false)
  }, [
    restoreSpecificationItemsRetryFocus,
    specificationItemsContinuationError,
    specificationItemsError,
  ])

  const needsReferenceUsageLoadError = t('loadSpecificationItemsFailed')

  useEffect(() => {
    if (expandedNeedsReferenceId == null) {
      setNeedsReferenceUsageLoading(false)
      setNeedsReferenceUsageError(null)
      return
    }

    const needsReferenceId = expandedNeedsReferenceId
    let cancelled = false
    setNeedsReferenceUsageLoading(true)
    setNeedsReferenceUsageError(null)

    void editorWorkflow.actions
      .loadNeedsReferenceUsage(needsReferenceId, locale)
      .then(usage => {
        if (cancelled || usage == null) return
        setNeedsReferenceUsageById(current => {
          const next = new Map(current)
          next.set(needsReferenceId, usage)
          return next
        })
      })
      .catch(() => {
        if (cancelled) return
        setNeedsReferenceUsageError(needsReferenceUsageLoadError)
      })
      .finally(() => {
        if (!cancelled) setNeedsReferenceUsageLoading(false)
      })

    return () => {
      cancelled = true
      editorWorkflow.actions.cancelNeedsReferenceUsage()
    }
  }, [
    editorWorkflow,
    expandedNeedsReferenceId,
    locale,
    needsReferenceUsageLoadError,
  ])

  const closeAddModal = useCallback(() => {
    if (addModalLoading) return
    setOpenHelp(new Set())
    setAddModalError(null)
    setShowAddModal(false)
  }, [addModalLoading])

  const closeCreateLocalRequirementModal = useCallback(
    async (anchorEl?: HTMLElement | null) => {
      if (
        createLocalRequirementFormDirty &&
        !(await confirmDiscardChanges(anchorEl))
      ) {
        return false
      }
      setCreateLocalRequirementFormDirty(false)
      setShowCreateLocalRequirementModal(false)
      return true
    },
    [confirmDiscardChanges, createLocalRequirementFormDirty],
  )

  const toggleHelp = (field: string) => {
    setOpenHelp(prev => {
      const next = new Set(prev)
      if (next.has(field)) {
        next.delete(field)
      } else {
        next.add(field)
      }
      return next
    })
  }

  const handleLeftTabChange = useCallback((tab: SpecificationDetailLeftTab) => {
    setLeftTab(tab)
    if (typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (tab === 'items') {
      url.searchParams.delete('leftTab')
    } else {
      url.searchParams.set('leftTab', tab)
    }
    window.history.replaceState(null, '', `${url.pathname}${url.search}`)
  }, [])

  const helpButton = (
    field: string,
    label: string,
    { disabled = false }: { disabled?: boolean } = {},
  ) => (
    <FieldHelpButton
      controls={`help-${field}`}
      disabled={disabled}
      expanded={openHelp.has(field)}
      label={`${tc('help')}: ${label}`}
      onClick={() => toggleHelp(field)}
    />
  )

  const helpPanel = (helpKey: string, field: string) => (
    <AnimatedHelpPanel id={`help-${field}`} isOpen={openHelp.has(field)}>
      {t(helpKey)}
    </AnimatedHelpPanel>
  )

  const specificationItemIds = useMemo(
    () => new Set(specificationItems.map(r => r.id)),
    [specificationItems],
  )

  const selectedSpecificationItems = editorState.selectedItems

  const leftSelectedIds = useMemo(
    () =>
      new Set(
        specificationItems
          .filter(
            item => item.itemRef && leftSelectedItemRefs.has(item.itemRef),
          )
          .map(item => item.id),
      ),
    [leftSelectedItemRefs, specificationItems],
  )

  const handleLeftSelectionChange = useCallback(
    (selectedIds: Set<number>) => {
      setSelectionNotice(null)
      editorWorkflow.actions.selectLoadedItems(selectedIds)
    },
    [editorWorkflow],
  )

  const fetchSpecificationMeta = useCallback(
    async ({ throwOnError = false }: { throwOnError?: boolean } = {}) => {
      const refreshed = await specResource.reload()
      if (throwOnError && refreshed === undefined) {
        throw new Error(t('loadSpecificationFailed'))
      }
      return refreshed != null
    },
    [specResource, t],
  )

  const fetchSpecificationItems = useCallback(
    async ({
      throwOnError = false,
    }: {
      throwOnError?: boolean
    } = {}): Promise<boolean> => {
      const refreshed = await editorWorkflow.actions.refreshItems()
      if (!refreshed) {
        if (throwOnError) {
          throw new Error(t('loadSpecificationItemsFailed'))
        }
        return false
      }
      return true
    },
    [editorWorkflow, t],
  )

  const fetchMatchingSpecificationRequirementIds = useCallback(
    async (requirementIds: number[]): Promise<Set<number>> => {
      const matchingIds = new Set<number>()
      for (
        let offset = 0;
        offset < requirementIds.length;
        offset += SPECIFICATION_ITEM_MATCH_PROBE_CHUNK_SIZE
      ) {
        const chunk = requirementIds.slice(
          offset,
          offset + SPECIFICATION_ITEM_MATCH_PROBE_CHUNK_SIZE,
        )
        const params = new URLSearchParams(specificationItemsParams)
        params.delete('cursor')
        params.set('limit', String(chunk.length))
        params.delete('probeRequirementIds')
        for (const requirementId of chunk) {
          params.append('probeRequirementIds', String(requirementId))
        }
        const response = await apiFetch(
          `/api/requirements-specifications/${specificationId}/items?${params}`,
        )
        const page = await readJsonOrThrow<SpecificationItemsPageData>(
          response,
          t('loadSpecificationItemsFailed'),
        )
        const chunkIds = new Set(chunk)
        for (const item of page.items ?? []) {
          if (chunkIds.has(item.id)) {
            matchingIds.add(item.id)
          }
        }
      }
      return matchingIds
    },
    [specificationId, specificationItemsParams, t],
  )

  useEffect(() => {
    if (
      selectionNotice?.kind !== 'requirementsAdded' ||
      selectionNotice.evaluatedQueryKey === specificationItemsParams
    ) {
      return
    }

    if (!hasSpecificationListFilters(leftFilters)) {
      setSelectionNotice(current =>
        current !== selectionNotice
          ? current
          : {
              ...current,
              evaluatedQueryKey: specificationItemsParams,
              hiddenByFilters: false,
            },
      )
      return
    }

    let cancelled = false
    void fetchMatchingSpecificationRequirementIds(
      selectionNotice.requirementIds,
    )
      .then(matchingRequirementIds => {
        if (cancelled) return
        setSelectionNotice(current =>
          current !== selectionNotice
            ? current
            : {
                ...current,
                evaluatedQueryKey: specificationItemsParams,
                hiddenByFilters: current.requirementIds.some(
                  id => !matchingRequirementIds.has(id),
                ),
              },
        )
      })
      .catch(() => {
        // The list request presents its own error. Keep this notice neutral
        // until the added requirements can be checked against the new filters.
      })

    return () => {
      cancelled = true
    }
  }, [
    fetchMatchingSpecificationRequirementIds,
    leftFilters,
    selectionNotice,
    specificationItemsParams,
  ])

  const selectionNoticeText = editorState.selectionNotice
    ? t('selectionDisappeared', {
        ids: editorState.selectionNotice.uniqueIds.join(', '),
      })
    : selectionNotice?.kind === 'message'
      ? selectionNotice.text
      : selectionNotice
        ? t(
            selectionNotice.evaluatedQueryKey === specificationItemsParams &&
              selectionNotice.hiddenByFilters
              ? 'requirementsAddedHiddenByFilters'
              : 'requirementsAdded',
            {
              ids: selectionNotice.requirementUniqueIds.join(', '),
            },
          )
        : null

  const fetchNeedsReferences = useCallback(
    async ({ throwOnError = false }: { throwOnError?: boolean } = {}) => {
      const refreshed = await needsReferencesResource.reload()
      if (refreshed === undefined) {
        if (throwOnError) {
          throw new Error(t('failedToLoadNeedsReferences'))
        }
        return false
      }
      return true
    },
    [needsReferencesResource, t],
  )

  const loadMoreAvailable = useCallback(async () => {
    if (rightLoadingMore || !rightHasMore || !rightNextCursor) return
    const activeKey = availableRequirementsKeyRef.current
    setRightLoadingMore(true)
    try {
      const params = buildRequirementListParams({
        filters: rightFilters,
        limit: AVAILABLE_REQUIREMENTS_PAGE_SIZE,
        locale,
        cursor: rightNextCursor,
        sort: rightSort,
      })
      if (applyRequirementSelectionFilter) {
        params.set('applyRequirementSelectionFilter', 'true')
      }
      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}/available-requirements?${params}`,
      )
      if (activeKey !== availableRequirementsKeyRef.current) return
      if (response.status === 400) {
        const body = (await response
          .clone()
          .json()
          .catch(() => null)) as {
          code?: string
        } | null
        if (activeKey !== availableRequirementsKeyRef.current) return
        if (body?.code === 'invalid_cursor') {
          await availableRequirementsResource.reload()
          setLoadMoreWarning(tc('requirementListRefreshed'))
          return
        }
      }
      const data = await readJsonOrThrow<{
        requirements?: RequirementRow[]
        pagination?: { hasMore?: boolean; nextCursor?: string | null }
      }>(response, t('loadAvailableRequirementsFailed'))
      setLoadMoreWarning(null)
      setAvailableRows(prev => [...prev, ...(data.requirements ?? [])])
      setRightHasMore(data.pagination?.hasMore ?? false)
      setRightNextCursor(data.pagination?.nextCursor ?? null)
    } catch (error) {
      if (activeKey === availableRequirementsKeyRef.current) {
        setLoadMoreWarning(
          error instanceof Error
            ? error.message
            : t('loadAvailableRequirementsFailed'),
        )
      }
    } finally {
      setRightLoadingMore(false)
    }
  }, [
    applyRequirementSelectionFilter,
    availableRequirementsResource.reload,
    locale,
    rightFilters,
    rightHasMore,
    rightNextCursor,
    rightLoadingMore,
    rightSort,
    tc,
    specificationId,
    t,
  ])

  const handleRequirementSelectionFilterToggle = useCallback(
    (checked: boolean) => {
      setApplyRequirementSelectionFilter(checked)
      setRightSelectedIds(new Set())
    },
    [],
  )

  useEffect(() => {
    setLeftVisibleCols(readStoredCols(LEFT_VISIBLE_COLS_KEY, DEFAULT_LEFT_COLS))
    setRightVisibleCols(
      readStoredCols(RIGHT_VISIBLE_COLS_KEY, DEFAULT_RIGHT_COLS),
    )
    setColumnPreferencesLoaded(true)
  }, [])

  // Persist visible columns to localStorage after hydration has read them.
  useEffect(() => {
    if (!columnPreferencesLoaded) return
    try {
      localStorage.setItem(
        LEFT_VISIBLE_COLS_KEY,
        JSON.stringify(leftVisibleCols),
      )
    } catch {
      // Column choices remain usable when browser storage is unavailable.
    }
  }, [columnPreferencesLoaded, leftVisibleCols])

  useEffect(() => {
    if (!columnPreferencesLoaded) return
    try {
      localStorage.setItem(
        RIGHT_VISIBLE_COLS_KEY,
        JSON.stringify(rightVisibleCols),
      )
    } catch {
      // Column choices remain usable when browser storage is unavailable.
    }
  }, [columnPreferencesLoaded, rightVisibleCols])

  // Open add modal
  const handleOpenAddModal = useCallback(async () => {
    if (!canChangeContent) return
    setPendingAddIds(Array.from(rightSelectedIds))
    setPendingAddRequirementUniqueIds(
      availableRows
        .filter(item => rightSelectedIds.has(item.id))
        .map(item => item.uniqueId),
    )
    setAddNeedsRefMode('none')
    setAddNeedsRefId('')
    setAddNeedsRefText('')
    setAddNeedsRefDescription('')
    setAddModalError(null)
    setOpenHelp(new Set())
    setShowAddModal(true)
    await needsReferencesResource.reload()
  }, [
    canChangeContent,
    availableRows,
    needsReferencesResource,
    rightSelectedIds,
  ])

  const handleOpenCreateLocalRequirementModal = useCallback(async () => {
    if (!canChangeContent) return
    setCreateLocalRequirementFormDirty(false)
    setShowCreateLocalRequirementModal(true)

    if (needsReferencesResource.data !== undefined) {
      return
    }

    await needsReferencesResource.reload()
  }, [canChangeContent, needsReferencesResource])

  const handleConfirmAdd = useCallback(async () => {
    if (!canChangeContent) return
    if (pendingAddIds.length === 0) return
    setAddModalLoading(true)
    try {
      const body: {
        agreementId?: number
        requirementIds: number[]
        needsReferenceId?: number | null
        needsReferenceDescription?: string | null
        needsReferenceText?: string | null
      } = { requirementIds: pendingAddIds }
      if (agreementContext?.selectedAgreement)
        body.agreementId = agreementContext.selectedAgreement.id
      if (addNeedsRefMode === 'existing' && addNeedsRefId !== '') {
        body.needsReferenceId = Number(addNeedsRefId)
      } else if (addNeedsRefMode === 'new' && addNeedsRefText.trim()) {
        body.needsReferenceText = addNeedsRefText.trim()
        body.needsReferenceDescription = addNeedsRefDescription.trim() || null
      }
      const res = await apiFetch(
        `/api/requirements-specifications/${specificationId}/items`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      )
      if (!res.ok) {
        setAddModalError((await readResponseMessage(res)) ?? tc('error'))
        return
      }
      for (const requirementId of pendingAddIds) {
        libraryDetailCache.invalidate(requirementId, {
          resource: 'library-requirement',
          surface: 'specification-right',
        })
      }
      const hasActiveLeftFilters = hasSpecificationListFilters(leftFilters)
      const [, matchingAddedRequirementIds] = await Promise.all([
        editorWorkflow.actions.refreshAfterExternalMutation('items-added'),
        hasActiveLeftFilters
          ? fetchMatchingSpecificationRequirementIds(pendingAddIds)
          : Promise.resolve(new Set(pendingAddIds)),
      ])
      setAddModalError(null)
      setAgreementRefreshKey(key => key + 1)
      setRightSelectedIds(new Set())
      setShowAddModal(false)
      const addedRequirementsHidden =
        hasActiveLeftFilters &&
        pendingAddIds.some(id => !matchingAddedRequirementIds.has(id))
      setSelectionNotice({
        evaluatedQueryKey: specificationItemsParams,
        hiddenByFilters: addedRequirementsHidden,
        kind: 'requirementsAdded',
        requirementIds: [...pendingAddIds],
        requirementUniqueIds: [...pendingAddRequirementUniqueIds],
      })
    } catch {
      setAddModalError(tc('error'))
    } finally {
      setAddModalLoading(false)
    }
  }, [
    canChangeContent,
    addNeedsRefId,
    agreementContext?.selectedAgreement,
    addNeedsRefDescription,
    addNeedsRefMode,
    addNeedsRefText,
    fetchMatchingSpecificationRequirementIds,
    editorWorkflow,
    leftFilters,
    libraryDetailCache,
    specificationId,
    pendingAddIds,
    pendingAddRequirementUniqueIds,
    specificationItemsParams,
    tc,
  ])

  const handleCreateLocalRequirement = useCallback(
    async (payload: SpecificationLocalRequirementSubmitPayload) => {
      if (!canChangeContent) return
      const agreementId = agreementContext?.selectedAgreement?.id
      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}/${agreementId === undefined ? 'local-requirements' : 'agreement'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            agreementId === undefined
              ? payload
              : { operation: 'add_local', agreementId, content: payload },
          ),
        },
      )

      if (!response.ok) {
        throw new Error((await readResponseMessage(response)) ?? tc('error'))
      }

      setCreateLocalRequirementFormDirty(false)
      setShowCreateLocalRequirementModal(false)
      setAgreementRefreshKey(key => key + 1)
      await editorWorkflow.actions.refreshAfterExternalMutation(
        'local-requirements-changed',
      )
    },
    [
      canChangeContent,
      agreementContext?.selectedAgreement?.id,
      editorWorkflow,
      specificationId,
      tc,
    ],
  )

  const handleImportLocalRequirementsClose = useCallback(
    async (importSucceeded: boolean) => {
      setShowImportLocalRequirementsModal(false)
      if (importSucceeded) {
        setAgreementRefreshKey(key => key + 1)
        await editorWorkflow.actions.refreshAfterExternalMutation(
          'local-requirements-changed',
        )
      }
    },
    [editorWorkflow],
  )

  const needsReferenceFormDirty =
    needsReferenceForm !== null &&
    needsReferenceFormBaseline !==
      needsReferenceFormSignature(needsReferenceForm)

  const closeNeedsReferenceForm = useCallback(
    async (anchorEl?: HTMLElement | null) => {
      if (needsReferenceSaving) return false
      if (needsReferenceFormDirty && !(await confirmDiscardChanges(anchorEl))) {
        return false
      }
      setNeedsReferenceForm(null)
      setNeedsReferenceError(null)
      return true
    },
    [confirmDiscardChanges, needsReferenceFormDirty, needsReferenceSaving],
  )

  const handleSaveNeedsReference = useCallback(async () => {
    if (!canManageNeedsReferences) return
    if (!needsReferenceForm) return
    if (!needsReferenceFormDirty) return
    setNeedsReferenceSaving(true)
    setNeedsReferenceError(null)
    try {
      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}/needs-references`,
        {
          method: needsReferenceForm.id == null ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(needsReferenceForm.id == null
              ? {}
              : { id: needsReferenceForm.id }),
            description: needsReferenceForm.description.trim() || null,
            text: needsReferenceForm.text.trim(),
          }),
        },
      )

      if (!response.ok) {
        const details = await readResponseMessage(response)
        setNeedsReferenceError(details || tc('error'))
        return
      }

      localDetailCache.clear()
      setNeedsReferenceForm(null)
      await editorWorkflow.actions.refreshAfterExternalMutation(
        'needs-references-changed',
      )
    } catch (error) {
      setNeedsReferenceError(
        error instanceof Error ? error.message : tc('error'),
      )
    } finally {
      setNeedsReferenceSaving(false)
    }
  }, [
    canManageNeedsReferences,
    editorWorkflow,
    needsReferenceForm,
    needsReferenceFormDirty,
    localDetailCache,
    specificationId,
    tc,
  ])

  const handleDeleteNeedsReference = useCallback(
    async (
      needsReference: SpecificationNeedsReference,
      anchorEl?: HTMLElement,
    ) => {
      if (!canManageNeedsReferences) return
      const confirmed = await confirm({
        anchorEl,
        confirmText: tc('delete'),
        icon: 'caution',
        message: t('deleteNeedsReferenceConfirm', {
          needsReference: needsReference.text,
        }),
        title: t('deleteNeedsReference'),
        variant: 'danger',
      })

      if (!confirmed) return

      const response = await apiFetch(
        `/api/requirements-specifications/${specificationId}/needs-references`,
        {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: needsReference.id }),
        },
      )

      if (!response.ok) {
        const details = await readResponseMessage(response)
        setNeedsReferenceError(details || tc('error'))
        return
      }

      localDetailCache.clear()
      setExpandedNeedsReferenceId(current =>
        current === needsReference.id ? null : current,
      )
      await fetchNeedsReferences({ throwOnError: true })
    },
    [
      canManageNeedsReferences,
      confirm,
      fetchNeedsReferences,
      localDetailCache,
      specificationId,
      t,
      tc,
    ],
  )

  const handleNeedsReferenceAssignment = useCallback(
    async (itemRef: string, needsReferenceId: number | null) => {
      if (!canFollowUp) return
      const originalItem =
        specificationItems.find(item => item.itemRef === itemRef) ?? null
      const nextNeedsReference =
        needsReferenceId == null
          ? null
          : (availableNeedsRefs.find(ref => ref.id === needsReferenceId) ??
            null)
      const updated = await editorWorkflow.actions.assignItemNeedsReference(
        itemRef,
        needsReferenceId,
        nextNeedsReference?.text ?? null,
      )
      if (updated && originalItem) {
        invalidateItemDetail(originalItem)
        setAgreementRefreshKey(key => key + 1)
      }
    },
    [
      canFollowUp,
      availableNeedsRefs,
      editorWorkflow,
      invalidateItemDetail,
      specificationItems,
    ],
  )

  const openBulkNeedsReferenceModal = useCallback(async () => {
    if (!canFollowUp) return
    editorWorkflow.actions.cancelBulkAction()
    try {
      const items = await editorWorkflow.actions.prepareBulkAction(
        'assign-needs-reference',
      )
      if (items.length === 0) {
        editorWorkflow.actions.cancelBulkAction()
        return
      }
      setBulkNeedsReferenceItems(items)
      setShowBulkNeedsReferenceModal(true)
    } catch {
      // The workflow exposes the failure through its observable state.
    }
  }, [canFollowUp, editorWorkflow])

  const applyBulkNeedsReference = useCallback(
    async (
      needsReferenceId: number | null,
      confirmedItems: SpecificationListItem[],
    ) => {
      if (!canFollowUp) return
      try {
        const successfulItems = confirmedItems.filter(
          item => item.needsReferenceId !== needsReferenceId,
        )
        for (const item of confirmedItems) {
          if (successfulItems.includes(item)) {
            invalidateItemDetail(item)
          }
        }
        await editorWorkflow.actions.assignNeedsReference(needsReferenceId)
        setAgreementRefreshKey(key => key + 1)
        setShowBulkNeedsReferenceModal(false)
      } catch {
        // The workflow exposes the failure through its observable state.
      }
    },
    [canFollowUp, editorWorkflow, invalidateItemDetail],
  )

  const handleClearNeedsReferences = useCallback(
    async (anchorEl?: HTMLElement) => {
      if (!canFollowUp) return
      editorWorkflow.actions.cancelBulkAction()
      try {
        const items = await editorWorkflow.actions.prepareBulkAction(
          'assign-needs-reference',
        )
        if (items.length === 0) {
          editorWorkflow.actions.cancelBulkAction()
          return
        }
        const confirmed = await confirm({
          anchorEl,
          confirmText: t('clearNeedsReferenceAction'),
          icon: 'caution',
          message: t('clearNeedsReferenceConfirm', {
            ids: items.map(item => item.uniqueId).join(', '),
          }),
          title: t('clearNeedsReferenceTitle'),
          variant: 'danger',
        })
        if (!confirmed) {
          editorWorkflow.actions.cancelBulkAction()
          return
        }
        await applyBulkNeedsReference(null, items)
      } catch {
        // The workflow exposes the failure through its observable state.
      }
    },
    [canFollowUp, applyBulkNeedsReference, confirm, editorWorkflow, t],
  )

  const handleSpecificationItemStatusChange = useCallback(
    async (itemRef: string, statusId: number) => {
      if (!canFollowUp) return
      if (!spec) return
      const status = specificationItemStatuses.find(s => s.id === statusId)
      if (!status) return
      const originalItem =
        specificationItems.find(i => i.itemRef === itemRef) ?? null
      const updated = await editorWorkflow.actions.changeItemStatus(
        itemRef,
        status,
      )
      if (updated && originalItem) {
        invalidateItemDetail(originalItem)
        setAgreementRefreshKey(key => key + 1)
      }
    },
    [
      canFollowUp,
      editorWorkflow,
      invalidateItemDetail,
      spec,
      specificationItemStatuses,
      specificationItems,
    ],
  )

  const handleRemoveItems = useCallback(
    async (requestedItems: SpecificationListItem[], anchorEl?: HTMLElement) => {
      if (!canChangeContent) return
      const requestedRefs = new Set(
        requestedItems
          .filter(item => !item.isRemoved)
          .map(item => item.itemRef)
          .filter((itemRef): itemRef is string => Boolean(itemRef)),
      )
      if (requestedRefs.size === 0) return

      editorWorkflow.actions.cancelBulkAction()
      let items: SpecificationListItem[]
      try {
        items = await editorWorkflow.actions.prepareBulkAction(
          'remove-items',
          requestedRefs,
        )
      } catch {
        return
      }
      if (items.length === 0) {
        editorWorkflow.actions.cancelBulkAction()
        return
      }

      const libraryItems = items.filter(item => !item.isSpecificationLocal)
      const specificationLocalItems = items.filter(
        item => item.isSpecificationLocal,
      )
      const libraryCount = libraryItems.length
      const specificationLocalCount = specificationLocalItems.length

      const affectedApprovals =
        agreementContext?.deviations.filter(
          deviation =>
            requestedRefs.has(deviation.itemRef) &&
            deviation.decision === 1 &&
            !agreementContext.deviationEndings.some(
              ending =>
                ending.itemRef === deviation.itemRef &&
                ending.deviationId === deviation.id &&
                ending.endedAt,
            ),
        ) ?? []
      const authorizeDeviationEndings = affectedApprovals.length > 0
      if (authorizeDeviationEndings && !agreementContext?.canDecide) {
        editorWorkflow.actions.cancelBulkAction()
        await confirm({
          anchorEl,
          message: ta('responsibleEndingRequired'),
          showCancel: false,
          icon: 'warning',
        })
        return
      }
      const endingWarning = authorizeDeviationEndings
        ? [
            ...new Set(
              affectedApprovals.map(deviation => {
                const requirement = agreementContext?.items.find(
                  item => item.itemRef === deviation.itemRef,
                )
                return `${requirement?.uniqueId ?? deviation.itemRef}: ${ta(requirement?.currentAgreementReference ? 'plannedEndingWarning' : agreementContext?.selectedAgreement ? 'draftEndingWarning' : 'workingContentEndingWarning')}`
              }),
            ),
          ].join('\n')
        : null

      const confirmed = await confirm({
        anchorEl,
        confirmText: authorizeDeviationEndings
          ? ta(
              agreementContext?.selectedAgreement
                ? 'saveAndPlanEnding'
                : 'saveAndEndDeviation',
            )
          : tc('delete'),
        icon: 'caution',
        message:
          endingWarning ??
          (specificationLocalCount === 0
            ? t('removeConfirm', {
                count: libraryCount,
                ids: libraryItems.map(item => item.uniqueId).join(', '),
              })
            : libraryCount === 0
              ? t('removeSpecificationLocalConfirm', {
                  count: specificationLocalCount,
                  ids: specificationLocalItems
                    .map(item => item.uniqueId)
                    .join(', '),
                })
              : t('removeMixedConfirm', {
                  libraryCount,
                  libraryIds: libraryItems
                    .map(item => item.uniqueId)
                    .join(', '),
                  specificationLocalCount,
                  specificationLocalIds: specificationLocalItems
                    .map(item => item.uniqueId)
                    .join(', '),
                })),
        title:
          specificationLocalCount === 0
            ? t('removeSelected', { count: libraryCount })
            : libraryCount === 0
              ? t('removeSpecificationLocalConfirmTitle')
              : t('removeMixedConfirmTitle'),
        variant: 'danger',
      })
      if (!confirmed) {
        editorWorkflow.actions.cancelBulkAction()
        return
      }

      try {
        const outcome = await editorWorkflow.actions.removeItems(
          authorizeDeviationEndings,
        )
        setAgreementRefreshKey(key => key + 1)
        const succeededIds = new Set(outcome.succeededUniqueIds)
        const removedItems = items.filter(item =>
          succeededIds.has(item.uniqueId),
        )
        setLeftExpandedItemRef(current =>
          current != null && removedItems.some(item => item.itemRef === current)
            ? null
            : current,
        )
      } catch {
        // The workflow exposes the failure through its observable state.
      }
    },
    [agreementContext, canChangeContent, confirm, editorWorkflow, t, ta, tc],
  )

  const handleRemoveSelected = useCallback(
    async (anchorEl?: HTMLElement) => {
      if (selectedSpecificationItems.length === 0) return
      await handleRemoveItems(selectedSpecificationItems, anchorEl)
    },
    [handleRemoveItems, selectedSpecificationItems],
  )

  const openBulkDeviationModal = useCallback(async () => {
    editorWorkflow.actions.cancelBulkAction()
    try {
      const items =
        await editorWorkflow.actions.prepareBulkAction('create-deviations')
      if (items.length === 0) {
        editorWorkflow.actions.cancelBulkAction()
        return
      }
      setBulkDeviationItems(items)
      setShowBulkDeviationModal(true)
    } catch {
      // The workflow exposes the failure through its observable state.
    }
  }, [editorWorkflow])

  const handleBulkDeviation = useCallback(
    async (motivation: string) => {
      try {
        const outcome =
          await editorWorkflow.actions.createDeviations(motivation)
        setBulkDeviationItems(items =>
          items.filter(item => outcome.failedUniqueIds.includes(item.uniqueId)),
        )
        setShowBulkDeviationModal(false)
      } catch {
        // The workflow exposes the failure through its observable state.
      }
    },
    [editorWorkflow],
  )

  const getName = (opt: { nameSv: string; nameEn: string }) =>
    locale === 'sv' ? opt.nameSv : opt.nameEn

  // Filter right panel rows to exclude already-added items
  const rightRows = useMemo(
    () => availableRows.filter(r => !specificationItemIds.has(r.id)),
    [availableRows, specificationItemIds],
  )

  const filteredSpecificationItems = specificationItems
  const leftExpandedId =
    specificationItems.find(item => item.itemRef === leftExpandedItemRef)?.id ??
    null
  const visibleSpecificationItemRefs = useMemo(
    () =>
      new Set(
        filteredSpecificationItems
          .map(item => item.itemRef)
          .filter((itemRef): itemRef is string => Boolean(itemRef)),
      ),
    [filteredSpecificationItems],
  )
  const hiddenSelectedSpecificationItems = useMemo(
    () =>
      selectedSpecificationItems.filter(
        item => item.itemRef && !visibleSpecificationItemRefs.has(item.itemRef),
      ),
    [selectedSpecificationItems, visibleSpecificationItemRefs],
  )
  const selectionActionLimitExceeded =
    leftSelectedItemRefs.size > SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT
  const selectionActionLimitExcess = Math.max(
    0,
    leftSelectedItemRefs.size - SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT,
  )
  const selectionActionLimitWarning = selectionActionLimitExceeded
    ? t('selectionActionLimitExceeded', {
        excess: selectionActionLimitExcess,
        hidden: hiddenSelectedSpecificationItems.length,
        limit: SPECIFICATION_ITEM_SELECTION_ACTION_LIMIT,
        total: leftSelectedItemRefs.size,
      })
    : null
  const selectedRemovalReason =
    selectionActionLimitWarning ??
    (bulkActionResolving || bulkActionSaving ? tc('loading') : null) ??
    (selectedSpecificationItems.some(item => item.hasPendingDeviation)
      ? ta('pendingDeviationWarning')
      : null) ??
    (selectedSpecificationItems.some(item => item.hasApprovedDeviation) &&
    !agreementContext?.canDecide
      ? ta('responsibleEndingRequired')
      : null) ??
    (selectedSpecificationItems.some(
      item =>
        item.specificationItemStatusId !== DEFAULT_SPECIFICATION_ITEM_STATUS_ID,
    )
      ? ta('removalSelectionRequiresIncluded')
      : null)
  const deselectHiddenSpecificationItems = useCallback(() => {
    const hiddenRefs = new Set(
      hiddenSelectedSpecificationItems
        .map(item => item.itemRef)
        .filter((itemRef): itemRef is string => Boolean(itemRef)),
    )
    editorWorkflow.actions.deselectItemRefs(hiddenRefs)
  }, [editorWorkflow, hiddenSelectedSpecificationItems])
  const traceabilityQueryParams = useMemo(() => {
    const params = buildRequirementListParams({
      filters: leftFilters,
      locale,
      sort: leftSort,
    })
    if (agreementContext?.selectedAgreement)
      params.set('agreementId', String(agreementContext.selectedAgreement.id))
    return params.toString()
  }, [agreementContext?.selectedAgreement, leftFilters, leftSort, locale])
  const hasTraceabilityReportActions = filteredSpecificationItems.length > 0

  const specificationReportProfile = useMemo(
    () =>
      getSpecificationReportProfileForLifecycleStatus(
        spec?.specificationLifecycleStatusId,
      ),
    [spec?.specificationLifecycleStatusId],
  )
  const showProcurementCsv = canExportProcurementCsvForLifecycleStatus(
    spec?.specificationLifecycleStatusId,
  )

  const reportProfileLabel = useCallback(
    (profile: SpecificationReportProfile) => {
      if (profile === 'procurement') return t('reportProfiles.procurement')
      if (profile === 'management') return t('reportProfiles.management')
      return t('reportProfiles.progress')
    },
    [t],
  )

  const exportProfileLabel = useCallback(
    (profile: SpecificationCsvProfile) => {
      if (profile === 'procurement') return t('exportProfiles.procurement')
      return t('exportProfiles.full')
    },
    [t],
  )

  const handleExportCsv = useCallback(
    (
      profile: SpecificationCsvProfile,
      restoreFocusTo?: HTMLButtonElement | null,
    ) => {
      if (!spec) return
      const label = exportProfileLabel(profile)
      void generatedOutputDownload.download({
        fallbackFilename: `${label} ${spec.name} ${spec.specificationCode}.csv`,
        output: 'csv',
        restoreFocusTo,
        url: `/api/requirements-specifications/${encodeURIComponent(
          specificationId,
        )}/exports?profile=${encodeURIComponent(
          profile,
        )}&locale=${encodeURIComponent(locale)}${agreementContext?.selectedAgreement ? `&agreementId=${agreementContext.selectedAgreement.id}` : ''}`,
      })
    },
    [
      exportProfileLabel,
      generatedOutputDownload,
      agreementContext?.selectedAgreement,
      locale,
      spec,
      specificationId,
    ],
  )

  const handleDownloadPdf = useCallback(
    (
      profile: SpecificationReportProfile,
      restoreFocusTo?: HTMLButtonElement | null,
    ) => {
      if (!spec) return
      const label = reportProfileLabel(profile)
      void generatedOutputDownload.download({
        fallbackFilename: `${label} ${spec.name} ${spec.specificationCode}.pdf`,
        restoreFocusTo,
        url: `/${locale}/specifications/${encodeURIComponent(
          specificationPathId,
        )}/reports/pdf/${profile}${agreementContext?.selectedAgreement ? `?agreementId=${agreementContext.selectedAgreement.id}` : ''}`,
      })
    },
    [
      generatedOutputDownload,
      agreementContext?.selectedAgreement,
      locale,
      reportProfileLabel,
      specificationPathId,
      spec,
    ],
  )

  const handleDownloadTraceabilityPdf = useCallback(
    (restoreFocusTo?: HTMLButtonElement | null) => {
      if (!spec || !hasTraceabilityReportActions) return
      const label = t('reportProfiles.traceability')
      void generatedOutputDownload.download({
        fallbackFilename: `${label} ${spec.name} ${spec.specificationCode}.pdf`,
        restoreFocusTo,
        url: `/${locale}/specifications/${encodeURIComponent(
          specificationPathId,
        )}/reports/pdf/traceability?${traceabilityQueryParams}`,
      })
    },
    [
      generatedOutputDownload,
      hasTraceabilityReportActions,
      locale,
      specificationPathId,
      spec,
      t,
      traceabilityQueryParams,
    ],
  )

  const specName = spec ? spec.name : '…'
  const canMutateSpecification =
    permissions.canEditContent === true ||
    permissions.canManageAssignments === true
  const canOpenAiLocalRequirements =
    canChangeContent &&
    permissions.canUseAi === true &&
    initialData.aiGenerationAvailability.effectiveRequirementGenerationEnabled
  const aiLocalRequirementsDisabledTooltip = !initialData
    .aiGenerationAvailability.effectiveRequirementGenerationEnabled
    ? initialData.aiGenerationAvailability.disabledByEnvironment
      ? t('aiGenerateDisabledByEnvironment')
      : t('aiGenerateDisabledByAdmin')
    : undefined

  const handleOpenAiLocalRequirements = useCallback(
    (returnFocusTarget?: HTMLButtonElement | null) => {
      if (!canOpenAiLocalRequirements) return
      aiReturnFocusTargetRef.current = returnFocusTarget ?? null
      setShowAiLocalRequirementsModal(true)
    },
    [canOpenAiLocalRequirements],
  )

  const handleOpenImportLocalRequirements = useCallback(
    (returnFocusTarget?: HTMLButtonElement | null) => {
      if (!canChangeContent) return
      importReturnFocusTargetRef.current = returnFocusTarget ?? null
      setShowImportLocalRequirementsModal(true)
    },
    [canChangeContent],
  )

  const buildMoreActionMenuItems = ({
    includeAddActions,
    includeOutputActions,
  }: {
    includeAddActions: boolean
    includeOutputActions: boolean
  }): FloatingActionMenuItem[] => {
    const addActions: FloatingActionMenuItem[] = includeAddActions
      ? [
          {
            developerModeValue: 'ai-assisted authoring',
            disabled: !canOpenAiLocalRequirements,
            icon: <Sparkles aria-hidden="true" className="h-4 w-4" />,
            id: 'ai-assist-local',
            label: t('aiGenerate'),
            onClick: handleOpenAiLocalRequirements,
            tooltip: aiLocalRequirementsDisabledTooltip ?? t('aiGenerate'),
            ...(aiLocalRequirementsDisabledTooltip
              ? { description: aiLocalRequirementsDisabledTooltip }
              : {}),
          },
          {
            developerModeValue: 'import local requirements',
            icon: <Upload aria-hidden="true" className="h-4 w-4" />,
            id: 'import-local',
            label: t('importLocalRequirements'),
            onClick: handleOpenImportLocalRequirements,
          },
        ]
      : []
    const reportActions: FloatingActionMenuItem[] = includeOutputActions
      ? [
          ...(specificationReportProfile
            ? [
                {
                  developerModeValue: 'report',
                  icon: <Printer aria-hidden="true" className="h-4 w-4" />,
                  id: `pdf-${specificationReportProfile}`,
                  label: t('downloadProfileReportPdf', {
                    report: reportProfileLabel(specificationReportProfile),
                  }),
                  disabled: generatedOutputDownload.downloading,
                  onClick: returnFocusTarget =>
                    void handleDownloadPdf(
                      specificationReportProfile,
                      returnFocusTarget,
                    ),
                } satisfies FloatingActionMenuItem,
              ]
            : []),
          ...(hasTraceabilityReportActions
            ? [
                {
                  developerModeValue: 'report',
                  icon: <Printer aria-hidden="true" className="h-4 w-4" />,
                  id: 'pdf-traceability',
                  label: t('downloadProfileReportPdf', {
                    report: t('reportProfiles.traceability'),
                  }),
                  disabled: generatedOutputDownload.downloading,
                  onClick: returnFocusTarget =>
                    void handleDownloadTraceabilityPdf(returnFocusTarget),
                } satisfies FloatingActionMenuItem,
              ]
            : []),
        ]
      : []
    const exportActions: FloatingActionMenuItem[] = includeOutputActions
      ? [
          ...(showProcurementCsv
            ? [
                {
                  developerModeValue: 'export',
                  icon: <Download aria-hidden="true" className="h-4 w-4" />,
                  id: 'export-procurement',
                  label: exportProfileLabel('procurement'),
                  disabled: generatedOutputDownload.downloading,
                  onClick: returnFocusTarget =>
                    void handleExportCsv('procurement', returnFocusTarget),
                } satisfies FloatingActionMenuItem,
              ]
            : []),
          {
            developerModeValue: 'export',
            icon: <Download aria-hidden="true" className="h-4 w-4" />,
            id: 'export-full',
            label: exportProfileLabel('full'),
            disabled: generatedOutputDownload.downloading,
            onClick: returnFocusTarget =>
              void handleExportCsv('full', returnFocusTarget),
          },
        ]
      : []

    return groupedFloatingActionMenuItems([
      { id: 'add-actions', items: addActions },
      { id: 'report-actions', items: reportActions },
      { id: 'export-actions', items: exportActions },
    ])
  }

  const localName = (obj: { nameSv: string; nameEn: string } | null) =>
    obj ? (locale === 'sv' ? obj.nameSv : obj.nameEn) : null

  const addModalRef = useRef<HTMLDivElement>(null)
  const localModalRef = useRef<HTMLDivElement>(null)
  const needsModalRef = useRef<HTMLDivElement>(null)
  const { handleKeyDown: handleAddKeyDown } = useModalFocus({
    modalRef: addModalRef,
    open: showAddModal,
    closeDisabled: addModalLoading,
    onClose: closeAddModal,
  })
  const { handleKeyDown: handleLocalKeyDown } = useModalFocus({
    modalRef: localModalRef,
    open: showCreateLocalRequirementModal,
    onClose: () => void closeCreateLocalRequirementModal(),
  })
  const { handleKeyDown: handleNeedsKeyDown } = useModalFocus({
    modalRef: needsModalRef,
    open: !!needsReferenceForm,
    closeDisabled: needsReferenceSaving,
    onClose: () => void closeNeedsReferenceForm(),
  })

  // Add modal portal (issue 5)
  const addModal =
    showAddModal && typeof window !== 'undefined'
      ? createPortal(
          <div
            aria-label={t('addingCount', { count: pendingAddIds.length })}
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
            onKeyDown={handleAddKeyDown}
            ref={addModalRef}
            role="dialog"
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white dark:bg-secondary-900 shadow-2xl p-6 space-y-4"
              onKeyDown={handleAddKeyDown}
              role="document"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-secondary-900 dark:text-secondary-100">
                  {t('addingCount', { count: pendingAddIds.length })}
                </h2>
                <button
                  aria-label={tc('close')}
                  className="p-1.5 rounded-lg hover:bg-secondary-100 dark:hover:bg-secondary-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={addModalLoading}
                  onClick={closeAddModal}
                  type="button"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
              <div>
                <div className="mb-1 flex items-center gap-1.5">
                  <label
                    className="block text-sm font-medium text-secondary-700 dark:text-secondary-300"
                    htmlFor="add-needs-ref"
                  >
                    {t('addNeedsRef')}
                  </label>
                  {helpButton('add-needs-ref', t('addNeedsRef'), {
                    disabled: addModalLoading,
                  })}
                </div>
                {helpPanel('addNeedsRefHelp', 'add-needs-ref')}
                <select
                  className="w-full rounded-xl border bg-white dark:bg-secondary-800/50 py-2.5 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400/50 focus:border-primary-500 transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={addModalLoading}
                  id="add-needs-ref"
                  onChange={e => {
                    const v = e.target.value
                    if (v === 'none') {
                      setAddNeedsRefMode('none')
                      setAddNeedsRefId('')
                    } else if (v === 'new') {
                      setAddNeedsRefMode('new')
                      setAddNeedsRefId('')
                    } else {
                      setAddNeedsRefMode('existing')
                      setAddNeedsRefId(Number(v))
                    }
                  }}
                  value={
                    addNeedsRefMode === 'existing'
                      ? String(addNeedsRefId)
                      : addNeedsRefMode
                  }
                >
                  <option value="none">{t('noNeedsRef')}</option>
                  <option value="new">{t('newNeedsRef')}</option>
                  {availableNeedsRefs.map(ref => (
                    <option key={ref.id} value={String(ref.id)}>
                      {ref.text}
                    </option>
                  ))}
                </select>
                {addNeedsRefMode === 'new' && (
                  <>
                    <div className="mt-2 mb-1 flex items-center gap-1.5">
                      <label
                        className="block text-sm font-medium text-secondary-700 dark:text-secondary-300"
                        htmlFor="add-needs-ref-text"
                      >
                        {t('addNeedsRefTextLabel')}
                      </label>
                      {helpButton(
                        'add-needs-ref-text',
                        t('addNeedsRefTextLabel'),
                        { disabled: addModalLoading },
                      )}
                    </div>
                    {helpPanel('addNeedsRefTextHelp', 'add-needs-ref-text')}
                    <textarea
                      className="w-full rounded-xl border bg-white dark:bg-secondary-800/50 py-2.5 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400/50 focus:border-primary-500 transition-all duration-200 resize-none disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={addModalLoading}
                      id="add-needs-ref-text"
                      onChange={e => setAddNeedsRefText(e.target.value)}
                      placeholder={t('addNeedsRefPlaceholder')}
                      rows={3}
                      value={addNeedsRefText}
                    />
                    <div className="mt-2 mb-1 flex items-center gap-1.5">
                      <label
                        className="block text-sm font-medium text-secondary-700 dark:text-secondary-300"
                        htmlFor="add-needs-ref-description"
                      >
                        {t('needsReferenceDescription')}
                      </label>
                      {helpButton(
                        'add-needs-ref-description',
                        t('needsReferenceDescription'),
                        { disabled: addModalLoading },
                      )}
                    </div>
                    {helpPanel(
                      'needsReferenceDescriptionHelp',
                      'add-needs-ref-description',
                    )}
                    <textarea
                      className="w-full rounded-xl border bg-white dark:bg-secondary-800/50 py-2.5 px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-400/50 focus:border-primary-500 transition-all duration-200 resize-none disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={addModalLoading}
                      id="add-needs-ref-description"
                      onChange={e => setAddNeedsRefDescription(e.target.value)}
                      placeholder={t('needsReferenceDescriptionPlaceholder')}
                      rows={3}
                      value={addNeedsRefDescription}
                    />
                  </>
                )}
              </div>
              {addModalError ? (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                  role="alert"
                >
                  {addModalError}
                </p>
              ) : null}
              <div className="flex gap-3 pt-1">
                <button
                  className="btn-primary"
                  disabled={addModalLoading}
                  onClick={() => void handleConfirmAdd()}
                  type="button"
                >
                  {addModalLoading ? tc('loading') : t('confirmAdd')}
                </button>
                <button
                  className="px-4 py-2.5 rounded-xl border text-sm min-h-11 focus-visible:ring-2 focus-visible:ring-primary-400/50 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={addModalLoading}
                  onClick={closeAddModal}
                  type="button"
                >
                  {addModalLoading ? tc('loading') : tc('cancel')}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null

  const createLocalRequirementModal =
    showCreateLocalRequirementModal && typeof window !== 'undefined'
      ? createPortal(
          <div
            aria-labelledby="create-local-requirement-title"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            onKeyDown={handleLocalKeyDown}
            ref={localModalRef}
            role="dialog"
          >
            <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <div
              className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-secondary-900"
              role="document"
            >
              <div className="mb-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">
                    {t('itemsInSpecification')}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-secondary-900 dark:text-secondary-100">
                    <span id="create-local-requirement-title">
                      {t('newLocalRequirement')}
                    </span>
                  </h2>
                </div>
                <button
                  aria-label={tc('close')}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg p-1.5 transition-colors hover:bg-secondary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:hover:bg-secondary-800"
                  onClick={event =>
                    void closeCreateLocalRequirementModal(event.currentTarget)
                  }
                  type="button"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              <SpecificationLocalRequirementForm
                needsReferencesResource={needsReferencesResource}
                onCancel={() => {
                  setCreateLocalRequirementFormDirty(false)
                  setShowCreateLocalRequirementModal(false)
                }}
                onDirtyChange={setCreateLocalRequirementFormDirty}
                onSubmit={handleCreateLocalRequirement}
                submitLabel={tc('save')}
              />
            </div>
          </div>,
          document.body,
        )
      : null

  const needsReferenceFormModal =
    typeof window !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {needsReferenceForm ? (
              <motion.div
                aria-labelledby="needs-reference-form-title"
                aria-modal="true"
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
                key="needs-reference-form-backdrop"
                onKeyDown={handleNeedsKeyDown}
                ref={needsModalRef}
                role="dialog"
                {...fadeMotion(shouldReduceMotion)}
              >
                <div className="absolute inset-0" />
                <motion.div
                  className="relative w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-secondary-900"
                  role="document"
                  {...dialogPanelMotion(shouldReduceMotion)}
                >
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700 dark:text-amber-300">
                        {t('needsReferences')}
                      </p>
                      <h2 className="mt-1 text-lg font-semibold text-secondary-900 dark:text-secondary-100">
                        <span id="needs-reference-form-title">
                          {needsReferenceForm.id == null
                            ? t('newNeedsReference')
                            : t('editNeedsReference')}
                        </span>
                      </h2>
                    </div>
                    <button
                      aria-label={tc('close')}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors hover:bg-secondary-100 dark:hover:bg-secondary-800"
                      disabled={needsReferenceSaving}
                      onClick={event =>
                        void closeNeedsReferenceForm(event.currentTarget)
                      }
                      type="button"
                    >
                      <X aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <div className="mb-1 flex items-center gap-1.5">
                        <label
                          className="block text-sm font-medium text-secondary-700 dark:text-secondary-300"
                          htmlFor="needs-reference-text"
                        >
                          {t('needsReference')}
                        </label>
                        {helpButton(
                          'needs-reference-text',
                          t('needsReference'),
                          {
                            disabled: needsReferenceSaving,
                          },
                        )}
                      </div>
                      {helpPanel('needsReferenceHelp', 'needs-reference-text')}
                      <input
                        className="w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm transition-all focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-400/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-secondary-800/50"
                        disabled={needsReferenceSaving}
                        id="needs-reference-text"
                        onChange={event =>
                          setNeedsReferenceForm(current =>
                            current
                              ? { ...current, text: event.target.value }
                              : current,
                          )
                        }
                        value={needsReferenceForm.text}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center gap-1.5">
                        <label
                          className="block text-sm font-medium text-secondary-700 dark:text-secondary-300"
                          htmlFor="needs-reference-description"
                        >
                          {t('needsReferenceDescription')}
                        </label>
                        {helpButton(
                          'needs-reference-description',
                          t('needsReferenceDescription'),
                          { disabled: needsReferenceSaving },
                        )}
                      </div>
                      {helpPanel(
                        'needsReferenceDescriptionHelp',
                        'needs-reference-description',
                      )}
                      <textarea
                        className="w-full resize-none rounded-xl border bg-white px-3.5 py-2.5 text-sm transition-all focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-400/50 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-secondary-800/50"
                        disabled={needsReferenceSaving}
                        id="needs-reference-description"
                        onChange={event =>
                          setNeedsReferenceForm(current =>
                            current
                              ? { ...current, description: event.target.value }
                              : current,
                          )
                        }
                        placeholder={t('needsReferenceDescriptionPlaceholder')}
                        rows={4}
                        value={needsReferenceForm.description}
                      />
                    </div>
                    {needsReferenceError ? (
                      <p
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                        role="alert"
                      >
                        {needsReferenceError}
                      </p>
                    ) : null}
                    <div className="flex gap-3 pt-1">
                      <DirtyStateButton
                        className="btn-primary"
                        dirty={needsReferenceFormDirty}
                        disabled={
                          !canChangeContent ||
                          needsReferenceSaving ||
                          !needsReferenceForm.text.trim()
                        }
                        onClick={() => void handleSaveNeedsReference()}
                        type="button"
                      >
                        {needsReferenceSaving ? tc('saving') : tc('save')}
                      </DirtyStateButton>
                      <button
                        className="min-h-11 rounded-xl border px-4 py-2.5 text-sm transition-colors hover:bg-secondary-50 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-secondary-800"
                        disabled={needsReferenceSaving}
                        onClick={event =>
                          void closeNeedsReferenceForm(event.currentTarget)
                        }
                        type="button"
                      >
                        {tc('cancel')}
                      </button>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )
      : null

  if (loading) {
    return (
      <div className="flex min-h-80 flex-col items-center justify-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-600 dark:border-primary-700 dark:border-t-primary-400" />
        <p className="text-secondary-600 dark:text-secondary-400">
          {tc('loading')}
        </p>
      </div>
    )
  }

  if (!spec) {
    return (
      <div className="section-padding px-4 sm:px-6 lg:px-8">
        <div className="container-custom">
          {loadWarning ? (
            <p
              className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              role="status"
            >
              {loadWarning}
            </p>
          ) : null}
          <p className="text-secondary-600 dark:text-secondary-400">
            {t('specificationNotFound')}
          </p>
          <Link
            className="text-primary-700 dark:text-primary-300 hover:underline mt-4 inline-block"
            href="/specifications"
          >
            ← {t('backToSpecifications')}
          </Link>
        </div>
      </div>
    )
  }

  const desktopSplitPanelCardClassName =
    'bg-white/80 dark:bg-secondary-900/60 backdrop-blur-sm rounded-2xl border shadow-sm xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:[overflow-anchor:none]'
  const specificationDetailStickyTopOffsetClassName = 'top-0'
  const specificationDetailPagePaddingClassName =
    'px-4 pb-8 pt-6 sm:px-6 sm:pb-10 sm:pt-7 lg:px-8 lg:pt-8 xl:pb-2'
  const splitPanelHeaderClassName = `sticky ${specificationDetailStickyTopOffsetClassName} z-20 rounded-t-2xl`
  const specificationDetailPageShellClassName = `${specificationDetailPagePaddingClassName} xl:flex xl:h-[calc(100dvh-41px)] xl:flex-col xl:overflow-hidden`
  const specificationDetailContainerClassName =
    'container-custom max-w-none xl:flex xl:min-h-0 xl:w-full xl:flex-1 xl:flex-col'
  const responsibleDisplayName = formatActorDisplayNameForLocale(
    spec.responsibleDisplayName,
    locale,
  )
  const openNeedsReferenceForm = () => {
    if (!canManageNeedsReferences) return
    setNeedsReferenceError(null)
    const nextForm = {
      description: '',
      id: null,
      text: '',
    }
    setNeedsReferenceForm(nextForm)
    setNeedsReferenceFormBaseline(needsReferenceFormSignature(nextForm))
  }
  const splitPanelTabsClassName =
    'inline-flex max-w-full min-w-0 gap-0.5 overflow-x-auto'
  const splitPanelTabClassName = (active: boolean) =>
    `relative inline-flex min-h-7.5 min-w-0 shrink-0 items-center gap-2 rounded border-b-2 px-2.5 py-0.75 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500 sm:text-base ${
      active
        ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-950 dark:text-primary-200'
        : 'border-transparent text-secondary-700 hover:bg-secondary-100 dark:text-secondary-300 dark:hover:bg-secondary-800'
    }`
  const leftPanelActionPillClassName =
    'inline-flex h-11 w-11 items-center justify-center rounded-full border border-primary-600/80 bg-primary-700 text-white shadow-[0_10px_30px_-18px_rgba(15,23,42,0.45)] backdrop-blur-md transition-all hover:-translate-y-px hover:border-primary-700 hover:bg-primary-800 hover:shadow-[0_14px_36px_-20px_rgba(67,56,202,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400/50 focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:border-primary-500/80 dark:bg-primary-600 dark:hover:border-primary-400 dark:hover:bg-primary-700 dark:focus-visible:ring-offset-secondary-950'
  const renderEmptySpecificationActions = () => {
    const moreActionMenuItems = buildMoreActionMenuItems({
      includeAddActions: canChangeContent,
      includeOutputActions: false,
    })
    const actions: FloatingActionItem[] = [
      ...(canChangeContent
        ? [
            {
              ariaLabel: t('newLocalRequirement'),
              developerModeContext: 'requirements specification detail',
              developerModeValue: 'new local requirement',
              icon: <Plus aria-hidden="true" className="h-4 w-4" />,
              id: 'create-local',
              onClick: () => void handleOpenCreateLocalRequirementModal(),
              tooltip: t('newLocalRequirement'),
              variant: 'primary' as const,
            },
          ]
        : []),
      ...(moreActionMenuItems.length > 0
        ? [
            {
              ariaLabel: tc('moreActions'),
              developerModeContext: 'requirements specification detail',
              developerModeValue: 'more actions',
              icon: <Ellipsis aria-hidden="true" className="h-4 w-4" />,
              id: 'more-actions',
              menuItems: moreActionMenuItems,
              tooltip: tc('moreActions'),
            },
          ]
        : []),
    ]

    if (actions.length === 0) return null

    return (
      <div className="flex shrink-0 items-center gap-2">
        {actions.map(action => (
          <FloatingActionPill action={action} key={action.id} />
        ))}
      </div>
    )
  }
  const renderLeftPanelTabs = () => (
    <div
      className="flex min-w-0 max-w-full flex-1 items-center gap-2"
      {...devMarker({
        name: 'panel header',
        context: 'requirements specification detail',
        value: 'left panel',
      })}
    >
      <SpecificationPanelToggle />
      <div
        aria-label={t('leftPanelTabs')}
        {...devMarker({
          name: 'tab group',
          context: 'requirements specification detail',
          value: 'left panel tabs',
        })}
        className={splitPanelTabsClassName}
        role="tablist"
      >
        <button
          aria-selected={leftTab === 'items'}
          className={splitPanelTabClassName(leftTab === 'items')}
          onClick={() => handleLeftTabChange('items')}
          role="tab"
          type="button"
        >
          <span className="truncate">{t('itemsInSpecification')}</span>
        </button>
        <button
          aria-selected={leftTab === 'needs-references'}
          className={splitPanelTabClassName(leftTab === 'needs-references')}
          onClick={() => handleLeftTabChange('needs-references')}
          role="tab"
          type="button"
        >
          <span className="truncate">{t('needsReferences')}</span>
          <span className="text-xs opacity-80">
            {availableNeedsRefs.length}
          </span>
        </button>
        <button
          aria-selected={leftTab === 'rfi'}
          className={splitPanelTabClassName(leftTab === 'rfi')}
          onClick={() => handleLeftTabChange('rfi')}
          role="tab"
          type="button"
        >
          <span className="truncate">{t('rfiList')}</span>
        </button>
      </div>
    </div>
  )
  const renderRightPanelTabs = () => (
    <div
      className="flex min-w-0 max-w-full flex-1 items-center gap-2"
      {...devMarker({
        name: 'panel header',
        context: 'requirements specification detail',
        value: 'right panel',
      })}
    >
      <SpecificationPanelToggle />
      <div
        aria-label={t('rightPanelTabs')}
        {...devMarker({
          name: 'tab group',
          context: 'requirements specification detail',
          value: 'right panel tabs',
        })}
        className={splitPanelTabsClassName}
        role="tablist"
      >
        <button
          aria-controls="right-panel-available"
          aria-selected={rightPanelTab === 'available'}
          className={splitPanelTabClassName(rightPanelTab === 'available')}
          id="right-panel-tab-available"
          onClick={() => setRightPanelTab('available')}
          role="tab"
          type="button"
        >
          <span className="truncate">{t('availableRequirements')}</span>
        </button>
        <button
          aria-controls="right-panel-questions"
          aria-selected={rightPanelTab === 'questions'}
          className={splitPanelTabClassName(rightPanelTab === 'questions')}
          id="right-panel-tab-questions"
          onClick={() => setRightPanelTab('questions')}
          role="tab"
          type="button"
        >
          <span className="truncate">{t('requirementSelectionQuestions')}</span>
        </button>
      </div>
    </div>
  )
  const leftPanelMoreActionMenuItems = buildMoreActionMenuItems({
    includeAddActions: canChangeContent,
    includeOutputActions: specificationItems.length > 0,
  })

  return (
    <>
      <div
        className={specificationDetailPageShellClassName}
        data-specification-detail-page-shell="true"
      >
        <div className={specificationDetailContainerClassName}>
          {loadWarning ? (
            <p
              className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              role="status"
            >
              {loadWarning}
            </p>
          ) : null}
          {!canMutateSpecification ? (
            <p
              className="mb-4 rounded-xl border border-secondary-200 bg-secondary-50 px-4 py-3 text-sm text-secondary-700 dark:border-secondary-800 dark:bg-secondary-900/60 dark:text-secondary-200"
              role="status"
            >
              {t('readOnlyNotice')}
            </p>
          ) : null}
          {/* Header */}
          <div className="mb-5">
            <div
              className={
                headerExpanded
                  ? 'min-w-0'
                  : 'grid min-w-0 grid-cols-1 items-start gap-3 sm:grid-cols-[minmax(0,1fr)_fit-content(25rem)] sm:gap-6'
              }
              data-specification-detail-header-summary="true"
            >
              <div className="min-w-0">
                <div
                  className="flex items-start gap-3"
                  data-specification-detail-title-row="true"
                >
                  <h1
                    className="min-w-0 text-xl font-bold wrap-anywhere text-secondary-900 dark:text-secondary-100"
                    {...devMarker({
                      context: 'requirements specification detail',
                      name: 'heading',
                      value: 'specification name',
                    })}
                  >
                    {specName}
                  </h1>
                  <button
                    aria-controls="specification-header-metadata specification-header-description"
                    aria-expanded={headerExpanded}
                    aria-label={t(
                      headerExpanded ? 'collapseHeader' : 'expandHeader',
                    )}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-secondary-200 bg-white/80 text-secondary-700 hover:bg-secondary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:border-secondary-700 dark:bg-secondary-900/70 dark:text-secondary-200 dark:hover:bg-secondary-800"
                    onClick={() => setHeaderExpanded(expanded => !expanded)}
                    type="button"
                    {...devMarker({
                      context: 'requirements specification detail',
                      name: 'disclosure',
                      value: 'header metadata',
                    })}
                  >
                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 ${headerExpanded ? 'rotate-180' : ''}`}
                    />
                  </button>
                  {canMutateSpecification ? (
                    <button
                      aria-expanded={showEditSpecificationForm}
                      aria-haspopup="dialog"
                      aria-label={t('editSpecification')}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-secondary-200 bg-white/80 text-secondary-700 shadow-sm transition-colors hover:bg-secondary-50 focus-visible:ring-2 focus-visible:ring-primary-400/50 focus-visible:ring-offset-2 dark:border-secondary-700 dark:bg-secondary-900/70 dark:text-secondary-200 dark:hover:bg-secondary-800"
                      {...devMarker({
                        context: 'requirements specification detail',
                        name: 'detail action',
                        priority: 350,
                        value: 'edit specification',
                      })}
                      onClick={() => setShowEditSpecificationForm(true)}
                      title={t('editSpecification')}
                      type="button"
                    >
                      <Pencil aria-hidden="true" className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
                <div id="specification-header-description">
                  <AnimatePresence initial={false}>
                    {headerExpanded && spec.businessNeedsReference && (
                      <motion.p
                        {...collapsiblePanelMotion(shouldReduceMotion)}
                        className="mt-2 overflow-hidden text-sm leading-6 text-secondary-700 wrap-anywhere dark:text-secondary-200"
                      >
                        {spec.businessNeedsReference}
                      </motion.p>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              <dl
                className={
                  headerExpanded
                    ? 'mt-4 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5'
                    : 'grid w-fit min-w-0 max-w-full gap-0.5 rounded-xl border border-secondary-200/70 bg-white/50 px-3 py-2 sm:-mt-4 sm:justify-self-end dark:border-secondary-700/70 dark:bg-secondary-900/40'
                }
                data-specification-detail-header-metadata="true"
                id="specification-header-metadata"
                {...devMarker({
                  context: 'requirements specification detail',
                  name: 'metadata summary',
                  value: headerExpanded
                    ? 'expanded header'
                    : 'collapsed header',
                })}
              >
                <SpecificationAgreementBox
                  compact={!headerExpanded}
                  itemRefs={leftExpandedItemRef ?? ''}
                  onContextChange={(view, refreshItems) => {
                    const stateChanged =
                      agreementContext !== null &&
                      agreementContext.selectedAgreement?.id ===
                        view.selectedAgreement?.id &&
                      agreementContext.selectedAgreement?.state !==
                        view.selectedAgreement?.state
                    setAgreementContext(view)
                    if (refreshItems || stateChanged)
                      void fetchSpecificationItems()
                  }}
                  ref={agreementRef}
                  refreshKey={agreementRefreshKey}
                  specificationId={specificationId}
                />
                <AnimatePresence initial={false}>
                  {headerExpanded && spec.governanceObjectType && (
                    <motion.div
                      key="governance"
                      {...fadeMotion(shouldReduceMotion)}
                      className="min-w-0 rounded-xl border border-secondary-200/70 bg-white/50 px-3 py-2.5 backdrop-blur-sm dark:border-secondary-700/70 dark:bg-secondary-900/40"
                    >
                      <dt className="text-xs font-semibold text-secondary-500 dark:text-secondary-400">
                        {t('governanceObjectType')}
                      </dt>
                      <dd className="mt-1 text-sm font-medium leading-5 text-secondary-800 wrap-break-word dark:text-secondary-100">
                        {localName(spec.governanceObjectType)}
                      </dd>
                    </motion.div>
                  )}
                  {headerExpanded && responsibleDisplayName && (
                    <motion.div
                      key="responsible"
                      {...fadeMotion(shouldReduceMotion)}
                      className="min-w-0 rounded-xl border border-secondary-200/70 bg-white/50 px-3 py-2.5 backdrop-blur-sm dark:border-secondary-700/70 dark:bg-secondary-900/40"
                    >
                      <dt className="text-xs font-semibold text-secondary-500 dark:text-secondary-400">
                        {t('responsible')}
                      </dt>
                      <dd className="mt-1 text-sm font-medium leading-5 text-secondary-800 wrap-break-word dark:text-secondary-100">
                        {responsibleDisplayName}
                      </dd>
                      {spec.responsibleHsaId ? (
                        <dd className="mt-0.5 font-mono text-xs leading-5 text-secondary-500 wrap-break-word dark:text-secondary-400">
                          {spec.responsibleHsaId}
                        </dd>
                      ) : null}
                    </motion.div>
                  )}
                  {headerExpanded && spec.implementationType && (
                    <motion.div
                      key="implementation"
                      {...fadeMotion(shouldReduceMotion)}
                      className="min-w-0 rounded-xl border border-secondary-200/70 bg-white/50 px-3 py-2.5 backdrop-blur-sm dark:border-secondary-700/70 dark:bg-secondary-900/40"
                    >
                      <dt className="text-xs font-semibold text-secondary-500 dark:text-secondary-400">
                        {t('implementationType')}
                      </dt>
                      <dd className="mt-1 text-sm font-medium leading-5 text-secondary-800 wrap-break-word dark:text-secondary-100">
                        {localName(spec.implementationType)}
                      </dd>
                    </motion.div>
                  )}
                </AnimatePresence>
                {spec.lifecycleStatus && (
                  <div
                    className={
                      headerExpanded
                        ? 'min-w-0 rounded-xl border border-secondary-200/70 bg-white/50 px-3 py-2.5 dark:border-secondary-700/70 dark:bg-secondary-900/40'
                        : 'order-first flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-sm'
                    }
                  >
                    <dt
                      className={
                        headerExpanded
                          ? 'text-xs font-semibold text-secondary-500 dark:text-secondary-400'
                          : 'text-secondary-500 dark:text-secondary-400'
                      }
                    >
                      {t(
                        headerExpanded
                          ? 'lifecycleStatus'
                          : 'lifecycleStatusShort',
                      )}
                      {!headerExpanded && ':'}
                    </dt>
                    <dd
                      className={`${headerExpanded ? 'mt-1 font-medium' : 'font-semibold'} min-w-0 text-sm leading-5 text-secondary-800 wrap-anywhere dark:text-secondary-100`}
                    >
                      {localName(spec.lifecycleStatus)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* Split panel */}
          <SpecificationPanels
            initialHasItems={
              initialData.errors.some(
                error =>
                  error.key ===
                  SPECIFICATION_PRELOAD_ERROR_KEYS.specificationItems,
              )
                ? null
                : initialData.specificationItems.items.length > 0
            }
            key={specificationId}
            leftLabel={
              leftTab === 'items'
                ? t('itemsInSpecification')
                : t('panelWithTab', {
                    panel: t('itemsInSpecification'),
                    tab: t(
                      leftTab === 'rfi' ? 'rfiPanelTab' : 'needsReferences',
                    ),
                  })
            }
            rightLabel={
              rightPanelTab === 'available'
                ? t('libraryPanel')
                : t('panelWithTab', {
                    panel: t('libraryPanel'),
                    tab: t('requirementSelectionQuestions'),
                  })
            }
            specificationId={specificationId}
          >
            {/* Left panel: Krav i underlaget / Behovsreferenser */}
            <div className="flex min-w-0 flex-col gap-3 xl:min-h-0 xl:flex-1 xl:overflow-hidden">
              {leftTab === 'needs-references' ? (
                <div
                  className={desktopSplitPanelCardClassName}
                  data-specification-detail-list-panel="needs-references"
                >
                  <RequirementsPanelHeader
                    actions={
                      canManageNeedsReferences ? (
                        <button
                          aria-label={t('newNeedsReference')}
                          className={leftPanelActionPillClassName}
                          data-compact-panel-action="true"
                          {...devMarker({
                            context: 'requirements specification detail',
                            name: 'table action',
                            priority: 350,
                            value: 'create needs reference',
                          })}
                          onClick={openNeedsReferenceForm}
                          title={t('newNeedsReference')}
                          type="button"
                        >
                          <Plus aria-hidden="true" className="h-4 w-4" />
                          <span className="sr-only">
                            {t('newNeedsReference')}
                          </span>
                        </button>
                      ) : null
                    }
                    className={splitPanelHeaderClassName}
                    title={renderLeftPanelTabs()}
                  />
                  {needsReferenceError ? (
                    <p
                      className="m-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                      role="alert"
                    >
                      {needsReferenceError}
                    </p>
                  ) : null}
                  {availableNeedsRefs.length === 0 ? (
                    <div className="p-8 text-center text-sm text-secondary-500 dark:text-secondary-400">
                      {t('noNeedsReferences')}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-secondary-200 text-sm dark:divide-secondary-700">
                        <thead className="bg-secondary-50 text-left text-xs font-semibold uppercase tracking-[0.08em] text-secondary-500 dark:bg-secondary-900 dark:text-secondary-400">
                          <tr>
                            <th className="w-11 px-3 py-2" scope="col">
                              <span className="sr-only">{tc('expand')}</span>
                            </th>
                            <th className="px-3 py-2" scope="col">
                              {t('needsReference')}
                            </th>
                            <th className="px-3 py-2" scope="col">
                              {t('needsReferenceDescription')}
                            </th>
                            <th className="px-3 py-2 text-right" scope="col">
                              {t('linkedRequirements')}
                            </th>
                            <th className="px-3 py-2 text-right" scope="col">
                              <span className="sr-only">{tc('actions')}</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-secondary-100 dark:divide-secondary-800">
                          {availableNeedsRefs.map(ref => {
                            const usage =
                              needsReferenceUsageById.get(ref.id) ?? []
                            const isExpanded =
                              expandedNeedsReferenceId === ref.id
                            const linkedCount =
                              ref.linkedItemCount ?? usage.length
                            return (
                              <Fragment key={ref.id}>
                                <tr className="align-top">
                                  <td className="px-3 py-2">
                                    <button
                                      aria-expanded={isExpanded}
                                      aria-label={t(
                                        'toggleNeedsReferenceUsage',
                                        {
                                          needsReference: ref.text,
                                        },
                                      )}
                                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-secondary-500 transition-colors hover:bg-secondary-100 hover:text-secondary-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400/50 dark:text-secondary-400 dark:hover:bg-secondary-800 dark:hover:text-secondary-100"
                                      onClick={() =>
                                        setExpandedNeedsReferenceId(current =>
                                          current === ref.id ? null : ref.id,
                                        )
                                      }
                                      type="button"
                                    >
                                      <ChevronRight
                                        aria-hidden="true"
                                        className={`h-4 w-4 transition-transform ${
                                          isExpanded ? 'rotate-90' : ''
                                        }`}
                                      />
                                    </button>
                                  </td>
                                  <td className="max-w-xs px-3 py-3 font-medium text-secondary-900 dark:text-secondary-100">
                                    {ref.text}
                                  </td>
                                  <td className="max-w-md px-3 py-3 text-secondary-600 dark:text-secondary-300">
                                    {ref.description ? (
                                      ref.description
                                    ) : (
                                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                                        <AlertTriangle
                                          aria-hidden="true"
                                          className="h-3.5 w-3.5"
                                        />
                                        {t('missingNeedsReferenceDescription')}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-right text-secondary-700 dark:text-secondary-200">
                                    {linkedCount}
                                  </td>
                                  <td className="px-3 py-2">
                                    <div className="flex justify-end gap-2">
                                      {canManageNeedsReferences ? (
                                        <button
                                          aria-label={t('editNeedsReference')}
                                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-secondary-200 text-secondary-700 transition-colors hover:bg-secondary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400/50 dark:border-secondary-700 dark:text-secondary-200 dark:hover:bg-secondary-800"
                                          onClick={() => {
                                            const nextForm = {
                                              description:
                                                ref.description ?? '',
                                              id: ref.id,
                                              text: ref.text,
                                            }
                                            setNeedsReferenceError(null)
                                            setNeedsReferenceForm(nextForm)
                                            setNeedsReferenceFormBaseline(
                                              needsReferenceFormSignature(
                                                nextForm,
                                              ),
                                            )
                                          }}
                                          type="button"
                                        >
                                          <Pencil
                                            aria-hidden="true"
                                            className="h-4 w-4"
                                          />
                                        </button>
                                      ) : null}
                                      {canManageNeedsReferences ? (
                                        <button
                                          aria-label={t('deleteNeedsReference')}
                                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-red-200 text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/20"
                                          disabled={linkedCount > 0}
                                          onClick={event =>
                                            void handleDeleteNeedsReference(
                                              ref,
                                              event.currentTarget as HTMLElement,
                                            )
                                          }
                                          title={
                                            linkedCount > 0
                                              ? t(
                                                  'deleteNeedsReferenceDisabled',
                                                )
                                              : t('deleteNeedsReference')
                                          }
                                          type="button"
                                        >
                                          <Trash2
                                            aria-hidden="true"
                                            className="h-4 w-4"
                                          />
                                        </button>
                                      ) : null}
                                    </div>
                                  </td>
                                </tr>
                                {isExpanded ? (
                                  <tr>
                                    <td
                                      className="bg-secondary-50/70 px-3 py-3 dark:bg-secondary-900/60"
                                      colSpan={5}
                                    >
                                      {needsReferenceUsageLoading ? (
                                        <p
                                          className="text-sm text-secondary-500 dark:text-secondary-400"
                                          role="status"
                                        >
                                          {tc('loading')}
                                        </p>
                                      ) : needsReferenceUsageError ? (
                                        <p
                                          className="text-sm text-red-700 dark:text-red-300"
                                          role="alert"
                                        >
                                          {needsReferenceUsageError}
                                        </p>
                                      ) : usage.length === 0 ? (
                                        <p className="text-sm text-secondary-500 dark:text-secondary-400">
                                          {t('noLinkedRequirements')}
                                        </p>
                                      ) : (
                                        <div className="overflow-x-auto">
                                          <table className="min-w-full text-sm">
                                            <thead className="text-left text-xs font-semibold uppercase tracking-[0.08em] text-secondary-500 dark:text-secondary-400">
                                              <tr>
                                                <th
                                                  className="px-2 py-1"
                                                  scope="col"
                                                >
                                                  {t('csvHeaders.uniqueId')}
                                                </th>
                                                <th
                                                  className="px-2 py-1"
                                                  scope="col"
                                                >
                                                  {t('csvHeaders.description')}
                                                </th>
                                                <th
                                                  className="px-2 py-1"
                                                  scope="col"
                                                >
                                                  {t('csvHeaders.type')}
                                                </th>
                                                <th
                                                  className="px-2 py-1"
                                                  scope="col"
                                                >
                                                  {t(
                                                    'csvHeaders.specificationItemStatus',
                                                  )}
                                                </th>
                                              </tr>
                                            </thead>
                                            <tbody>
                                              {usage.map(item => (
                                                <tr
                                                  key={item.itemRef ?? item.id}
                                                >
                                                  <td className="px-2 py-1 font-mono text-xs text-secondary-700 dark:text-secondary-200">
                                                    {item.uniqueId}
                                                  </td>
                                                  <td className="px-2 py-1 text-secondary-700 dark:text-secondary-200">
                                                    {item.version
                                                      ?.description ?? '—'}
                                                  </td>
                                                  <td className="px-2 py-1 text-secondary-600 dark:text-secondary-300">
                                                    {locale === 'sv'
                                                      ? (item.version
                                                          ?.typeNameSv ?? '—')
                                                      : (item.version
                                                          ?.typeNameEn ?? '—')}
                                                  </td>
                                                  <td className="px-2 py-1 text-secondary-600 dark:text-secondary-300">
                                                    {locale === 'sv'
                                                      ? (item.specificationItemStatusNameSv ??
                                                        '—')
                                                      : (item.specificationItemStatusNameEn ??
                                                        '—')}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                ) : null}
                              </Fragment>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : leftTab === 'rfi' ? (
                <div
                  className={desktopSplitPanelCardClassName}
                  data-specification-detail-list-panel="rfi"
                >
                  <SpecificationRfiListPanel
                    canEdit={canEditContent}
                    header={renderLeftPanelTabs()}
                    specificationId={specificationId}
                  />
                </div>
              ) : process.env.NODE_ENV === 'development' &&
                ['A', 'B', 'C'].includes(searchParams.get('variant') ?? '') ? (
                <div className={desktopSplitPanelCardClassName}>
                  <ReplacementPrototype
                    title={renderLeftPanelTabs()}
                    variant={searchParams.get('variant')!}
                  />
                </div>
              ) : specificationItems.length === 0 &&
                !hasSpecificationListFilters(leftFilters) &&
                !selectionNoticeText &&
                !specificationItemsLoading &&
                !specificationItemsError ? (
                <div
                  className={desktopSplitPanelCardClassName}
                  data-specification-detail-list-panel="items"
                >
                  <RequirementsPanelHeader
                    actions={renderEmptySpecificationActions()}
                    className={splitPanelHeaderClassName}
                    title={renderLeftPanelTabs()}
                  />
                  <div className="p-8 text-center text-sm text-secondary-500 dark:text-secondary-400">
                    {t('noItems')}
                  </div>
                </div>
              ) : (
                <div
                  className={desktopSplitPanelCardClassName}
                  data-specification-detail-list-panel="items"
                >
                  {specificationItemsError ? (
                    <div
                      className="m-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                      role="alert"
                    >
                      <p>{t('loadSpecificationItemsFailed')}</p>
                      <button
                        className="mt-2 min-h-6 min-w-6 rounded-md px-2 py-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        onClick={() => void retrySpecificationItems()}
                        ref={specificationItemsRetryRef}
                        type="button"
                      >
                        {tc('retry')}
                      </button>
                    </div>
                  ) : null}
                  {specificationItemsAnnouncement ? (
                    <p
                      className="mx-3 mt-3 rounded-lg border border-primary-200 bg-primary-50 px-3 py-2 text-sm text-primary-900 dark:border-primary-900/60 dark:bg-primary-950/30 dark:text-primary-100"
                      role="status"
                    >
                      {specificationItemsAnnouncement}
                    </p>
                  ) : null}
                  <RequirementsTable
                    areas={areas}
                    columnPickerPlacement="betweenActions"
                    defaultVisibleColumns={DEFAULT_LEFT_COLS}
                    expandedId={leftExpandedId}
                    filterValues={leftFilters}
                    floatingActionRailPlacement="inline-top"
                    floatingActions={[
                      ...(canChangeContent
                        ? [
                            {
                              ariaLabel: t('newLocalRequirement'),
                              developerModeContext:
                                'requirements specification detail',
                              developerModeValue: 'new local requirement',
                              icon: (
                                <Plus aria-hidden="true" className="h-4 w-4" />
                              ),
                              id: 'create-local',
                              onClick: () =>
                                void handleOpenCreateLocalRequirementModal(),
                              position: 'beforeColumns' as const,
                              tooltip: t('newLocalRequirement'),
                              variant: 'primary' as const,
                            },
                          ]
                        : []),
                      {
                        ariaLabel: tc('moreActions'),
                        developerModeContext:
                          'requirements specification detail',
                        developerModeValue: 'more actions',
                        hidden: leftPanelMoreActionMenuItems.length === 0,
                        icon: (
                          <Ellipsis aria-hidden="true" className="h-4 w-4" />
                        ),
                        id: 'more-actions',
                        menuItems: leftPanelMoreActionMenuItems,
                        tooltip: tc('moreActions'),
                      },
                    ]}
                    getName={getName}
                    hasMore={specificationItemsHasMore}
                    loading={specificationItemsLoading}
                    loadingMore={specificationItemsLoadingMore}
                    locale={locale}
                    needsReferenceOptions={availableNeedsRefs}
                    normReferences={leftNormReferenceOptions}
                    onFilterChange={setLeftFilters}
                    onLoadMore={() => void loadMoreSpecificationItems()}
                    onNeedsReferenceChange={
                      canFollowUp ? handleNeedsReferenceAssignment : undefined
                    }
                    onRowActivate={row => {
                      if (leftExpandedId === row.id) {
                        cancelDetailIntent(
                          detailIntentTarget(
                            row,
                            'specification-left',
                            'pointer',
                          ),
                        )
                        cancelDetailIntent(
                          detailIntentTarget(
                            row,
                            'specification-left',
                            'focus',
                          ),
                        )
                        return
                      }
                      activateDetailIntent(
                        detailTarget(row, 'specification-left'),
                      )
                    }}
                    onRowClick={id => {
                      const itemRef =
                        specificationItems.find(item => item.id === id)
                          ?.itemRef ?? null
                      setLeftExpandedItemRef(current =>
                        current === itemRef ? null : itemRef,
                      )
                    }}
                    onRowIntentEnd={(row, trigger) =>
                      cancelDetailIntent(
                        detailIntentTarget(row, 'specification-left', trigger),
                      )
                    }
                    onRowIntentStart={(row, trigger) =>
                      scheduleDetailIntent(
                        detailIntentTarget(row, 'specification-left', trigger),
                        scheduledTarget =>
                          prefetchRowDetail(
                            row,
                            'specification-left',
                            scheduledTarget.trigger,
                          ),
                      )
                    }
                    onSelectionChange={handleLeftSelectionChange}
                    onSortChange={setLeftSort}
                    onSpecificationItemStatusChange={
                      canFollowUp
                        ? handleSpecificationItemStatusChange
                        : undefined
                    }
                    onVisibleColumnsChange={setLeftVisibleCols}
                    presentation="specification"
                    renderExpanded={id => {
                      const item = specificationItems.find(r => r.id === id)
                      const agreementItem = agreementContext?.items.find(
                        requirement => requirement.itemRef === item?.itemRef,
                      )
                      if (
                        item &&
                        /^(lib|local):/.test(item.itemRef ?? '') &&
                        (!agreementContext || !agreementItem)
                      ) {
                        return (
                          <p
                            className="p-4 text-sm text-secondary-600 dark:text-secondary-300"
                            role="status"
                          >
                            {tc('loading')}
                          </p>
                        )
                      }
                      return (
                        <div className="space-y-3">
                          {!agreementContext?.selectedAgreement &&
                            agreementItem?.newerPublishedVersionId &&
                            canChangeContent && (
                              <SpecificationLibraryVersionUpdate
                                authorizeDeviationEndings={
                                  item?.hasApprovedDeviation
                                }
                                disabled={
                                  item?.hasPendingDeviation ||
                                  (item?.hasApprovedDeviation &&
                                    !agreementContext?.canDecide)
                                }
                                disabledReason={
                                  item?.hasPendingDeviation
                                    ? ta('pendingDeviationWarning')
                                    : item?.hasApprovedDeviation &&
                                        !agreementContext?.canDecide
                                      ? ta('responsibleEndingRequired')
                                      : undefined
                                }
                                endingWarning={
                                  item?.hasApprovedDeviation ? (
                                    <p>{ta('workingEndingWarning')}</p>
                                  ) : undefined
                                }
                                itemRef={agreementItem.itemRef}
                                onChange={async itemRef => {
                                  if (item) invalidateItemDetail(item)
                                  setAgreementRefreshKey(key => key + 1)
                                  await fetchSpecificationItems()
                                  if (itemRef) setLeftExpandedItemRef(itemRef)
                                }}
                                specificationId={specificationId}
                                submitLabel={
                                  item?.hasApprovedDeviation
                                    ? ta('saveAndEndDeviation')
                                    : undefined
                                }
                              />
                            )}
                          {agreementContext &&
                          agreementItem &&
                          (agreementContext.selectedAgreement ||
                            !item?.isSpecificationLocal) ? (
                            <SpecificationAgreementRequirement
                              item={agreementItem}
                              key={`${agreementContext.selectedAgreement?.id ?? 'working'}:${agreementItem.itemRef}`}
                              needsReferencesResource={needsReferencesResource}
                              onChange={async itemRef => {
                                setAgreementRefreshKey(key => key + 1)
                                await Promise.all([
                                  fetchSpecificationItems(),
                                  fetchNeedsReferences(),
                                ])
                                if (itemRef) setLeftExpandedItemRef(itemRef)
                              }}
                              onRemoveFromSpecification={
                                !agreementContext.selectedAgreement &&
                                canChangeContent &&
                                item
                                  ? anchor => handleRemoveItems([item], anchor)
                                  : undefined
                              }
                              removeFromSpecificationDisabled={
                                bulkActionResolving || bulkActionSaving
                              }
                              row={item}
                              specificationId={specificationId}
                              view={agreementContext}
                            />
                          ) : agreementContext &&
                            agreementItem &&
                            item?.isSpecificationLocal &&
                            item.specificationLocalRequirementId != null ? (
                            <SpecificationLocalRequirementDetailClient
                              agreementItem={agreementItem}
                              agreementView={agreementContext}
                              approvedDeviationEndingRequired={agreementContext?.deviations.some(
                                deviation =>
                                  deviation.itemRef === item.itemRef &&
                                  deviationApplicability(
                                    deviation,
                                    agreementContext.deviations,
                                    agreementContext.deviationEndings,
                                    new Date(),
                                  ) === 'applicable' &&
                                  !agreementContext.deviationEndings.some(
                                    ending =>
                                      ending.itemRef === deviation.itemRef &&
                                      ending.deviationId === deviation.id &&
                                      ending.endedAt,
                                  ),
                              )}
                              detailCache={localDetailCache}
                              detailPrefetchContext={
                                SPECIFICATION_LEFT_LOCAL_DETAIL_CONTEXT
                              }
                              localRequirementId={
                                item.specificationLocalRequirementId
                              }
                              needsReferencesResource={needsReferencesResource}
                              onChange={async successorId => {
                                setAgreementRefreshKey(key => key + 1)
                                if (successorId)
                                  setLeftExpandedItemRef(`local:${successorId}`)
                                await Promise.all([
                                  fetchSpecificationItems(),
                                  fetchNeedsReferences(),
                                ])
                              }}
                              permissions={{
                                canAuthorizeDeviationEndings:
                                  agreementContext?.canDecide === true,
                                canEditContent,
                                canChangeContent,
                                canReviewDecisions:
                                  permissions.canReviewDecisions === true,
                              }}
                              specificationId={specificationId}
                              usageStatus={{
                                specificationItemStatusColor:
                                  item.specificationItemStatusColor ?? null,
                                specificationItemStatusIconName:
                                  item.specificationItemStatusIconName ?? null,
                                specificationItemStatusId:
                                  item.specificationItemStatusId ?? null,
                                specificationItemStatusNameEn:
                                  item.specificationItemStatusNameEn ?? null,
                                specificationItemStatusNameSv:
                                  item.specificationItemStatusNameSv ?? null,
                              }}
                            />
                          ) : item?.specificationItemId != null ? (
                            <RequirementDetailClient
                              currentActorName={currentActorName}
                              defaultVersion={item.version?.versionNumber}
                              detailCache={libraryDetailCache}
                              detailPrefetchContext={
                                SPECIFICATION_LEFT_LIBRARY_DETAIL_CONTEXT
                              }
                              expectedVersionId={
                                agreementItem?.requirementVersionId ?? undefined
                              }
                              inline
                              onChange={async () => {
                                await fetchSpecificationItems()
                              }}
                              onRemoveFromSpecification={
                                canChangeContent &&
                                item.itemRef &&
                                !item.isSpecificationLocal
                                  ? anchorEl =>
                                      handleRemoveItems([item], anchorEl)
                                  : undefined
                              }
                              removeFromSpecificationDisabled={
                                bulkActionResolving || bulkActionSaving
                              }
                              requirementId={id}
                              specificationId={specificationId}
                              specificationItemId={item.specificationItemId}
                              specificationPermissions={{
                                canEditContent,
                                canReviewDecisions:
                                  permissions.canReviewDecisions === true,
                              }}
                            />
                          ) : (
                            <RequirementDetailClient
                              currentActorName={currentActorName}
                              detailCache={libraryDetailCache}
                              detailPrefetchContext={
                                SPECIFICATION_LEFT_LIBRARY_DETAIL_CONTEXT
                              }
                              inline
                              onChange={async () => {
                                await fetchSpecificationItems()
                              }}
                              requirementId={id}
                            />
                          )}
                        </div>
                      )
                    }}
                    requirementPackageCatalogStatus={
                      leftRequirementPackageCatalogStatus
                    }
                    requirementPackageFilterPresentation="compact-band"
                    requirementPackages={leftRequirementPackages}
                    rows={filteredSpecificationItems}
                    selectable={
                      canChangeContent || canFollowUp || canManageDeviations
                    }
                    selectedIds={leftSelectedIds}
                    showSelectAll={false}
                    sortState={leftSort}
                    specificationItemStatuses={specificationItemStatuses}
                    statusRow={
                      leftSelectedItemRefs.size > 0 ? (
                        <div
                          className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs ${
                            selectionActionLimitExceeded
                              ? 'border-amber-300 bg-amber-100 text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-100'
                              : 'border-primary-200 bg-primary-50 text-primary-900 dark:border-primary-900/60 dark:bg-primary-950/30 dark:text-primary-100'
                          }`}
                          {...devMarker({
                            context: 'requirements specification detail',
                            name: 'selection status',
                            priority: 305,
                            value: 'selected specification items',
                          })}
                          role="status"
                        >
                          <div className="flex min-w-0 items-start gap-2">
                            {selectionActionLimitExceeded ? (
                              <AlertTriangle
                                aria-hidden="true"
                                className="mt-0.5 h-4 w-4 shrink-0"
                              />
                            ) : null}
                            <div>
                              <span>
                                {selectionActionLimitWarning ??
                                  `${t('selectionStatus', {
                                    hidden:
                                      hiddenSelectedSpecificationItems.length,
                                    total: leftSelectedItemRefs.size,
                                  })} ${t('selectionActionsAffectAll')}`}
                              </span>
                              {selectionNoticeText ? (
                                <p className="mt-1 font-medium">
                                  {selectionNoticeText}
                                </p>
                              ) : null}
                              {bulkNeedsReferenceError &&
                              !showBulkNeedsReferenceModal ? (
                                <p
                                  className="mt-1 font-medium text-red-700 dark:text-red-300"
                                  role="alert"
                                >
                                  {bulkNeedsReferenceError}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          {hiddenSelectedSpecificationItems.length > 0 ? (
                            <button
                              className="min-h-6 min-w-6 rounded-md px-2 py-1 font-medium underline underline-offset-2 hover:bg-primary-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 dark:hover:bg-primary-900/50"
                              onClick={deselectHiddenSpecificationItems}
                              type="button"
                            >
                              {t('deselectHidden', {
                                count: hiddenSelectedSpecificationItems.length,
                              })}
                            </button>
                          ) : null}
                        </div>
                      ) : selectionNoticeText || bulkNeedsReferenceError ? (
                        <div
                          className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100"
                          role="status"
                        >
                          {selectionNoticeText ?? bulkNeedsReferenceError}
                        </div>
                      ) : null
                    }
                    stickyTitle={renderLeftPanelTabs()}
                    stickyTitleActions={
                      leftSelectedItemRefs.size > 0 &&
                      (canChangeContent ||
                        canFollowUp ||
                        canManageDeviations) ? (
                        <>
                          {canFollowUp && (
                            <>
                              <button
                                aria-label={t('assignNeedsReferenceAction')}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-secondary-300 text-secondary-700 transition-colors hover:bg-secondary-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-secondary-700 dark:text-secondary-200 dark:hover:bg-secondary-800"
                                data-compact-panel-action="true"
                                disabled={
                                  selectionActionLimitExceeded ||
                                  bulkActionResolving ||
                                  bulkActionSaving
                                }
                                {...devMarker({
                                  context: 'requirements specification detail',
                                  name: 'selection action',
                                  priority: 310,
                                  value: 'assign needs reference',
                                })}
                                onClick={() =>
                                  void openBulkNeedsReferenceModal()
                                }
                                title={
                                  selectionActionLimitWarning ??
                                  t('assignNeedsReferenceAction')
                                }
                                type="button"
                              >
                                <Link2 aria-hidden="true" className="h-4 w-4" />
                              </button>
                              <button
                                aria-label={t('clearNeedsReferenceAction')}
                                className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-secondary-300 text-secondary-700 transition-colors hover:bg-secondary-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-secondary-700 dark:text-secondary-200 dark:hover:bg-secondary-800"
                                data-compact-panel-action="true"
                                disabled={
                                  selectionActionLimitExceeded ||
                                  bulkActionResolving ||
                                  bulkActionSaving
                                }
                                {...devMarker({
                                  context: 'requirements specification detail',
                                  name: 'selection action',
                                  priority: 311,
                                  value: 'clear needs reference',
                                })}
                                onClick={event =>
                                  void handleClearNeedsReferences(
                                    event.currentTarget as HTMLElement,
                                  )
                                }
                                title={
                                  selectionActionLimitWarning ??
                                  t('clearNeedsReferenceAction')
                                }
                                type="button"
                              >
                                <Link2Off
                                  aria-hidden="true"
                                  className="h-4 w-4"
                                />
                              </button>
                            </>
                          )}
                          {canManageDeviations && (
                            <button
                              aria-label={td('requestDeviationSelected', {
                                count: leftSelectedItemRefs.size,
                              })}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-amber-300 text-amber-700 transition-colors hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-amber-700/60 dark:text-amber-400 dark:hover:bg-amber-950/20"
                              disabled={
                                selectionActionLimitExceeded ||
                                bulkActionResolving ||
                                bulkActionSaving
                              }
                              {...devMarker({
                                context: 'requirements specification detail',
                                name: 'selection action',
                                priority: 312,
                                value: 'request deviations',
                              })}
                              onClick={() => void openBulkDeviationModal()}
                              title={
                                selectionActionLimitWarning ??
                                td('requestDeviationSelected', {
                                  count: leftSelectedItemRefs.size,
                                })
                              }
                              type="button"
                            >
                              <AlertTriangle
                                aria-hidden="true"
                                className="h-4 w-4"
                              />
                            </button>
                          )}
                          {canChangeContent && (
                            <RequirementRemovalButton
                              aria-label={t('removeSelected', {
                                count: leftSelectedItemRefs.size,
                              })}
                              className="btn-destructive inline-flex h-11 w-11 items-center justify-center rounded-lg px-0 py-0 disabled:cursor-not-allowed disabled:opacity-40"
                              reason={selectedRemovalReason}
                              {...devMarker({
                                context: 'requirements specification detail',
                                name: 'selection action',
                                priority: 313,
                                value: 'remove selected items',
                              })}
                              onClick={event =>
                                void handleRemoveSelected(
                                  event.currentTarget as HTMLElement,
                                )
                              }
                              title={
                                selectedRemovalReason ??
                                t('removeSelected', {
                                  count: leftSelectedItemRefs.size,
                                })
                              }
                              type="button"
                            >
                              <Trash2 aria-hidden="true" className="h-4 w-4" />
                            </RequirementRemovalButton>
                          )}
                        </>
                      ) : null
                    }
                    stickyTitleLayout="above-actions"
                    stickyTopOffsetClassName={
                      specificationDetailStickyTopOffsetClassName
                    }
                    visibleColumns={leftVisibleCols}
                    wrapDescription
                  />
                  {specificationItemsContinuationError ? (
                    <div
                      className="m-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/20 dark:text-red-300"
                      role="alert"
                    >
                      <p>
                        {specificationItemsContinuationError === 'recovery'
                          ? t('paginationRecoveryFailed')
                          : t('paginationContinuationFailed')}
                      </p>
                      <button
                        className="mt-2 min-h-6 min-w-6 rounded-md px-2 py-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        onClick={() => void retrySpecificationItems()}
                        ref={specificationItemsRetryRef}
                        type="button"
                      >
                        {tc('retry')}
                      </button>
                    </div>
                  ) : null}
                </div>
              )}
              <div
                className="empty:sr-only"
                role="status"
                {...devMarker({
                  context: 'requirements specification detail',
                  name: 'bulk save results',
                  priority: 305,
                  value:
                    'confirmed failed and uncertain saves with error references',
                })}
              >
                {(bulkOutcome ||
                  editorState.inspectionRequiredUniqueIds.length > 0) && (
                  <div className="rounded-xl border border-secondary-300 bg-secondary-50 px-3 py-2 text-sm text-secondary-900 dark:border-secondary-700 dark:bg-secondary-900 dark:text-secondary-100">
                    <p className="flex items-center gap-2 font-medium">
                      <Info aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {t('bulkSaveResults')}
                    </p>
                    {bulkOutcome &&
                      bulkOutcome.succeededUniqueIds.length > 0 && (
                        <p>
                          {t('bulkSaveSucceeded', {
                            ids: bulkOutcome.succeededUniqueIds.join(', '),
                          })}
                        </p>
                      )}
                    {bulkOutcome && bulkOutcome.failedUniqueIds.length > 0 && (
                      <p>
                        {t('bulkSaveFailed', {
                          ids: bulkOutcome.failedUniqueIds.join(', '),
                        })}
                      </p>
                    )}
                    {editorState.inspectionRequiredUniqueIds.length > 0 && (
                      <p>
                        {t('bulkSaveUncertain', {
                          ids: editorState.inspectionRequiredUniqueIds.join(
                            ', ',
                          ),
                        })}
                      </p>
                    )}
                    {bulkOutcome?.saveErrors && (
                      <ul>
                        {bulkOutcome.saveErrors.map(({ uniqueId, message }) => (
                          <li key={uniqueId}>
                            {uniqueId}: {message}
                          </li>
                        ))}
                      </ul>
                    )}
                    {bulkOutcome?.refreshFailed && (
                      <p>
                        {t('bulkSaveRefreshFailed')} {bulkOutcome.refreshError}
                      </p>
                    )}
                    {(bulkOutcome?.refreshFailed ||
                      editorState.inspectionRequiredUniqueIds.length > 0) && (
                      <button
                        className="mt-2 min-h-6 min-w-6 rounded-md px-2 py-1 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                        disabled={specificationItemsLoading}
                        onClick={() =>
                          void editorWorkflow.actions.inspectSavedState()
                        }
                        type="button"
                        {...devMarker({
                          context: 'requirements specification detail',
                          name: 'inspect bulk save state',
                          priority: 305,
                          value: 'reload saved state without repeating writes',
                        })}
                      >
                        {t('bulkInspectSavedState')}
                      </button>
                    )}
                  </div>
                )}
              </div>
              <DeviationFormModal
                affectedRequirementIds={bulkDeviationItems.map(
                  item => item.uniqueId,
                )}
                error={
                  bulkOperation === 'create-deviations'
                    ? bulkNeedsReferenceError
                    : null
                }
                loading={bulkDeviationSaving}
                onClose={() => {
                  setShowBulkDeviationModal(false)
                  editorWorkflow.actions.cancelBulkAction()
                }}
                onSubmit={handleBulkDeviation}
                open={showBulkDeviationModal}
                priorityLevels={bulkDeviationPriorityLevels}
              />
              <BulkNeedsReferenceModal
                affectedRequirementIds={bulkNeedsReferenceItems.map(
                  item => item.uniqueId,
                )}
                error={bulkNeedsReferenceError}
                loading={bulkActionSaving}
                needsReferences={availableNeedsRefs}
                onClose={() => {
                  if (bulkActionSaving) return
                  setShowBulkNeedsReferenceModal(false)
                  editorWorkflow.actions.cancelBulkAction()
                }}
                onSubmit={needsReferenceId =>
                  void applyBulkNeedsReference(
                    needsReferenceId,
                    bulkNeedsReferenceItems,
                  )
                }
                open={showBulkNeedsReferenceModal}
              />
            </div>

            {/* Right panel: Tillgängliga krav / Kravurvalsfrågor */}
            <div className="flex min-w-0 flex-col gap-3 xl:min-h-0 xl:flex-1 xl:overflow-hidden">
              <div
                aria-labelledby={
                  rightPanelTab === 'available'
                    ? 'right-panel-tab-available'
                    : 'right-panel-tab-questions'
                }
                className={desktopSplitPanelCardClassName}
                data-specification-detail-list-panel="available"
                id={
                  rightPanelTab === 'available'
                    ? 'right-panel-available'
                    : 'right-panel-questions'
                }
                role="tabpanel"
              >
                {rightPanelTab === 'available' ? (
                  <>
                    {shouldShowRequirementSelectionEmptyWarning && (
                      <div
                        className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100"
                        role="status"
                      >
                        {t('requirementSelectionNoPublishedMatches')}
                      </div>
                    )}
                    <RequirementsTable
                      areas={areas}
                      defaultVisibleColumns={DEFAULT_RIGHT_COLS}
                      excludeColumns={[
                        'needsReference',
                        'specificationItemStatus',
                      ]}
                      expandedId={rightExpandedId}
                      filterValues={rightFilters}
                      floatingActionRailPlacement="inline-top"
                      getName={getName}
                      hasMore={rightHasMore}
                      loadingMore={rightLoadingMore}
                      locale={locale}
                      normReferences={rightNormReferenceOptions}
                      onFilterChange={newFilters => {
                        // Strip statuses — always fixed to published
                        const { statuses: _s, ...rest } = newFilters
                        setRightFilters(rest)
                      }}
                      onLoadMore={loadMoreAvailable}
                      onRowActivate={row => {
                        if (rightExpandedId === row.id) {
                          cancelDetailIntent(
                            detailIntentTarget(
                              row,
                              'specification-right',
                              'pointer',
                            ),
                          )
                          cancelDetailIntent(
                            detailIntentTarget(
                              row,
                              'specification-right',
                              'focus',
                            ),
                          )
                          return
                        }
                        activateDetailIntent(
                          detailTarget(row, 'specification-right'),
                        )
                      }}
                      onRowClick={id =>
                        setRightExpandedId(prev => (prev === id ? null : id))
                      }
                      onRowIntentEnd={(row, trigger) =>
                        cancelDetailIntent(
                          detailIntentTarget(
                            row,
                            'specification-right',
                            trigger,
                          ),
                        )
                      }
                      onRowIntentStart={(row, trigger) =>
                        scheduleDetailIntent(
                          detailIntentTarget(
                            row,
                            'specification-right',
                            trigger,
                          ),
                          scheduledTarget =>
                            prefetchRowDetail(
                              row,
                              'specification-right',
                              scheduledTarget.trigger,
                            ),
                        )
                      }
                      onSelectionChange={setRightSelectedIds}
                      onSortChange={setRightSort}
                      onVisibleColumnsChange={setRightVisibleCols}
                      presentation="specification"
                      renderExpanded={id => (
                        <RequirementDetailClient
                          currentActorName={currentActorName}
                          detailCache={libraryDetailCache}
                          detailPrefetchContext={
                            SPECIFICATION_RIGHT_LIBRARY_DETAIL_CONTEXT
                          }
                          inline
                          requirementId={id}
                        />
                      )}
                      requirementPackageCatalogStatus={
                        rightRequirementPackageCatalogStatus
                      }
                      requirementPackageFilterPresentation="compact-band"
                      requirementPackages={requirementPackages}
                      rows={rightRows}
                      selectable
                      selectedIds={rightSelectedIds}
                      sortState={rightSort}
                      stickyTitle={renderRightPanelTabs()}
                      stickyTitleActions={
                        <div className="flex flex-wrap items-center gap-2">
                          {hasRequirementSelectionAnswers && (
                            <RequirementSelectionFilterToggle
                              checked={isRequirementSelectionToggleChecked}
                              disabled={isRequirementSelectionToggleDisabled}
                              label={t(
                                'filterWithRequirementSelectionQuestions',
                              )}
                              onToggle={handleRequirementSelectionFilterToggle}
                              title={
                                isRequirementSelectionToggleDisabled
                                  ? t(
                                      'requirementSelectionFilterDisabledTooltip',
                                    )
                                  : undefined
                              }
                            />
                          )}
                          {rightSelectedIds.size > 0 && canChangeContent ? (
                            <button
                              className="btn-primary text-center"
                              onClick={handleOpenAddModal}
                              type="button"
                            >
                              <Plus
                                aria-hidden="true"
                                className="mr-1.5 inline-block h-4 w-4 align-middle"
                              />
                              {t('addSelectedToSpecification', {
                                count: rightSelectedIds.size,
                              })}
                            </button>
                          ) : null}
                        </div>
                      }
                      stickyTitleLayout="above-actions"
                      stickyTopOffsetClassName={
                        specificationDetailStickyTopOffsetClassName
                      }
                      visibleColumns={rightVisibleCols}
                      wrapDescription
                    />
                  </>
                ) : (
                  <>
                    <RequirementsPanelHeader
                      className={splitPanelHeaderClassName}
                      title={renderRightPanelTabs()}
                    />
                    <SpecificationRequirementSelectionPanel
                      onChanged={() => {
                        if (applyRequirementSelectionFilter) {
                          setRightSelectedIds(new Set())
                        }
                        void availableRequirementsResource.reload()
                      }}
                      specificationId={specificationId}
                    />
                  </>
                )}
              </div>
            </div>
          </SpecificationPanels>
        </div>
      </div>
      <SpecificationFormModal
        developerModeContext="requirements specification detail"
        governanceObjectTypes={specificationGovernanceObjectTypes}
        implementationTypes={specificationImplementationTypes}
        lifecycleStatuses={specificationLifecycleStatuses}
        mode="edit"
        onClose={() => setShowEditSpecificationForm(false)}
        onResponsibleChanged={updatedSpec => {
          router.refresh()
          setSpec(current =>
            current
              ? {
                  ...current,
                  responsibleDisplayName: updatedSpec.responsibleDisplayName,
                  responsibleHsaId: updatedSpec.responsibleHsaId,
                }
              : current,
          )
        }}
        onSaved={async ({ newSpecificationCode }) => {
          setShowEditSpecificationForm(false)
          if (newSpecificationCode !== spec.specificationCode) router.refresh()
          await fetchSpecificationMeta()
        }}
        open={showEditSpecificationForm}
        spec={spec}
        specificationId={specificationId}
      />
      {addModal}
      {createLocalRequirementModal}
      <LazyAiRequirementGenerator
        aiGenerationAvailability={initialData.aiGenerationAvailability}
        mode="specification-local"
        onClose={() => setShowAiLocalRequirementsModal(false)}
        onImportPreview={(payload, options) => {
          setAiLocalRequirementsInitialImport({
            key: `ai-local-${Date.now()}`,
            payload,
            preview: options.preview,
          })
          importReturnFocusTargetRef.current = aiReturnFocusTargetRef.current
          setShowAiLocalRequirementsModal(false)
          setShowImportLocalRequirementsModal(true)
        }}
        open={showAiLocalRequirementsModal}
        returnFocusTarget={aiReturnFocusTargetRef.current}
        specificationId={specificationId}
      />
      <LazyRequirementsImportDialog
        agreementId={agreementContext?.selectedAgreement?.id}
        destinationName={spec.name}
        initialImport={aiLocalRequirementsInitialImport}
        mode="specification-local"
        needsReferences={availableNeedsRefs}
        onClose={importSucceeded => {
          setAiLocalRequirementsInitialImport(null)
          void handleImportLocalRequirementsClose(importSucceeded)
        }}
        open={showImportLocalRequirementsModal}
        returnFocusTarget={importReturnFocusTargetRef.current}
        specificationId={specificationId}
      />
      {needsReferenceFormModal}
      {generatedOutputDownload.dialog}
    </>
  )
}
