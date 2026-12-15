// @vitest-environment node

import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'
import {
  journalArguments,
  journalMappings,
  parseJournalRecord,
  validateLoggingConfig,
} from '../../scripts/platform-logging/journal.mjs'
import { createPlatformLogStore } from '../../scripts/platform-logging/store.mjs'

const config = {
  environment: 'development',
  directory: '/var/lib/kravhantering',
  sources: { app: ['security-audit'], edge: ['csp-edge'] },
  journalSources: {
    '_SYSTEMD_USER_UNIT=krav-app.service': 'app',
    '_SYSTEMD_UNIT=krav-edge.service': 'edge',
  },
}

describe('platform logging configuration', () => {
  it('binds the collector to a loopback interface and supports the configured port', () => {
    expect(validateLoggingConfig(config)).toEqual({
      bind: '127.0.0.1',
      port: 21489,
    })
    expect(
      validateLoggingConfig({ ...config, bind: '::1', port: 65535 }),
    ).toEqual({
      bind: '::1',
      port: 65535,
    })
    expect(() => validateLoggingConfig({ ...config, bind: '0.0.0.0' })).toThrow(
      'Bind the log service to loopback',
    )
  })

  it.each([
    { environment: 'development test' },
    { directory: false },
    { directory: 'var/lib/kravhantering' },
    { sources: undefined },
    { sources: {} },
  ])('rejects incomplete logging configuration %j', override => {
    expect(() => validateLoggingConfig({ ...config, ...override })).toThrow(
      'Invalid logging platform configuration',
    )
  })

  it.each([1023, 65536, 21489.5])('rejects port %d', port => {
    expect(() => validateLoggingConfig({ ...config, port })).toThrow(
      'Invalid logging port',
    )
  })
})

describe('platform journal input', () => {
  it('collects either configured service and switches from startup lookback to a saved cursor', () => {
    const mappings = journalMappings(config)
    expect(journalArguments(mappings, null)).toEqual([
      '--output=json',
      '--all',
      '--follow',
      '--no-pager',
      '--output-fields=MESSAGE,CONTAINER_NAME,_SYSTEMD_USER_UNIT,_SYSTEMD_UNIT,SYSLOG_IDENTIFIER',
      '--since=30 days ago',
      '--no-tail',
      '_SYSTEMD_USER_UNIT=krav-app.service',
      '+',
      '_SYSTEMD_UNIT=krav-edge.service',
    ])
    expect(journalArguments(mappings, 's=retained').slice(5)).toEqual([
      '--after-cursor=s=retained',
      '--no-tail',
      '_SYSTEMD_USER_UNIT=krav-app.service',
      '+',
      '_SYSTEMD_UNIT=krav-edge.service',
    ])
    expect(() =>
      journalMappings({ ...config, journalSources: undefined }),
    ).toThrow('Configure at least one platform log source')
  })

  it.each([
    ['production', 'SYSLOG_IDENTIFIER=krav-app', 'app'],
    ['development', '_SYSTEMD_UNIT', 'app'],
    ['development', '_SYSTEMD_UNIT=krav/app', 'app'],
    ['development', '_SYSTEMD_UNIT=krav=app', 'app'],
    ['development', '_SYSTEMD_UNIT=other.service', 'other'],
  ])(
    'rejects an untrusted or invalid source mapping in %s for %s',
    (environment, match, source) => {
      expect(() =>
        journalMappings({
          ...config,
          environment,
          journalSources: { [match]: source },
        }),
      ).toThrow('Invalid platform journal source selector')
    },
  )

  it('parses trusted journal metadata, preserving raw messages and converting journal microseconds', () => {
    const mappings = journalMappings({
      ...config,
      journalSources: {
        ...config.journalSources,
        'SYSLOG_IDENTIFIER=development-fixture': 'app',
      },
    })
    const receivedAt = new Date('2026-12-10T18:00:00.123Z')
    const common = {
      __CURSOR: 's=fixture',
      __REALTIME_TIMESTAMP: String(receivedAt.getTime() * 1000),
    }
    for (const [metadata, raw, expected, source] of [
      [
        { _SYSTEMD_USER_UNIT: 'krav-app.service' },
        'first\nsecond',
        'first\nsecond',
        'app',
      ],
      [{ _SYSTEMD_UNIT: 'krav-edge.service' }, [65, 66], '[65,66]', 'edge'],
      [{ SYSLOG_IDENTIFIER: 'development-fixture' }, undefined, 'null', 'app'],
    ]) {
      expect(
        parseJournalRecord(
          JSON.stringify({ ...common, ...metadata, MESSAGE: raw }),
          mappings,
        ),
      ).toEqual({ source, message: expected, receivedAt, cursor: 's=fixture' })
    }
  })

  it('skips non-record input and incomplete or unmatched journal entries', () => {
    const mappings = journalMappings(config)
    const matching = {
      _SYSTEMD_USER_UNIT: 'krav-app.service',
      __CURSOR: 's=fixture',
      __REALTIME_TIMESTAMP: '1796925600000000',
    }
    for (const line of [
      'diagnostic text',
      JSON.stringify({ ...matching, _SYSTEMD_USER_UNIT: 'other.service' }),
      JSON.stringify({ ...matching, __CURSOR: 1 }),
      JSON.stringify({ ...matching, __REALTIME_TIMESTAMP: undefined }),
    ]) {
      expect(parseJournalRecord(line, mappings)).toBeUndefined()
    }
  })
})

it.skipIf(process.platform !== 'linux')(
  'persists a trusted journal record before reporting a stopped collector process',
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'platform-journal-service-'))
    try {
      const listener = createServer().listen(0, '127.0.0.1')
      await once(listener, 'listening')
      const { port } = listener.address()
      const closed = once(listener, 'close')
      listener.close()
      await closed

      const started = new Date('2026-12-10T18:00:00.000Z')
      const record = {
        _SYSTEMD_USER_UNIT: 'krav-app.service',
        __CURSOR: 's=fixture',
        __REALTIME_TIMESTAMP: String(started.getTime() * 1000),
        MESSAGE: JSON.stringify({
          channel: 'security-audit',
          event: 'auth.login.succeeded',
        }),
      }
      await writeFile(
        join(directory, 'journalctl'),
        `#!/bin/sh\nprintf '%s\\n' '${JSON.stringify(record)}'\n`,
        { mode: 0o700 },
      )
      const settings = { ...config, directory, port }
      const settingsPath = join(directory, 'logging.json')
      await writeFile(settingsPath, JSON.stringify(settings))
      const service = fileURLToPath(
        new URL('../../scripts/platform-logging/service.mjs', import.meta.url),
      )
      await expect(
        promisify(execFile)(process.execPath, [service, settingsPath], {
          env: {
            PATH: directory,
            PLATFORM_LOG_OPERATOR_TOKEN: 'o'.repeat(40),
          },
          timeout: 3_000,
        }),
      ).rejects.toMatchObject({
        code: 1,
        stderr: expect.stringContaining(
          'Platform logging service stopped. Check configuration, storage and journal access.',
        ),
      })

      const store = await createPlatformLogStore(directory, settings)
      expect(await store.cursor()).toBe('s=fixture')
      const { rows } = await store.list('security-log', null, started)
      expect(rows).toEqual([
        expect.objectContaining({
          channel: 'security-audit',
          source: 'app',
          time: started.toISOString(),
          timeSource: 'received',
        }),
      ])
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  },
)
