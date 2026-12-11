import {
  type QueryExecutor,
  recordAllowedActionAuditEvent,
} from '@/lib/audit/action-audit'
import { withCommittedAudit } from '@/lib/audit/committed-mutation'
import {
  recordSecurityEvent,
  type SecurityEventActor,
  type SecurityEventDetailValue,
  type SecurityEventRequest,
} from '@/lib/auth/audit'
import { getClientIp } from '@/lib/auth/client-ip'
import { assertSameOriginRequest } from '@/lib/auth/csrf'
import {
  getSessionFromRequest,
  isSignedIn,
  type LoggedInSession,
} from '@/lib/auth/session'
import { observedAdministrationTransaction } from '@/lib/dal/observed-administration-write'
import {
  getRequestSqlServerDataSource,
  type SqlServerDatabase,
  type SqlServerEntityManager,
} from '@/lib/db'
import { resolveRequestCorrelationIds } from '@/lib/observability/request-ids'
import { getAdministrationAttempt } from '@/lib/observability/write-attempt'
import type { ActorContext, RequestContext } from '@/lib/requirements/auth'

export type AdminPrivilegedActionOperation =
  | 'activate'
  | 'create'
  | 'delete'
  | 'discard'
  | 'probe'
  | 'retire'
  | 'rotate'
  | 'save'
  | 'suspend'
  | 'update'
  | 'verify'
  | 'view'

export type AdminPrivilegedResourceType =
  | 'application_settings'
  | 'ai_settings'
  | 'ai_safety_rule'
  | 'ai_safety_rule_term'
  | 'ai_connection'
  | 'ai_connection_attestation'
  | 'ai_connection_model'
  | 'ai_connection_model_revision'
  | 'ai_provider_secret'
  | 'ai_management_credential'
  | 'ai_financial_status'
  | 'ai_run_profile'
  | 'hsa_id_prefix'
  | 'norm_reference'
  | 'owner'
  | 'quality_characteristic'
  | 'requirement_area'
  | 'requirement_columns'
  | 'requirement_package'
  | 'requirement_status'
  | 'priority_level'
  | 'specification_implementation_type'
  | 'specification_item_status'
  | 'specification_lifecycle_status'
  | 'specification_governance_object_type'

export interface AdminPrivilegedActionDetail {
  changedFields?: readonly string[]
  details?: Record<string, SecurityEventDetailValue | null | undefined>
  itemCount?: number
  operation: AdminPrivilegedActionOperation
  resourceId?: number | string
  resourceType: AdminPrivilegedResourceType
}

type DelegatedPrivilegedActorRole = 'delegated_area_manager'

export interface DelegatedPrivilegedActionDetail
  extends AdminPrivilegedActionDetail {
  actorRole: DelegatedPrivilegedActorRole
}

type AuditDetail = Record<string, SecurityEventDetailValue | null | undefined>

const PRIVILEGED_IDP_ROLES = new Set(['Admin', 'PrivacyOfficer'])

function compactDetail(
  detail: AuditDetail,
): Record<string, SecurityEventDetailValue> {
  return Object.fromEntries(
    Object.entries(detail).filter(
      (entry): entry is [string, SecurityEventDetailValue] => entry[1] != null,
    ),
  )
}

function auditActor(context: RequestContext): SecurityEventActor {
  const actor: SecurityEventActor = { source: context.actor.source }
  if (context.actor.hsaId) actor.hsaId = context.actor.hsaId
  if (context.actor.id) actor.sub = context.actor.id
  return actor
}

function privilegedRoles(context: RequestContext): readonly string[] {
  return context.actor.roles.filter(role => PRIVILEGED_IDP_ROLES.has(role))
}

function stripQueryAndFragment(path: string): string {
  return path.split(/[?#]/, 1)[0] ?? ''
}

function requestMetadata(
  request: Request,
  requestId: string,
): SecurityEventRequest {
  let path = ''
  try {
    path = new URL(request.url).pathname
  } catch {
    path = stripQueryAndFragment(request.url)
  }

  const metadata: SecurityEventRequest = {
    method: request.method,
    path,
    requestId,
  }
  const userAgent = request.headers.get('user-agent')
  if (userAgent) metadata.userAgent = userAgent
  const ip = getClientIp(request)
  if (ip) metadata.ip = ip
  return metadata
}

function actorFromSession(session: LoggedInSession): ActorContext {
  return {
    displayName: session.name,
    email: session.email,
    familyName: session.familyName,
    givenName: session.givenName,
    hsaId: session.hsaId,
    id: session.sub,
    isAuthenticated: true,
    roles: [...session.roles],
    source: 'oidc',
  }
}

export async function createAdminPrivilegedAuditContext(
  request: Request,
): Promise<RequestContext> {
  assertSameOriginRequest(request)

  const { correlationId, requestId } = resolveRequestCorrelationIds(
    request.headers,
  )
  const session = await getSessionFromRequest(request, new Response())
  const actor: ActorContext = isSignedIn(session)
    ? actorFromSession(session)
    : {
        displayName: '',
        hsaId: null,
        id: null,
        isAuthenticated: false,
        roles: [],
        source: 'anonymous',
      }
  return {
    actor,
    correlationId,
    request: requestMetadata(request, requestId),
    requestId,
    source: 'rest',
  }
}

function adminActionName(detail: AdminPrivilegedActionDetail): string {
  return `admin.${detail.resourceType}.${detail.operation}`
}

function delegatedActionName(detail: DelegatedPrivilegedActionDetail): string {
  return `delegated.${detail.resourceType}.${detail.operation}`
}

function adminAuditDetail(
  context: RequestContext,
  detail: AdminPrivilegedActionDetail,
): Record<string, SecurityEventDetailValue> {
  return compactDetail({
    ...detail.details,
    actionKind: 'admin.privileged_action',
    actorRoles: context.actor.roles,
    changedFields: detail.changedFields,
    itemCount: detail.itemCount,
    operation: detail.operation,
    privilegeRoles: privilegedRoles(context),
    privilegeSource: 'idp_role_claim',
    requestSource: context.source,
    resourceId: detail.resourceId,
    resourceType: detail.resourceType,
  })
}

function delegatedAuditDetail(
  context: RequestContext,
  detail: DelegatedPrivilegedActionDetail,
): Record<string, SecurityEventDetailValue> {
  return compactDetail({
    ...detail.details,
    actionKind: 'delegated.privileged_action',
    actorRole: detail.actorRole,
    actorRoles: context.actor.roles,
    changedFields: detail.changedFields,
    itemCount: detail.itemCount,
    operation: detail.operation,
    privilegeSource: 'resource_assignment',
    requestSource: context.source,
    resourceId: detail.resourceId,
    resourceType: detail.resourceType,
  })
}

export async function recordAdminPrivilegedActionAuditEvent(
  context: RequestContext,
  detail: AdminPrivilegedActionDetail,
  executor?: QueryExecutor,
): Promise<void> {
  const auditExecutor = executor ?? (await getRequestSqlServerDataSource())
  const auditDetail = adminAuditDetail(context, detail)
  await recordAllowedActionAuditEvent(auditExecutor, context, {
    action: adminActionName(detail),
    details: auditDetail,
    targetId: detail.resourceId,
    targetKind: detail.resourceType,
  })
}

export function recordAdminPrivilegedSecurityEvent(
  context: RequestContext,
  detail: AdminPrivilegedActionDetail,
): void {
  const auditDetail = adminAuditDetail(context, detail)
  recordSecurityEvent({
    actor: auditActor(context),
    detail: auditDetail,
    event: 'admin.privileged_action.succeeded',
    outcome: 'success',
    request: context.request ?? {
      method: 'UNKNOWN',
      path: '/admin/privileged-action',
      requestId: context.requestId,
    },
  })
}

export async function recordDelegatedPrivilegedActionAuditEvent(
  context: RequestContext,
  detail: DelegatedPrivilegedActionDetail,
  executor?: QueryExecutor,
): Promise<void> {
  const auditExecutor = executor ?? (await getRequestSqlServerDataSource())
  const auditDetail = delegatedAuditDetail(context, detail)
  await recordAllowedActionAuditEvent(auditExecutor, context, {
    action: delegatedActionName(detail),
    details: auditDetail,
    targetId: detail.resourceId,
    targetKind: detail.resourceType,
  })
}

function recordDelegatedPrivilegedSecurityEvent(
  context: RequestContext,
  detail: DelegatedPrivilegedActionDetail,
): void {
  const auditDetail = delegatedAuditDetail(context, detail)
  recordSecurityEvent({
    actor: auditActor(context),
    detail: auditDetail,
    event: 'delegated.privileged_action.succeeded',
    outcome: 'success',
    request: context.request ?? {
      method: 'UNKNOWN',
      path: '/delegated/privileged-action',
      requestId: context.requestId,
    },
  })
}

export async function recordAdminPrivilegedActionSucceeded(
  context: RequestContext,
  detail: AdminPrivilegedActionDetail,
  executor?: QueryExecutor,
): Promise<void> {
  await recordAdminPrivilegedActionAuditEvent(context, detail, executor)
  recordAdminPrivilegedSecurityEvent(context, detail)
}

export async function recordDelegatedPrivilegedActionSucceeded(
  context: RequestContext,
  detail: DelegatedPrivilegedActionDetail,
  executor?: QueryExecutor,
): Promise<void> {
  await recordDelegatedPrivilegedActionAuditEvent(context, detail, executor)
  recordDelegatedPrivilegedSecurityEvent(context, detail)
}

export async function withPrivilegedMutationAudit<T>(
  context: RequestContext,
  commitMutation: (
    audit: (
      executor: QueryExecutor,
      detail: AdminPrivilegedActionDetail | DelegatedPrivilegedActionDetail,
    ) => Promise<void>,
  ) => Promise<T>,
): Promise<T> {
  return withCommittedAudit(
    async (
      executor: QueryExecutor,
      detail: AdminPrivilegedActionDetail | DelegatedPrivilegedActionDetail,
    ) => {
      const attempt = getAdministrationAttempt()
      if (attempt) {
        attempt.setStage('audit')
        if (typeof detail.resourceId === 'number') {
          attempt.setTarget({ id: detail.resourceId })
        }
      }
      if ('actorRole' in detail) {
        await recordDelegatedPrivilegedActionAuditEvent(
          context,
          detail,
          executor,
        )
        return () => recordDelegatedPrivilegedSecurityEvent(context, detail)
      }
      await recordAdminPrivilegedActionAuditEvent(context, detail, executor)
      return () => recordAdminPrivilegedSecurityEvent(context, detail)
    },
    commitMutation,
  )
}

export function runPrivilegedMutation<T>(
  db: SqlServerDatabase,
  context: RequestContext,
  mutation: (
    manager: SqlServerEntityManager,
    audit: (
      executor: QueryExecutor,
      detail: AdminPrivilegedActionDetail,
    ) => Promise<void>,
  ) => Promise<T>,
): Promise<T> {
  return withPrivilegedMutationAudit(context, audit =>
    observedAdministrationTransaction(db, manager => mutation(manager, audit)),
  )
}
