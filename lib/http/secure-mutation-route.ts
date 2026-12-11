import { NextResponse } from 'next/server'
import type { ZodType } from 'zod'
import { createAdminPrivilegedAuditContext } from '@/lib/admin/privileged-audit'
import { recordDeniedActionAuditEvent } from '@/lib/audit/action-audit'
import { CsrfError } from '@/lib/auth/csrf'
import { getRequestSqlServerDataSource, type SqlServerDatabase } from '@/lib/db'
import type { GeneratedOutputOperation } from '@/lib/generated-output/observation-contract'
import {
  observeGeneratedOutputError,
  observeGeneratedOutputRequest,
  setGeneratedOutputRequestCorrelation,
} from '@/lib/generated-output/observe'
import {
  applyRestResponsePolicy,
  brandRouteHandler,
} from '@/lib/http/response-policy'
import {
  getErrorMessage,
  getSafeErrorMessage,
  logSanitizedError,
  redactSensitiveText,
  reportSqlFailure,
  type SqlFailureContext,
} from '@/lib/http/safe-errors'
import { parseRouteParams, readJsonWithSchema } from '@/lib/http/validation'
import {
  AccessAttempt,
  accessNow,
  originDenied,
  readAccessIngressStart,
  recordAccessDiagnostic,
} from '@/lib/observability/access-observation'
import { getAdministrationRestOperation } from '@/lib/observability/administration-operations'
import { getGovernanceOperation } from '@/lib/observability/governance-operations'
import {
  observeRestAccess,
  observeRestAuthorization,
} from '@/lib/observability/rest-access'
import { getReviewRestOperation } from '@/lib/observability/review-operations'
import { getStewardshipRestOperation } from '@/lib/observability/stewardship-operations'
import {
  getWriteAttempt,
  observeWriteAttempt,
  type WriteOperation,
} from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'
import { scheduleActorResponsibilityPersonRefresh } from '@/lib/requirements/actor-responsibility-refresh'
import {
  createDefaultAuthorizationService,
  createRequestContext,
  type RequestContext,
  type RequirementsAction,
} from '@/lib/requirements/auth'
import {
  forbiddenError,
  internalError,
  isRequirementsServiceError,
  unauthorizedError,
} from '@/lib/requirements/errors'
import {
  type HttpErrorPayloadOptions,
  toHttpErrorPayload,
} from '@/lib/requirements/http-errors'
import { recordAuthorizationDeniedAuditFailure } from '@/lib/requirements/security-audit'

export type MutationRouteContext = {
  params?: Promise<unknown>
}

export type MutationRouteHandler = (
  request: Request,
  routeContext?: MutationRouteContext,
) => Promise<Response>

type BodyIndependentAction<TParams> =
  | RequirementsAction
  | { fromParams: (params: TParams) => RequirementsAction }

type MutationAction<TBody, TParams> =
  | BodyIndependentAction<TParams>
  | ((
      args: SecureMutationHandlerArgs<TBody, TParams>,
    ) => Promise<RequirementsAction> | RequirementsAction)

type BodyIndependentPolicy<TParams> =
  | { kind: 'session'; name: string }
  | {
      kind: 'admin'
      roles?: readonly string[]
    }
  | {
      kind: 'requirements'
      action: BodyIndependentAction<TParams>
    }
  | {
      kind: 'custom'
      name: string
      beforeBody: true
      authorize: (args: {
        context: RequestContext
        params: TParams
      }) => Promise<void> | void
    }

export type MutationPolicy<TBody, TParams> =
  | BodyIndependentPolicy<TParams>
  | {
      action: MutationAction<TBody, TParams>
      kind: 'requirements'
    }
  | {
      beforeBody?: false
      authorize: (
        args: SecureMutationHandlerArgs<TBody, TParams>,
      ) => Promise<void> | void
      kind: 'custom'
      name: string
    }

export interface SecureMutationHandlerArgs<TBody, TParams> {
  body: TBody
  context: RequestContext
  db?: SqlServerDatabase
  params: TParams
  request: Request
}

export interface SecureMutationPreParseArgs<TParams = unknown> {
  context: RequestContext
  params: TParams
  request: Request
}

export type SecureMutationBodyReadResult<TBody> =
  | { data: TBody; ok: true }
  | { ok: false; response: NextResponse }

export interface SecureMutationBodyReaderArgs<TParams> {
  context: RequestContext
  params: TParams
  request: Request
}

type NoInferMutation<T> = [T][T extends unknown ? 0 : never]

export interface SecureMutationRouteOptions<TBody, TParams> {
  bodyReader?: (
    args: SecureMutationBodyReaderArgs<TParams>,
  ) => Promise<SecureMutationBodyReadResult<TBody>>
  bodySchema?: ZodType<TBody>
  decorateErrorResponse?: (response: NextResponse) => NextResponse
  decorateResponse?: (response: Response) => Response
  errorMessage?: string
  generatedOutput?:
    | GeneratedOutputOperation
    | ((body: unknown) => GeneratedOutputOperation | undefined)
  handler: (
    args: SecureMutationHandlerArgs<TBody, TParams>,
  ) => Promise<Response> | Response
  handlerErrorDetails?: HttpErrorPayloadOptions['safeDetails']
  maxBodyBytes?: number
  observe?: (
    request: Request,
    invoke: () => Promise<Response>,
  ) => Promise<Response>
  observeBody?: (body: TBody) => WriteOperation | undefined
  paramsSchema?: ZodType<TParams>
  policy: MutationPolicy<NoInferMutation<TBody>, NoInferMutation<TParams>>
  preParse?: (
    args: SecureMutationPreParseArgs<TParams>,
  ) => Promise<Response | undefined> | Response | undefined
  protectedSqlErrors?: boolean
}

async function createMutationContext<TBody, TParams>(
  request: Request,
  policy: MutationPolicy<TBody, TParams>,
): Promise<RequestContext> {
  if (policy.kind === 'admin') {
    return createAdminPrivilegedAuditContext(request)
  }

  return createRequestContext(request, 'rest')
}

interface UnexpectedErrorBody {
  debugMessage?: string
  error: string
}

function unexpectedErrorBody(
  message: string,
  error: unknown,
): UnexpectedErrorBody {
  return {
    ...(process.env.NODE_ENV === 'development'
      ? { debugMessage: redactSensitiveText(getErrorMessage(error)) }
      : {}),
    error: getSafeErrorMessage(error) ?? message,
  }
}

function errorResponse(
  message: string,
  error: unknown,
  safeDetails?: HttpErrorPayloadOptions['safeDetails'],
  context?: SqlFailureContext,
): NextResponse {
  const attempt = getWriteAttempt()
  const sqlContext =
    attempt?.isReviewOperation() || attempt?.isGovernanceOperation()
      ? {
          ...context,
          protectedContent: true,
          governance: attempt.isGovernanceOperation(),
        }
      : context
  const failure = reportSqlFailure(error, sqlContext)
  if (failure) {
    return NextResponse.json(attempt?.reference(error, sqlContext) ?? failure, {
      status: 500,
    })
  }
  if (error instanceof CsrfError || isRequirementsServiceError(error)) {
    const { body, status } = toHttpErrorPayload(error, { safeDetails })
    return NextResponse.json(
      attempt && (status >= 500 || attempt.isPostWriteFailure())
        ? attempt.reference(error, sqlContext)
        : body,
      { status },
    )
  }

  if (attempt) {
    return NextResponse.json(attempt.reference(error, sqlContext), {
      status: 500,
    })
  }
  logSanitizedError(message, error)
  return NextResponse.json(unexpectedErrorBody(message, error), {
    status: 500,
  })
}

function decorateResponse<TBody, TParams>(
  options: SecureMutationRouteOptions<TBody, TParams>,
  request: Request,
  response: Response,
): Response {
  const decoratedResponse = options.decorateResponse?.(response) ?? response
  return applyRestResponsePolicy(request, decoratedResponse)
}

function decorateErrorResponse<TBody, TParams>(
  options: SecureMutationRouteOptions<TBody, TParams>,
  request: Request,
  response: NextResponse,
): Response {
  const decoratedError = options.decorateErrorResponse?.(response) ?? response
  return decorateResponse(options, request, decoratedError)
}

function requireAuthenticated(context: RequestContext): void {
  if (!context.actor?.isAuthenticated) {
    throw unauthorizedError()
  }
}

function isBodyIndependent<TBody, TParams>(
  policy: MutationPolicy<TBody, TParams>,
): policy is BodyIndependentPolicy<TParams> {
  return (
    policy.kind === 'session' ||
    policy.kind === 'admin' ||
    (policy.kind === 'requirements'
      ? typeof policy.action !== 'function'
      : policy.beforeBody === true)
  )
}

async function authorizeMutation<TBody, TParams>(
  policy: MutationPolicy<TBody, TParams>,
  args: SecureMutationHandlerArgs<TBody, TParams>,
): Promise<void> {
  // The wrapper has already enforced the session before validation.
  if (policy.kind === 'session') return

  requireAuthenticated(args.context)

  if (policy.kind === 'admin') {
    const roles = policy.roles ?? ['Admin']
    const actorRoles = args.context.actor?.roles ?? []
    if (!roles.some(role => actorRoles.includes(role))) {
      throw forbiddenError('Missing required role for admin mutation', {
        actorRoles,
        reason: 'required_role_missing',
        requiredRoles: roles,
      })
    }
    return
  }

  if (policy.kind === 'requirements') {
    const action =
      typeof policy.action === 'function'
        ? await policy.action(args)
        : 'fromParams' in policy.action
          ? policy.action.fromParams(args.params)
          : policy.action
    args.db ??= await getRequestSqlServerDataSource()
    await createDefaultAuthorizationService(args.db).assertAuthorized(
      action,
      args.context,
    )
    return
  }

  await policy.authorize(args)
}

async function recordAuthorizationDeniedForPolicy<TBody, TParams>(
  policy: MutationPolicy<TBody, TParams>,
  context: RequestContext,
  error: unknown,
  db?: SqlServerDatabase,
): Promise<void> {
  if (
    !isRequirementsServiceError(error) ||
    (error.code !== 'forbidden' && error.code !== 'unauthorized')
  ) {
    return
  }

  const reason =
    typeof error.details?.reason === 'string'
      ? error.details.reason
      : error.code
  try {
    const auditDb = db ?? (await getRequestSqlServerDataSource())
    await recordDeniedActionAuditEvent(auditDb, context, {
      action:
        policy.kind === 'admin'
          ? 'admin.authorization.denied'
          : policy.kind === 'custom' || policy.kind === 'session'
            ? `${policy.name}.denied`
            : 'requirements.authorization.denied',
      denialReason: reason,
      details: {
        errorCode: error.code,
        policyKind: policy.kind,
        requestSource: context.source,
      },
      targetKind: policy.kind,
    })
  } catch (auditError) {
    recordAuthorizationDeniedAuditFailure(context, auditError, {
      errorCode: error.code,
      policyKind: policy.kind,
      reason,
    })
    throw internalError(undefined, undefined, { cause: auditError })
  }
}

async function authorizationErrorResponse<TBody, TParams>(
  policy: MutationPolicy<TBody, TParams>,
  context: RequestContext,
  error: unknown,
  errorMessage: string,
  db?: SqlServerDatabase,
): Promise<NextResponse> {
  try {
    await recordAuthorizationDeniedForPolicy(policy, context, error, db)
    return observeGeneratedOutputError(
      error,
      errorResponse(errorMessage, error, undefined, context),
    )
  } catch (auditError) {
    return observeGeneratedOutputError(
      auditError,
      errorResponse(errorMessage, auditError, undefined, context),
    )
  }
}

export function secureMutationRoute<TBody = undefined, TParams = undefined>(
  options: SecureMutationRouteOptions<TBody, TParams>,
): MutationRouteHandler {
  const route: MutationRouteHandler = async (request, routeContext) => {
    const errorMessage = options.errorMessage ?? 'Failed to process mutation'
    const bodyObservationStartedAt = options.observeBody
      ? readAccessIngressStart(request)
      : undefined
    const selectGeneratedOutput = options.generatedOutput
    const generatedOutputStartedAt =
      typeof selectGeneratedOutput === 'function' ? Date.now() : undefined
    let context: RequestContext
    const attempt = getWriteAttempt()

    attempt?.setStage('authorization')
    try {
      context = await createMutationContext(request, options.policy)
      if (typeof selectGeneratedOutput === 'string') {
        setGeneratedOutputRequestCorrelation(context)
      }
    } catch (error) {
      return observeGeneratedOutputError(
        error,
        decorateErrorResponse(
          options,
          request,
          errorResponse(errorMessage, error),
        ),
      )
    }

    const { policy } = options
    let params: TParams
    try {
      requireAuthenticated(context)
      attempt?.setStage('validation')
      const parsedParams =
        options.paramsSchema && routeContext?.params
          ? await parseRouteParams(routeContext.params, options.paramsSchema)
          : ({ data: undefined as TParams, ok: true } as const)
      if (!parsedParams.ok) {
        return decorateErrorResponse(options, request, parsedParams.response)
      }
      params = parsedParams.data
      if (options.preParse) attempt?.setStage('authorization')
      const response = await options.preParse?.({ context, params, request })
      if (response) return decorateResponse(options, request, response)
    } catch (error) {
      const response = await authorizationErrorResponse(
        policy,
        context,
        error,
        errorMessage,
      )
      return decorateErrorResponse(options, request, response)
    }

    const earlyArgs: SecureMutationHandlerArgs<undefined, TParams> = {
      body: undefined,
      context,
      params,
      request,
    }
    async function checkPolicy<Body>(
      selected: MutationPolicy<Body, TParams>,
      args: SecureMutationHandlerArgs<Body, TParams>,
    ): Promise<Response | undefined> {
      attempt?.setStage('authorization')
      try {
        await observeRestAuthorization('permission', () =>
          authorizeMutation(selected, args),
        )
      } catch (error) {
        const response = await authorizationErrorResponse(
          selected,
          context,
          error,
          errorMessage,
          args.db,
        )
        return decorateErrorResponse(options, request, response)
      }
    }
    const beforeBody = isBodyIndependent(policy)
    if (beforeBody) {
      const denial = await checkPolicy(policy, earlyArgs)
      if (denial) return denial
    }

    let parsedBody: SecureMutationBodyReadResult<TBody>
    let bodyReadError: unknown
    let generatedOutputOperation: GeneratedOutputOperation | undefined
    const bodyValidationStartedAt = options.observeBody
      ? accessNow()
      : undefined
    attempt?.setStage('validation')
    try {
      parsedBody = options.bodyReader
        ? await options.bodyReader({
            context,
            params,
            request,
          })
        : options.bodySchema
          ? await readJsonWithSchema(request, options.bodySchema, {
              maxBytes: options.maxBodyBytes,
              onDecodedBody:
                typeof selectGeneratedOutput === 'function'
                  ? body => {
                      generatedOutputOperation = selectGeneratedOutput(body)
                    }
                  : undefined,
            })
          : ({ data: undefined as TBody, ok: true } as const)
    } catch (error) {
      bodyReadError = error
      parsedBody = { ok: false, response: errorResponse(errorMessage, error) }
    }
    async function invokeHandler(
      args: SecureMutationHandlerArgs<TBody, TParams>,
    ): Promise<Response> {
      const writeAttempt = getWriteAttempt()
      try {
        if (
          writeAttempt?.isAdministrationOperation() ||
          writeAttempt?.isGovernanceOperation()
        ) {
          writeAttempt.setStage('read')
        }
        const response = await options.handler(args)
        if (response.ok) {
          if (
            writeAttempt?.isStewardshipOperation() ||
            writeAttempt?.isReviewOperation() ||
            writeAttempt?.isAdministrationOperation() ||
            writeAttempt?.isGovernanceOperation()
          ) {
            writeAttempt.setStage('response')
          }
          scheduleActorResponsibilityPersonRefresh(
            () => args.db ?? getRequestSqlServerDataSource(),
            context,
          )
        }
        return decorateResponse(options, request, response)
      } catch (error) {
        return decorateErrorResponse(
          options,
          request,
          errorResponse(
            errorMessage,
            error,
            options.handlerErrorDetails,
            options.protectedSqlErrors
              ? { ...context, protectedContent: true }
              : context,
          ),
        )
      }
    }
    async function invokeValidatedRequest(): Promise<Response> {
      if (!parsedBody.ok) {
        return observeGeneratedOutputError(
          bodyReadError,
          decorateErrorResponse(options, request, parsedBody.response),
        )
      }
      const args: SecureMutationHandlerArgs<TBody, TParams> = {
        ...earlyArgs,
        body: parsedBody.data,
      }
      // Resource assignments can change while the request body is being read.
      const recheckAssignment =
        (options.bodySchema || options.bodyReader) &&
        policy.kind === 'requirements' &&
        typeof policy.action === 'object' &&
        'fromParams' in policy.action
      if (!beforeBody || recheckAssignment) {
        const denial = await checkPolicy(policy, args)
        if (denial) return denial
      }

      // Actions sharing a route are identified from validated, authorized data.
      const bodyOperation = attempt
        ? undefined
        : options.observeBody?.(args.body)
      const invoke = () => invokeHandler(args)
      return bodyOperation
        ? observeWriteAttempt(request, bodyOperation, invoke, {
            startedAt: bodyObservationStartedAt,
            validationStartedAt: bodyValidationStartedAt,
          })
        : invoke()
    }

    if (generatedOutputOperation) {
      return observeGeneratedOutputRequest(
        generatedOutputOperation,
        () => {
          setGeneratedOutputRequestCorrelation(context)
          return invokeValidatedRequest()
        },
        generatedOutputStartedAt,
      )(request)
    }
    return invokeValidatedRequest()
  }
  return brandRouteHandler(
    (request, routeContext) =>
      observeRestAccess(request, () => {
        const invoke = () => route(request, routeContext)
        if (options.observe) return options.observe(request, invoke)
        const generatedOutput = options.generatedOutput
        const handle =
          typeof generatedOutput === 'string'
            ? () =>
                observeGeneratedOutputRequest(generatedOutput, invoke)(request)
            : invoke
        const operation =
          getGovernanceOperation(request) ??
          getReviewRestOperation(request) ??
          getStewardshipRestOperation(request) ??
          getAdministrationRestOperation(request)
        return operation
          ? observeRestWrite(operation)(request, handle)
          : handle()
      }),
    'mutation',
  )
}

export function secureLogoutMutationRoute(
  handler: (
    request: Request,
    attempt: AccessAttempt,
  ) => Promise<Response> | Response,
): MutationRouteHandler {
  const route: MutationRouteHandler = async request => {
    const attempt = new AccessAttempt('logout', readAccessIngressStart(request))
    try {
      await attempt.during('local_session', () =>
        createRequestContext(request, 'rest'),
      )
      return applyRestResponsePolicy(request, await handler(request, attempt))
    } catch (error) {
      if (error instanceof CsrfError) {
        attempt.finish(originDenied)
      } else {
        const result = {
          blocking: true,
          outcome: 'technical_error',
          reason: 'local_logout_failed',
          stage: 'local_session',
        } as const
        attempt.finish(result)
        recordAccessDiagnostic(request, 'logout', result)
      }
      return applyRestResponsePolicy(
        request,
        errorResponse('Failed to logout', error),
      )
    }
  }
  return brandRouteHandler(route, 'logout-mutation')
}

export function adminMutationPolicy<TBody = unknown, TParams = unknown>(
  roles: readonly string[] = ['Admin'],
): MutationPolicy<TBody, TParams> {
  return { kind: 'admin', roles }
}

export function requirementsMutationPolicy<TBody = unknown, TParams = unknown>(
  action: MutationAction<TBody, TParams>,
): MutationPolicy<TBody, TParams> {
  return { action, kind: 'requirements' }
}

export function customMutationPolicy<TBody = unknown, TParams = unknown>(
  name: string,
  authorize: (
    args: SecureMutationHandlerArgs<TBody, TParams>,
  ) => Promise<void> | void,
): MutationPolicy<TBody, TParams> {
  return { authorize, kind: 'custom', name }
}

export function contextMutationPolicy<TBody = unknown, TParams = unknown>(
  name: string,
  authorize: (args: {
    context: RequestContext
    params: TParams
  }) => Promise<void> | void,
): MutationPolicy<TBody, TParams> {
  return { authorize, beforeBody: true, kind: 'custom', name }
}

export function authenticatedMutationPolicy<TBody = unknown, TParams = unknown>(
  name: string,
): MutationPolicy<TBody, TParams> {
  return { kind: 'session', name }
}
