import { describe, expect, it } from 'vitest'
import {
  parseMonitorConfig,
  readCleanupObservation,
} from '../observability/cleanup-observation.mjs'

const config = parseMonitorConfig({
  environment: 'development',
  host: 'local',
  intervalSeconds: 300,
  graceSeconds: 100,
  windowSeconds: 900,
})
const now = 750_000
const timer = [
  'LoadState=loaded',
  'ActiveState=active',
  'Unit=kravhantering-host-cleanup.service',
  'LastTriggerUSec=@620',
  'NextElapseUSecRealtime=@900',
].join('\n')
const native = (MESSAGE_ID, time, fields = {}) => ({
  _COMM: 'systemd',
  _SYSTEMD_USER_UNIT: 'init.scope',
  _TRANSPORT: 'journal',
  USER_UNIT: config.service,
  USER_INVOCATION_ID: 'a'.repeat(32),
  MESSAGE_ID,
  __REALTIME_TIMESTAMP: String(time * 1000),
  ...fields,
})
const start = native('7d4958e842da4a758f6c1cdc7b36dcc5', 620_000)
const failed = native('d9b373ed55a64feb8242e02dbe79a49c', 642_000, {
  UNIT_RESULT: 'exit-code',
})
const exit = native('98e322203f7a4ed290d09fe03c09fe15', 640_000, {
  EXIT_CODE: 'exited',
  EXIT_STATUS: '7',
})
const success = native('39f53479d3a045ac8e11786248231fbf', 645_000, {
  JOB_TYPE: 'start',
  JOB_RESULT: 'done',
})
const targetKind = 'requirement_import_validation_sessions'

function cleanupEvent(event, time, fields, invocation = 'a'.repeat(32)) {
  return {
    _SYSTEMD_USER_UNIT: config.service,
    _SYSTEMD_INVOCATION_ID: invocation,
    __REALTIME_TIMESTAMP: String(time * 1000),
    MESSAGE: JSON.stringify({
      channel: 'transient-cleanup',
      operation: 'transient_state_cleanup',
      event: `transient_cleanup.${event}.completed`,
      outcome: 'success',
      ...fields,
    }),
  }
}

const target = cleanupEvent('target', 634_000, {
  kind: targetKind,
  remaining_expired_row_count: 3,
  remaining_oldest_expired_age_ms: 98_000,
  oldest_expired_age_ms: 630_000,
  this_sensitive_value_must_never_leave_the_journal: 'synthetic',
})
const terminal = cleanupEvent('run', 638_000, { kind: 'all' })

function observe(rows, timerStatus = timer, at = now) {
  return readCleanupObservation(
    config,
    timerStatus,
    rows.map(row => JSON.stringify(row)).join('\n'),
    at,
  )
}

describe('cleanup job observations', () => {
  it('deduplicates a service failure with no cleanup terminal record', () => {
    const sample = observe([start, exit, failed, failed])

    expect(sample).toMatchObject({
      expectedAt: 600_000,
      actualStartAt: 620_000,
      lastTriggerAt: 620_000,
      nextTriggerAt: 900_000,
      completedCount: 1,
      failedCount: 1,
      outcome: 'failure',
      completedAt: 642_000,
      exitStatus: 7,
      backlog: [],
      schedule: 'observed',
    })
    expect(JSON.stringify(sample)).not.toContain('a'.repeat(32))
  })

  it('uses only final backlog fields from the selected service invocation', () => {
    const sample = observe([
      start,
      success,
      target,
      terminal,
      cleanupEvent(
        'target',
        635_000,
        {
          kind: targetKind,
          remaining_expired_row_count: 900,
          remaining_oldest_expired_age_ms: 500,
        },
        'b'.repeat(32),
      ),
      cleanupEvent('target', 634_000, {
        kind: 'invented_target',
        remaining_expired_row_count: 1,
      }),
      cleanupEvent('target', 643_000, {
        kind: targetKind,
        remaining_expired_row_count: 50,
      }),
    ])

    expect(sample).toMatchObject({
      outcome: 'success',
      completedCount: 1,
      failedCount: 0,
      exitStatus: 0,
      backlog: [{ kind: targetKind, count: 3, oldestAgeMs: 98_000 }],
    })
    expect(JSON.stringify(sample)).not.toContain('synthetic')
  })

  it('keeps final age unknown with older cleanup records and rejects malformed values', () => {
    expect(
      observe([
        start,
        success,
        terminal,
        cleanupEvent('target', 634_000, {
          kind: targetKind,
          remaining_expired_row_count: 4,
          oldest_expired_age_ms: 30_000,
        }),
      ]).backlog,
    ).toMatchObject([{ count: 4, oldestAgeMs: null }])
    expect(
      observe([
        start,
        success,
        terminal,
        cleanupEvent('target', 634_000, {
          kind: targetKind,
          remaining_expired_row_count: '4',
          remaining_oldest_expired_age_ms: -1,
        }),
      ]).backlog,
    ).toMatchObject([{ count: null, oldestAgeMs: null }])
  })

  it('shows a missed slot without including it in finished attempts', () => {
    expect(observe([])).toMatchObject({
      schedule: 'missed',
      expectedAt: 600_000,
      actualStartAt: null,
      outcome: 'unknown',
      completedCount: 0,
      failedCount: 0,
      exitStatus: null,
    })
    expect(observe([start], timer, 910_000)).toMatchObject({
      schedule: 'observed',
      expectedAt: 600_000,
    })
    expect(observe([start], timer, 1_001_000)).toMatchObject({
      schedule: 'missed',
      expectedAt: 900_000,
    })
  })

  it('makes schedule unknown when the configured timer and service are not paired', () => {
    expect(observe([start, success], 'LoadState=not-found')).toMatchObject({
      schedule: 'unknown',
      expectedAt: null,
      nextTriggerAt: null,
      timerActive: null,
      completedCount: 1,
    })
    expect(
      observe(
        [start, success],
        timer.replace('ActiveState=active', 'ActiveState=inactive'),
      ),
    ).toHaveProperty('timerActive', false)
  })

  it('ignores untrusted native-looking journal events and keeps pending runs outside the denominator', () => {
    const forged = {
      ...success,
      _SYSTEMD_USER_UNIT: config.service,
      MESSAGE: 'forged',
    }
    const badInvocation = { ...failed, USER_INVOCATION_ID: 'unexpected-id' }
    const missingTime = { ...failed, __REALTIME_TIMESTAMP: null }
    const future = { ...failed, __REALTIME_TIMESTAMP: '751000000' }
    expect(
      observe([start, forged, badInvocation, missingTime, future, target])
        .completedCount,
    ).toBe(0)
  })

  it('preserves the last service status when its result lacks a numeric exit code', () => {
    const signalExit = { ...exit, EXIT_CODE: 'killed', EXIT_STATUS: 'TERM' }
    expect(observe([start, failed, signalExit])).toMatchObject({
      outcome: 'failure',
      exitStatus: null,
    })
  })

  it('ages completed attempts out of the selected window', () => {
    expect(observe([start, success], timer, 1_600_000)).toMatchObject({
      outcome: 'unknown',
      exitStatus: null,
      completedCount: 0,
      completedAt: null,
    })
  })

  it('accepts UTC timer timestamps returned by systemctl', () => {
    expect(
      observe(
        [],
        timer
          .replace('@620', 'Thu 1970-01-01 00:10:20 UTC')
          .replace('@900', 'invalid'),
      ),
    ).toMatchObject({ lastTriggerAt: 620_000, nextTriggerAt: null })
  })

  it('fails closed on an incomplete journal export', () => {
    expect(() =>
      readCleanupObservation(config, timer, '"not an object"\n', now),
    ).toThrow('Cleanup journal output was incomplete')
    expect(() =>
      readCleanupObservation(config, timer, '{invalid', now),
    ).toThrow('Cleanup journal output was incomplete')
  })

  it.each([
    null,
    { environment: 'unknown', host: 'local' },
    { environment: 'development', host: '../host' },
    { environment: 'development', host: 'local', unit: '--user' },
    { environment: 'development', host: 'local', intervalSeconds: 11 },
    { environment: 'development', host: 'local', graceSeconds: 300 },
    { environment: 'development', host: 'local', windowSeconds: 399 },
  ])('rejects invalid monitor configuration %#', config => {
    expect(() => parseMonitorConfig(config)).toThrow(
      'Invalid cleanup monitoring configuration',
    )
  })
})
