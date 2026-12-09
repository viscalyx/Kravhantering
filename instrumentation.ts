import { isOpenTelemetryEnabled } from './lib/observability/otel-config'

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs' && isOpenTelemetryEnabled()) {
    const { registerCapacityProviders } = await import(
      './lib/observability/capacity-providers'
    )
    registerCapacityProviders()
  }
}
