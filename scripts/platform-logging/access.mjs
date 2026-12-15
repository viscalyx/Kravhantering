import { createHash, timingSafeEqual } from 'node:crypto'
import { privateJournal } from './rules.mjs'

const logReaders = new Map([
  ['operations', 'PLATFORM_LOG_OPERATIONS_TOKEN'],
  ['security-log', 'PLATFORM_LOG_SECURITY_TOKEN'],
  ['service-journal', 'PLATFORM_LOG_SERVICE_JOURNAL_TOKEN'],
])
const securityProbeTokenKey = 'PLATFORM_LOG_SECURITY_PROBE_TOKEN'
const operatorTokenKey = 'PLATFORM_LOG_OPERATOR_TOKEN'
const privateOperatorTokenKey = 'PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN'
const settingsPaths = new Set(['/settings', '/retention/preview', '/retention'])
const tokenFormat = /^[A-Za-z0-9_-]{32,256}$/u
const tokenConfigurationError =
  'Platform logging access requires a strong, distinct token per receiver'

function digest(secret) {
  return createHash('sha256').update(secret).digest()
}

function readTokens(env) {
  const tokens = new Map()
  for (const key of [
    operatorTokenKey,
    privateOperatorTokenKey,
    securityProbeTokenKey,
    ...logReaders.values(),
  ]) {
    if (!env[key] && key !== operatorTokenKey) continue
    if (!tokenFormat.test(env[key] ?? ''))
      throw new Error(tokenConfigurationError)
    const token = digest(env[key])
    if (
      [...tokens.values()].some(existing => timingSafeEqual(existing, token))
    ) {
      throw new Error(tokenConfigurationError)
    }
    tokens.set(key, token)
  }
  return tokens
}

export function createPlatformLogAccess(env) {
  const tokens = readTokens(env)

  return (authorization, { path, receiver, readable, securityProbe }) => {
    const given = authorization?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/u)?.[1]
    if (!given)
      throw Object.assign(new Error('Authentication required'), { status: 401 })
    const provided = digest(given)
    const matches = key => {
      const configured = tokens.get(key)
      return configured !== undefined && timingSafeEqual(configured, provided)
    }
    const operator = matches(operatorTokenKey)
    const privateOperator = matches(privateOperatorTokenKey)
    const privateManagement = privateOperator && settingsPaths.has(path)
    const allowed =
      receiver === privateJournal
        ? privateOperator
        : operator ||
          privateManagement ||
          (readable &&
            ((securityProbe && matches(securityProbeTokenKey)) ||
              matches(logReaders.get(receiver))))
    if (!allowed)
      throw Object.assign(new Error('Access denied'), { status: 403 })
    return { privateOperator }
  }
}
