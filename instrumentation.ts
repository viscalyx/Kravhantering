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
