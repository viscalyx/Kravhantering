import {
  GeneratedOutputError,
  generatedOutputErrorResponse,
} from '@/lib/generated-output/errors'
import {
  isRestMethod,
  type RestCachePolicy,
  resolveRestPathPolicy,
  resolveRestPolicy,
} from '@/lib/http/route-security-policy'
import { reportSqlFailure } from '@/lib/http/safe-errors'
import { getGovernanceOperation } from '@/lib/observability/governance-operations'
import { resolveRequestCorrelationIds } from '@/lib/observability/request-ids'
import { observeRestAccess } from '@/lib/observability/rest-access'
import { getStewardshipRestOperation } from '@/lib/observability/stewardship-operations'
import { getWriteAttempt } from '@/lib/observability/write-attempt'
import { observeRestWrite } from '@/lib/observability/write-ingress'

const ROUTE_HANDLER_BRAND = Symbol.for(
  'kravhantering.http.route-handler-policy',
)

export type RouteHandlerBrand =
  | 'native-csp-report'
  | 'logout-mutation'
  | 'mutation'
  | 'response-policy'

type AnyRouteHandler = (...args: never[]) => unknown

type BrandedRouteHandler = AnyRouteHandler & {
  [ROUTE_HANDLER_BRAND]?: RouteHandlerBrand
}

function applyCachePolicy<T extends Response>(
  policy: RestCachePolicy,
  response: T,
): T {
  if (policy !== 'framework-default') {
    response.headers.set('Cache-Control', policy)
  }
  return response
}

export function applyRestResponsePolicy<T extends Response>(
  request: Pick<Request, 'method' | 'url'>,
  response: T,
): T {
  const supportedMethod = isRestMethod(request.method.toUpperCase())
  const operationPolicy = supportedMethod
    ? resolveRestPolicy(request)
    : resolveRestPathPolicy(request.url)
  const policy =
    operationPolicy.registered || !supportedMethod
      ? operationPolicy
      : resolveRestPathPolicy(request.url)
  return applyCachePolicy(policy.cache, response)
}

export function brandRouteHandler<T extends AnyRouteHandler>(
  handler: T,
  brand: RouteHandlerBrand,
): T {
  Object.defineProperty(handler, ROUTE_HANDLER_BRAND, {
    configurable: false,
    enumerable: false,
    value: brand,
    writable: false,
  })
  return handler
}

export function getRouteHandlerBrand(
  handler: unknown,
): RouteHandlerBrand | undefined {
  return typeof handler === 'function'
    ? (handler as BrandedRouteHandler)[ROUTE_HANDLER_BRAND]
    : undefined
}

export function withRestResponsePolicy<
  TRequest extends Request,
  TArgs extends unknown[],
>(
  handler: (request: TRequest, ...args: TArgs) => Promise<Response> | Response,
): (request: TRequest, ...args: TArgs) => Promise<Response> {
  const wrapped = async (
    request: TRequest,
    ...args: TArgs
  ): Promise<Response> => {
    let response = await handler(request, ...args)
    if (
      (response.status === 429 || response.status === 503) &&
      request.headers.get('accept')?.includes('text/html')
    ) {
      const body = await response
        .clone()
        .json()
        .catch(() => null)
      if (
        body &&
        [
          'actor_rate_limit',
          'actor_concurrency_limit',
          'quota_check_unavailable',
          'capacity_busy',
        ].includes(body.code)
      ) {
        response = generatedOutputErrorResponse(
          new GeneratedOutputError(
            body.code,
            body.code === 'capacity_busy' ? 'concurrency_limit' : body.code,
            body.details,
          ),
          request,
        )
      }
    }
    return applyRestResponsePolicy(request, response)
  }
  return brandRouteHandler(
    (request: TRequest, ...args: TArgs) =>
      observeRestAccess(request, () => {
        const operation =
          getGovernanceOperation(request) ??
          (request.method === 'GET' && getStewardshipRestOperation(request))
        if (!operation) return wrapped(request, ...args)
        return observeRestWrite(operation)(request, async () => {
          getWriteAttempt()?.setStage('read')
          return wrapped(request, ...args)
        })
      }),
    'response-policy',
  )
}

export function withSqlFailureResponse<
  TRequest extends Request,
  TArgs extends unknown[],
>(
  handler: (request: TRequest, ...args: TArgs) => Promise<Response> | Response,
): (request: TRequest, ...args: TArgs) => Promise<Response> {
  return withRestResponsePolicy(async (request: TRequest, ...args: TArgs) => {
    try {
      return await handler(request, ...args)
    } catch (error) {
      const failure = reportSqlFailure(error, {
        ...resolveRequestCorrelationIds(request.headers),
        operation: resolveRestPolicy(request).template ?? undefined,
        source: 'rest',
      })
      if (!failure) throw error
      return Response.json(failure, { status: 500 })
    }
  })
}
