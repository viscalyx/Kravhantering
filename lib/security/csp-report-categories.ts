export const cspViolationEvent = 'security.csp.violation_reported'

export const cspDirectives: ReadonlySet<string> = new Set([
  'default-src',
  'script-src',
  'script-src-elem',
  'script-src-attr',
  'style-src',
  'style-src-elem',
  'style-src-attr',
  'img-src',
  'font-src',
  'connect-src',
  'media-src',
  'object-src',
  'frame-src',
  'child-src',
  'worker-src',
  'manifest-src',
  'base-uri',
  'form-action',
  'frame-ancestors',
  'sandbox',
  'upgrade-insecure-requests',
  'trusted-types',
  'require-trusted-types-for',
])

export const cspResourceTypes: ReadonlySet<string> = new Set([
  'inline',
  'eval',
  'wasm-eval',
  'data',
  'blob',
  'same-origin',
  'cross-origin',
])

export const cspSurfaces: ReadonlySet<string> = new Set([
  'application',
  'api-documentation',
])

export const cspEnvironments: ReadonlySet<string> = new Set([
  'production',
  'staging',
  'prodlike',
  'development',
  'test',
])

export function cspCategory(
  value: unknown,
  allowed: ReadonlySet<string>,
): string {
  return typeof value === 'string' && allowed.has(value) ? value : 'unknown'
}
