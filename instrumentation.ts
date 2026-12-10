import type { Instrumentation } from 'next'
import { toSafeErrorLogValue } from './lib/http/safe-errors'
import { isOpenTelemetryEnabled } from './lib/observability/otel-config'

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && isOpenTelemetryEnabled()) {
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
  const routes = {
    '/': 'home',
    '/[locale]/requirements': 'requirements_library',
    '/[locale]/requirements/[id]': 'requirement_detail',
    '/[locale]/requirements/[id]/[version]': 'requirement_history',
  } as const
  const route = errorContext.routePath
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
