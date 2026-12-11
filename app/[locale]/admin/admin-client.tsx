'use client'

import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import type { ReactNode } from 'react'
import { useEffect, useState } from 'react'
import { type HelpContent, useHelpContent } from '@/components/HelpPanel'
import ListWorkspace from '@/components/ListWorkspace'
import { useRouter } from '@/i18n/routing'

import AdminLazyPanel from './admin-lazy-panel'
import {
  ADMIN_TAB_FALLBACK_QUERY_KEY,
  type AdminTab,
  adminTabFallbackReason,
  adminTabs,
  canAccessAdminTab,
  getAdminTabHref,
  resolveAdminTab,
  type TabFallbackReason,
} from './admin-tabs'

function adminTextHelp(namespace: string, sections: string[]): HelpContent {
  return {
    titleKey: `${namespace}.title`,
    sections: sections.map(section => ({
      kind: 'text',
      headingKey: `${namespace}.${section}.heading`,
      bodyKey: `${namespace}.${section}.body`,
    })),
  }
}

const ADMIN_HELP = adminTextHelp('admin', [
  'columns',
  'identity',
  'taxonomy',
  'statusesAndWorkflows',
  'privacy',
  'accessReview',
  'archiving',
])

const ADMIN_PRIVACY_HELP = adminTextHelp('adminPrivacy', [
  'overview',
  'permissions',
  'search',
  'replacement',
  'preview',
  'actions',
  'execution',
  'audit',
  'caveats',
])

const ADMIN_IDENTITY_HELP = adminTextHelp('adminIdentity', [
  'overview',
  'prefixes',
  'visibility',
  'defaultPrefix',
])

const ADMIN_AI_HELP = adminTextHelp('adminAi', [
  'security',
  'overview',
  'settings',
  'precedence',
  'safetyRules',
  'ruleTypes',
  'termGroups',
  'termColumns',
  'saving',
])

const ADMIN_ACCESS_REVIEW_HELP = adminTextHelp('adminAccessReview', [
  'overview',
  'scope',
  'decisions',
  'evidence',
])

const ADMIN_LOGGING_HELP = adminTextHelp('adminLogging', ['settings', 'tests'])

const EMPTY_USER_ROLES: string[] = []

function adminTabLabel(
  tab: AdminTab,
  t: ReturnType<typeof useTranslations<'admin'>>,
): string {
  if (tab === 'privacy') return t('privacy.title')
  if (tab === 'accessReview') return t('accessReview.title')
  if (tab === 'identity') return t('identity.title')
  if (tab === 'settings') return t('settings')
  if (tab === 'archiving') return t('archiving.title')
  if (tab === 'actionAuditLog') return t('auditLog.title')
  return t(tab)
}

function panelHelp(activeTab: AdminTab): HelpContent {
  if (activeTab === 'privacy') return ADMIN_PRIVACY_HELP
  if (activeTab === 'accessReview') return ADMIN_ACCESS_REVIEW_HELP
  if (activeTab === 'identity') return ADMIN_IDENTITY_HELP
  if (activeTab === 'logging') return ADMIN_LOGGING_HELP
  if (activeTab === 'settings') return ADMIN_AI_HELP
  return ADMIN_HELP
}

export default function AdminClient({
  children,
  currentUserRoles = EMPTY_USER_ROLES,
  renderPanel,
  selectedTab,
}: {
  children?: ReactNode
  currentUserRoles?: string[]
  renderPanel?: (activeTab: AdminTab) => ReactNode
  selectedTab?: AdminTab
}) {
  const ta = useTranslations('admin')
  const router = useRouter()
  const searchParams = useSearchParams()
  const initialResolution = resolveAdminTab(
    new URLSearchParams(searchParams),
    currentUserRoles,
  )
  const initialFallbackReason =
    adminTabFallbackReason(new URLSearchParams(searchParams)) ??
    initialResolution.reason
  const [uncontrolledActiveTab, setUncontrolledActiveTab] = useState<AdminTab>(
    initialResolution.tab,
  )
  const [fallbackReason, setFallbackReason] = useState<
    TabFallbackReason | undefined
  >(initialFallbackReason)
  const activeTab = selectedTab ?? uncontrolledActiveTab
  const authorizedTabs = adminTabs.filter(tab =>
    canAccessAdminTab(tab.id, currentUserRoles),
  )
  const activeTabLabel = adminTabLabel(activeTab, ta)
  const canRenderActiveTab = canAccessAdminTab(activeTab, currentUserRoles)

  useHelpContent(panelHelp(activeTab))

  useEffect(() => {
    const currentSearchParams = new URLSearchParams(searchParams)
    const handedOffFallbackReason = adminTabFallbackReason(currentSearchParams)

    if (selectedTab !== undefined) {
      if (handedOffFallbackReason) {
        setFallbackReason(handedOffFallbackReason)
      }
      if (currentSearchParams.has(ADMIN_TAB_FALLBACK_QUERY_KEY)) {
        // The server already rendered the fallback workspace. Cleaning its
        // notice marker in history leaves a newly selected tab free to navigate.
        const url = new URL(window.location.href)
        if (url.searchParams.has(ADMIN_TAB_FALLBACK_QUERY_KEY)) {
          url.searchParams.delete(ADMIN_TAB_FALLBACK_QUERY_KEY)
          window.history.replaceState(null, '', url)
        }
      }
      return
    }

    const resolution = resolveAdminTab(currentSearchParams, currentUserRoles)
    setUncontrolledActiveTab(resolution.tab)
    setFallbackReason(handedOffFallbackReason ?? resolution.reason)

    if (
      resolution.reason ||
      currentSearchParams.has(ADMIN_TAB_FALLBACK_QUERY_KEY)
    ) {
      router.replace(
        getAdminTabHref(resolution.tab, currentSearchParams, currentUserRoles),
        { scroll: false },
      )
    }
  }, [currentUserRoles, router, searchParams, selectedTab])

  const selectTab = (tab: AdminTab) => {
    if (!canAccessAdminTab(tab, currentUserRoles)) return

    setFallbackReason(undefined)
    if (selectedTab === undefined) {
      setUncontrolledActiveTab(tab)
    }
    router.replace(
      getAdminTabHref(tab, new URLSearchParams(searchParams), currentUserRoles),
      { scroll: false },
    )
  }

  const panel = canRenderActiveTab
    ? (children ?? renderPanel?.(activeTab))
    : null

  return (
    <div className="section-padding">
      <ListWorkspace className="space-y-6">
        <section className="overflow-hidden rounded-4xl border border-secondary-200/70 bg-[linear-gradient(145deg,rgba(255,255,255,0.96),rgba(238,242,255,0.82))] p-6 shadow-[0_24px_70px_-48px_rgba(15,23,42,0.55)] backdrop-blur-md dark:border-secondary-700/60 dark:bg-[linear-gradient(145deg,rgba(15,23,42,0.92),rgba(30,41,59,0.86))]">
          <div className="space-y-4">
            <div className="space-y-2 xl:flex xl:flex-row xl:items-center xl:justify-between xl:gap-6">
              <h1 className="text-3xl font-semibold tracking-tight text-secondary-950 dark:text-secondary-50 xl:shrink-0">
                {ta('title')}
              </h1>
              <p className="text-sm text-secondary-600 dark:text-secondary-300 xl:ml-auto xl:flex-1">
                {ta('description')}
              </p>
            </div>
            <div
              aria-label={ta('title')}
              className="flex max-w-full flex-wrap items-center gap-1 rounded-3xl border border-secondary-200/80 bg-white/80 p-1 dark:border-secondary-700/70 dark:bg-secondary-900/70"
              role="tablist"
            >
              {authorizedTabs.map(tab => {
                const label = adminTabLabel(tab.id, ta)

                return (
                  <button
                    aria-controls={`${tab.id}-panel`}
                    aria-selected={activeTab === tab.id}
                    className={`inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-sm font-medium transition-colors ${
                      activeTab === tab.id
                        ? 'bg-primary-700 text-white'
                        : 'text-secondary-700 hover:bg-secondary-100 dark:text-secondary-200 dark:hover:bg-secondary-800'
                    }`}
                    id={`${tab.id}-tab`}
                    key={`admin-tab-${tab.id}`}
                    onClick={() => selectTab(tab.id)}
                    role="tab"
                    tabIndex={activeTab === tab.id ? 0 : -1}
                    type="button"
                  >
                    <tab.icon aria-hidden="true" className="h-4 w-4" />
                    {label}
                  </button>
                )
              })}
            </div>
          </div>
        </section>

        {fallbackReason ? (
          <div
            className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
            role="status"
          >
            {ta(
              fallbackReason === 'unauthorized'
                ? 'tabAccessFallback'
                : 'tabUnavailableFallback',
              { tab: activeTabLabel },
            )}
          </div>
        ) : null}

        {panel ? (
          <AdminLazyPanel
            key={activeTab}
            tabId={activeTab}
            tabLabel={activeTabLabel}
          >
            {panel}
          </AdminLazyPanel>
        ) : null}
      </ListWorkspace>
    </div>
  )
}
