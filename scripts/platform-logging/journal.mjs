import { parseSourceRecord } from './rules.mjs'

export function validateLoggingConfig(config) {
  if (
    !/^[A-Za-z0-9_-]{1,40}$/u.test(config.environment) ||
    typeof config.directory !== 'string' ||
    !config.directory.startsWith('/') ||
    !config.sources ||
    !Object.keys(config.sources).length
  ) {
    throw new Error('Invalid logging platform configuration')
  }
  const bind = config.bind ?? '127.0.0.1'
  if (bind !== '127.0.0.1' && bind !== '::1')
    throw new Error('Bind the log service to loopback')
  const port = config.port ?? 21489
  if (!Number.isSafeInteger(port) || port < 1024 || port > 65535)
    throw new Error('Invalid logging port')
  return { bind, port }
}

export function journalMappings(config) {
  const sources = Object.entries(config.journalSources ?? {})
  if (!sources.length)
    throw new Error('Configure at least one platform log source')
  const trustedFields = new Set(['_SYSTEMD_USER_UNIT', '_SYSTEMD_UNIT'])
  if (config.environment === 'development')
    trustedFields.add('SYSLOG_IDENTIFIER')
  return sources.map(([match, source]) => {
    const [field, value] = match.split('=')
    if (
      !trustedFields.has(field) ||
      !/^[A-Za-z0-9_.@-]{1,128}$/u.test(value ?? '') ||
      match !== `${field}=${value}` ||
      !Object.hasOwn(config.sources, source)
    ) {
      throw new Error('Invalid platform journal source selector')
    }
    return { field, match, source, value }
  })
}

export function journalArguments(mappings, cursor) {
  return [
    '--output=json',
    '--all',
    '--follow',
    '--no-pager',
    '--output-fields=MESSAGE,CONTAINER_NAME,_SYSTEMD_USER_UNIT,_SYSTEMD_UNIT,SYSLOG_IDENTIFIER',
    ...(cursor ? [`--after-cursor=${cursor}`] : ['--since=30 days ago']),
    '--no-tail',
    ...mappings.flatMap(({ match }, index) => (index ? ['+', match] : [match])),
  ]
}

export function parseJournalRecord(line, mappings) {
  const row = parseSourceRecord(line)
  if (!row) return undefined
  const source = mappings.find(
    ({ field, value }) => row[field] === value,
  )?.source
  if (!source || typeof row.__CURSOR !== 'string') return undefined
  const message =
    typeof row.MESSAGE === 'string'
      ? row.MESSAGE
      : JSON.stringify(row.MESSAGE ?? null)
  const receivedAt = new Date(Number(row.__REALTIME_TIMESTAMP) / 1000)
  if (!Number.isFinite(receivedAt.getTime())) return undefined
  return { source, message, receivedAt, cursor: row.__CURSOR }
}
