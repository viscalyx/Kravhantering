import type { Meter, Tracer } from '@opentelemetry/api'
import type { Logger } from '@opentelemetry/api-logs'
import { recordSecurityEvent } from '@/lib/auth/audit'
import type {
  OtlpRoute,
  TelemetryDeliveryRow,
  TelemetryProbe,
  TelemetryProbeTarget,
} from './telemetry-delivery-contract'

export const deliveryProbeEvent = 'telemetry.delivery.probe'
export const securityDeliveryProbeEvent = 'security.delivery.probe'

interface PreparedDeliveryProbe {
  send: () => Promise<unknown>
  target: TelemetryProbeTarget
}

interface DeliverySignals {
  prepare(probe: TelemetryProbe): PreparedDeliveryProbe
  recordSecurityStatus(
    environment: string,
    status: TelemetryDeliveryRow['current'],
    now: number,
  ): void
}

const runtime = globalThis as typeof globalThis & {
  kravDeliverySignals?: Partial<Record<OtlpRoute, DeliverySignals>>
}

export function createDeliverySignals(
  meter: Meter,
  tracer: Tracer,
  logger: Logger,
  instance: string,
  flush: () => Promise<unknown>,
  route: OtlpRoute = 'shared',
): DeliverySignals {
  const metric = meter.createGauge('kravhantering.delivery.probe')
  const securityDelivery = meter.createGauge(
    'kravhantering.delivery.security_status',
  )
  const securityObserved = meter.createGauge(
    'kravhantering.delivery.security_observed',
    { unit: 's' },
  )

  return {
    prepare(probe: TelemetryProbe) {
      const attributes = {
        environment: probe.environment,
        ...(route === 'private' ? { delivery_route: 'private' } : {}),
      }
      const identified = { ...attributes, 'probe.reference': probe.reference }
      const span = tracer.startSpan(deliveryProbeEvent, {
        attributes: identified,
        startTime: new Date(probe.sentAt),
      })
      const metricValue = Number.parseInt(
        probe.reference.replaceAll('-', '').slice(0, 12),
        16,
      )
      return {
        target: { instance, metricValue, traceId: span.spanContext().traceId },
        send: () => {
          metric.record(metricValue, attributes)
          span.end()
          logger.emit({
            attributes: { ...attributes, probe_reference: probe.reference },
            body: deliveryProbeEvent,
            timestamp: new Date(probe.sentAt),
          })
          return flush()
        },
      }
    },
    recordSecurityStatus(
      environment: string,
      status: TelemetryDeliveryRow['current'],
      now: number,
    ) {
      securityDelivery.record(
        status === 'failed' ? 1 : status === 'confirmed' ? 0 : 2,
        { environment, receiver: 'security-log' },
      )
      securityObserved.record(now / 1000, {
        environment,
        receiver: 'security-log',
      })
    },
  }
}

export function setTelemetryDeliverySignals(
  signals?: DeliverySignals,
  route: OtlpRoute = 'shared',
): void {
  runtime.kravDeliverySignals ??= {}
  runtime.kravDeliverySignals[route] = signals
}

export function getTelemetryDeliverySignals(
  route: OtlpRoute = 'shared',
): DeliverySignals | undefined {
  return runtime.kravDeliverySignals?.[route]
}

export function emitSecurityDeliveryProbe(
  reference: string,
  sentAt: string,
): void {
  recordSecurityEvent({
    actor: { source: 'anonymous' },
    event: securityDeliveryProbeEvent,
    outcome: 'success',
    request: {
      method: 'POST',
      path: '/api/admin/logging/tests',
      requestId: reference,
    },
    ts: sentAt,
  })
}
