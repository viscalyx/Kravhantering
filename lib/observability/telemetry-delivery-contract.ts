export const telemetryTestPath = '/api/admin/logging/tests'
export const telemetryLogProbeTypes = ['security-log', 'capacity-log'] as const
export type TelemetryLogProbeType = (typeof telemetryLogProbeTypes)[number]
export const capacityDeliveryProbeEvent = 'capacity.delivery.probe'
export const securityDeliveryProbeEvent = 'security.delivery.probe'
export const otlpSignals = ['metrics', 'traces', 'logs'] as const
export const telemetrySignals = [
  ...otlpSignals,
  ...telemetryLogProbeTypes,
] as const
export type TelemetrySignal = (typeof telemetrySignals)[number]
export type OtlpSignal = (typeof otlpSignals)[number]
export type OtlpRoute = 'shared' | 'private'
export const privateOtlpSignals = otlpSignals.map(
  (signal): `private-${OtlpSignal}` => `private-${signal}`,
)
export const deliveryKeys = [...telemetrySignals, ...privateOtlpSignals]
export type DeliveryKey = (typeof deliveryKeys)[number]
export type OtlpDeliveryKey = Exclude<DeliveryKey, TelemetryLogProbeType>
export type TelemetryReceipts = Partial<Record<DeliveryKey, string>>
export type TelemetryReceiverScopes = Partial<Record<OtlpDeliveryKey, string>>
export type TelemetryReceiverOutages = Partial<Record<OtlpDeliveryKey, string>>
export const deliveryReceiptAgeMs = 180_000

export interface TelemetryProbeTarget {
  instance: string
  metricValue: number
  traceId: string
}

export interface TelemetryProbe {
  environment: string
  instance?: string
  metricValue?: number
  private?: TelemetryProbeTarget
  reference: string
  sentAt: string
  service: string
  traceId?: string
  type?: TelemetryLogProbeType
}

export interface TelemetryHandoff {
  at: string
  failedAt?: string
  outcome: 'acknowledged' | 'failed'
  receiver: string
  recoveredAt?: string
}

export interface TelemetryReceipt {
  receivedAt: string
  reference: string
  sentAt: string
}

export interface TelemetryDeliveryRow {
  current: 'confirmed' | 'unknown' | 'failed'
  handoff?: TelemetryHandoff
  lastReceipt?: TelemetryReceipt
  probeReceipt?: string
  receiver: 'Prometheus' | 'Tempo' | 'Loki' | 'security-log' | 'operations'
  route?: OtlpRoute
  signal: TelemetrySignal
}

export interface TelemetryDeliveryStatus {
  environment: string
  probe?: TelemetryProbe
  rows: TelemetryDeliveryRow[]
}
