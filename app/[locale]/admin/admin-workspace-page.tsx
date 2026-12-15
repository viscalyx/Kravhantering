import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import {
  cloneElement,
  type ReactElement,
  type ReactNode,
  Suspense,
} from 'react'
import type { ActionAuditLogInitialState } from '@/components/admin/ActionAuditLogView'
import ListWorkspace from '@/components/ListWorkspace'
import { listActionAuditEvents } from '@/lib/audit/action-audit'
import {
  type ActionAuditLogSearchParams,
  actionAuditLogFiltersFromSearchParams,
} from '@/lib/audit/action-audit-query'
import { readLoginPageDecision } from '@/lib/auth/interactive-login-observation'
import { canAccessAdminCenter } from '@/lib/auth/roles'
import { getSession, isSignedIn } from '@/lib/auth/session'
import { getRequestSqlServerDataSource } from '@/lib/db'
import AdminAccessDenied from './admin-access-denied'
import AdminClient from './admin-client'
import {
  ADMIN_TAB_FALLBACK_QUERY_KEY,
  type AdminTab,
  canAccessAdminTab,
  firstAuthorizedAdminTab,
} from './admin-tabs'

type PageParams = Promise<{ locale: string }>
type SearchParams = Promise<ActionAuditLogSearchParams>

interface AdminWorkspacePageProps {
  children: ReactElement<{ initialState?: ActionAuditLogInitialState }>
  params: PageParams
  searchParams?: SearchParams
  tab: AdminTab
}

function loadingFallback(label: string): ReactNode {
  return (
    <div className="section-padding" role="status">
      <span className="sr-only">{label}</span>
      <ListWorkspace className="space-y-6">
        <div className="h-40 rounded-4xl border border-secondary-200/70 bg-secondary-100/70 dark:border-secondary-700/60 dark:bg-secondary-900/70" />
        <div className="h-64 rounded-4xl border border-secondary-200/70 bg-white/70 dark:border-secondary-700/60 dark:bg-secondary-900/70" />
      </ListWorkspace>
    </div>
  )
}

export default async function AdminWorkspacePage({
  children,
  params,
  searchParams,
  tab,
}: AdminWorkspacePageProps) {
  const [{ locale }, session] = await Promise.all([params, getSession()])
  const decision = await readLoginPageDecision()
  const currentUserRoles = isSignedIn(session) ? session.roles : []

  if (!canAccessAdminCenter(currentUserRoles)) {
    decision?.('denied')
    return AdminAccessDenied({ locale })
  }

  if (!canAccessAdminTab(tab, currentUserRoles)) {
    decision?.('denied')
    const fallbackTab = firstAuthorizedAdminTab(currentUserRoles)
    if (fallbackTab === undefined) {
      return AdminAccessDenied({ locale })
    }
    const fallbackQuery = new URLSearchParams({
      [ADMIN_TAB_FALLBACK_QUERY_KEY]: 'unauthorized',
    })
    if (fallbackTab !== 'columns') {
      fallbackQuery.set('tab', fallbackTab)
    }
    redirect(`/${locale}/admin?${fallbackQuery.toString()}`)
  }

  decision?.('allowed')
  let panel = children
  if (tab === 'actionAuditLog') {
    const query = searchParams ? await searchParams : {}
    const actionAuditLog = {
      query,
      result: await listActionAuditEvents(
        await getRequestSqlServerDataSource(),
        actionAuditLogFiltersFromSearchParams(query),
      ),
    }
    panel = cloneElement(children, { initialState: actionAuditLog })
  }

  const t = await getTranslations({ locale, namespace: 'admin' })

  return (
    <Suspense fallback={loadingFallback(t('loading'))}>
      <AdminClient currentUserRoles={currentUserRoles} selectedTab={tab}>
        {panel}
      </AdminClient>
    </Suspense>
  )
}
