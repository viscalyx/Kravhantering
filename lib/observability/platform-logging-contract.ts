export const DEFAULT_LOG_RETENTION_DAYS = 30
export const MAX_LOG_RETENTION_DAYS = 3650
export const PLATFORM_LOGGING_API = '/api/admin/logging'
export const PLATFORM_LOG_PAGE_CURSOR_PATTERN =
  /^\d{4}-\d{2}-\d{2}T[\d:.]+Z~[a-f0-9]{64}$/u

export interface PlatformLogRule {
  allowedFields: string[]
  channel: string | null
  destinations: string[]
  id: string
  readerRoles: string[]
  retentionDays: number
  source: string
}

export interface PlatformLogSettings {
  environment: string
  rules: PlatformLogRule[]
}

export interface PlatformLogRow {
  channel: string | null
  id: string
  source: string
  time: string
  timeSource: 'event' | 'received'
}

export interface PlatformLogPage {
  next: string | null
  rows: PlatformLogRow[]
}

export interface PlatformLogRetentionPreview {
  confirmation: string
  cutoff: string
}
