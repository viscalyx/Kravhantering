import type { Instrumentation } from 'next'
import { toSafeErrorLogValue } from './lib/http/safe-errors'
import { isOpenTelemetryEnabled } from './lib/observability/otel-config'

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { registerLibraryNavigationResponses } = await import(
    './lib/observability/library-navigation-response'
  )
  registerLibraryNavigationResponses()

  if (process.env.OTEL_SDK_ENABLED !== 'true') return
  if (isOpenTelemetryEnabled()) {
    try {
      const { registerCapacityProviders } = await import(
        './lib/observability/capacity-providers'
      )
      registerCapacityProviders()
    } catch (error) {
      console.error(
        '[capacity-observability] failed to initialize OpenTelemetry',
        toSafeErrorLogValue(error),
      )
    }
  }
  if (process.env.OTEL_GOVERNANCE_OTLP_ENDPOINT?.trim()) {
    try {
      const { registerGovernanceProviders } = await import(
        './lib/observability/governance-providers'
      )
      registerGovernanceProviders()
    } catch {
      console.error(
        '[governance-observability] private OTLP configuration unavailable',
      )
    }
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  _error,
  request,
  errorContext,
) => {
  if (
    process.env.NEXT_RUNTIME !== 'nodejs' ||
    errorContext.routeType !== 'render'
  )
    return
  const route = errorContext.routePath
  if (route === '/' || route === '/[locale]/requirements') {
    if (!errorContext.revalidateReason) {
      const { markLibraryNavigationRenderFailure } = await import(
        './lib/observability/library-navigation-response'
      )
      markLibraryNavigationRenderFailure(
        request.headers,
        route === '/' ? 'home' : 'requirements_library',
      )
    }
    return
  }

  const routes = {
    '/[locale]/requirements/[id]': 'requirement_detail',
    '/[locale]/requirements/[id]/[version]': 'requirement_history',
  } as const
  if (!Object.hasOwn(routes, route)) return
  const { recordLibraryObservation } = await import(
    './lib/observability/library-observation'
  )
  recordLibraryObservation({
    operation: 'render',
    outcome: 'technical_error',
    population: 'server',
    reason: 'render_failed',
    source: request.headers['next-router-prefetch'] ? 'prefetch' : 'requested',
    view: routes[route as keyof typeof routes],
  })
}
