export const telemetryTestPath = '/api/admin/logging/tests'
export const telemetrySignals = [
  'metrics',
  'traces',
  'logs',
  'security-log',
] as const
export type TelemetrySignal = (typeof telemetrySignals)[number]
export type OtlpSignal = Exclude<TelemetrySignal, 'security-log'>

export interface TelemetryProbe {
  environment: string
  instance?: string
  metricValue?: number
  reference: string
  sentAt: string
  service: string
  traceId?: string
}

export interface TelemetryHandoff {
  at: string
  failedAt?: string
  outcome: 'acknowledged' | 'failed'
  receiver: string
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
  receiver: string
  signal: TelemetrySignal
}

export interface TelemetryDeliveryStatus {
  environment: string
  probe?: TelemetryProbe
  rows: TelemetryDeliveryRow[]
}
