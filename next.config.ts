import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'

const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

// ---------------------------------------------------------------------------
// Build target — controls which lib/runtime/build-target.*.ts is aliased in.
// ---------------------------------------------------------------------------
const isProduction = process.env.NODE_ENV === 'production'
// Treat empty / whitespace-only BUILD_TARGET as unset so the validation below
// catches it instead of silently producing `lib/runtime/build-target..ts`.
const rawBuildTarget = process.env.BUILD_TARGET?.trim()
const buildTarget =
  rawBuildTarget && rawBuildTarget.length > 0
    ? rawBuildTarget
    : isProduction
      ? undefined
      : 'dev'

if (isProduction && buildTarget === undefined) {
  throw new Error(
    'BUILD_TARGET must be set when NODE_ENV=production. ' +
      "Use 'prod' for real deployments or 'local-prod' for local prodlike runs. " +
      'Example: BUILD_TARGET=prod npm run build',
  )
}

const BUILD_TARGETS = ['dev', 'local-prod', 'prod'] as const
type BuildTarget = (typeof BUILD_TARGETS)[number]
const isBuildTarget = (value: string | undefined): value is BuildTarget =>
  value !== undefined && (BUILD_TARGETS as readonly string[]).includes(value)

if (!isBuildTarget(buildTarget)) {
  throw new Error(
    `Unknown BUILD_TARGET=${buildTarget}. Valid values: ${BUILD_TARGETS.join(', ')}`,
  )
}
const resolvedBuildTarget: BuildTarget = buildTarget
const buildTargetSuffix =
  resolvedBuildTarget === 'dev' ? '' : `.${resolvedBuildTarget}`
// Turbopack's `resolveAlias` interprets a leading `/` as project-root-
// relative, so absolute paths like `/workspace/...` get resolved against
// the project root and 404. Use a project-relative path with `./` prefix.
const buildTargetModulePathRelative = `./lib/runtime/build-target${buildTargetSuffix}.ts`

const explicitDeveloperModeEnabled =
  process.env.ENABLE_DEVELOPER_MODE === 'true'
const enableDeveloperMode =
  !isProduction &&
  (resolvedBuildTarget === 'dev' || explicitDeveloperModeEnabled)

if (explicitDeveloperModeEnabled && isProduction) {
  console.warn(
    'ENABLE_DEVELOPER_MODE=true was ignored because NODE_ENV=production. ' +
      'Production builds always alias Developer Mode packages to no-op stubs.',
  )
}
// When developer mode is disabled, swap the `@viscalyx/developer-mode-*`
// packages for first-party stubs in `lib/runtime/`. This deliberately avoids
// pointing the alias at the published package's own `/noop` subpath so that
// production builds (and the production runtime they produce) contain zero
// references to the developer-mode packages — they can be pruned with
// `npm prune --omit=dev` without breaking the build. Turbopack treats a
// leading `/` as project-root-relative, so aliases use `./`-prefixed paths.
const developerModeCoreNoopPathRelative =
  './lib/runtime/developer-mode-core-noop.ts'
const developerModeReactNoopPathRelative =
  './lib/runtime/developer-mode-react-noop.tsx'
const expoSqliteUnavailablePathRelative =
  './lib/runtime/expo-sqlite-unavailable.ts'

const UNSUPPORTED_WEBPACK_BUILD_MESSAGE = [
  'Webpack builds are unsupported for this app.',
  'Use the Turbopack build path via npm run build or npm run build:local-prod.',
  'If Webpack support is required, add explicit webpack(config) aliases matching',
  'the Turbopack resolveAlias entries for @/lib/runtime/build-target,',
  '@viscalyx/developer-mode-core, @viscalyx/developer-mode-react, and expo-sqlite.',
  'Then add a CI-backed next build --webpack check and unit coverage that proves',
  'the Webpack aliases stay in sync.',
].join(' ')

const stewardshipWorkspaceRewrites = [
  ['packages', 'packages'],
  ['questions', 'questions'],
  ['information-requests', 'information-requests'],
  ['norms', 'norms'],
].map(([tab, workspace]) => ({
  destination: `/:locale/requirements/stewardship/workspaces/${workspace}`,
  has: [{ type: 'query' as const, key: 'tab', value: tab }],
  source: '/:locale/requirements/stewardship',
}))

const adminWorkspaceRewrites = [
  ['columns', 'columns'],
  ['identity', 'identity'],
  ['settings', 'settings'],
  ['taxonomy', 'taxonomy'],
  ['statusesAndWorkflows', 'statuses-and-workflows'],
  ['accessReview', 'access-review'],
  ['archiving', 'archiving'],
  ['privacy', 'privacy'],
  ['actionAuditLog', 'action-audit-log'],
].map(([tab, workspace]) => ({
  destination: `/:locale/admin/workspaces/${workspace}`,
  has: [{ type: 'query' as const, key: 'tab', value: tab }],
  source: '/:locale/admin',
}))

const adminDefaultWorkspaceRewrite = {
  destination: '/:locale/admin/workspaces/columns',
  missing: [{ type: 'query' as const, key: 'tab' }],
  source: '/:locale/admin',
}

const API_DOCS_CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "script-src-attr 'none'",
  "style-src 'self'",
  "style-src-attr 'none'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  'report-to csp',
].join('; ')

const nextConfig: NextConfig = {
  // Avoids adding agent rules to AGENTS.md, this could be switched on in the future.
  agentRules: false,
  reactStrictMode: true,
  typedRoutes: true,
  output: 'standalone',
  // Next.js normally removes every trailing slash before route headers are
  // applied. proxy.ts recreates that default for every other path while
  // allowing the Swagger root through so its route headers are retained.
  skipTrailingSlashRedirect: true,
  compress: true,
  poweredByHeader: false,
  generateEtags: true,
  transpilePackages: enableDeveloperMode
    ? ['@viscalyx/developer-mode-core', '@viscalyx/developer-mode-react']
    : [],
  compiler: {
    removeConsole:
      resolvedBuildTarget !== 'dev'
        ? { exclude: ['error', 'warn', 'info'] }
        : false,
  },
  images: {
    formats: ['image/webp', 'image/avif'],
  },
  // Keep TypeORM and the explicitly injected SQL Server driver external so
  // Next.js traces both packages (including tedious) into standalone output.
  // Alias the unused Expo SQLite dependency below so Turbopack does not
  // require the Expo-only optional package for this SQL Server application.
  serverExternalPackages: ['mermaid', 'mssql', 'typeorm'],
  allowedDevOrigins: ['0.0.0.0', '127.0.0.1'],
  // Keep the framework's floating Dev Tools button out of the browser test
  // tab order. Leave it available for interactive development.
  ...(!isProduction && process.env.PLAYWRIGHT_DISABLE_NEXT_DEV_INDICATOR === '1'
    ? { devIndicators: false }
    : {}),
  // Next.js 16 production builds use Turbopack for this app. These aliases
  // swap in the right `build-target.*.ts` and developer-mode no-op modules.
  turbopack: {
    resolveAlias: {
      'expo-sqlite': expoSqliteUnavailablePathRelative,
      ...(resolvedBuildTarget !== 'dev'
        ? { '@/lib/runtime/build-target': buildTargetModulePathRelative }
        : {}),
      ...(!enableDeveloperMode
        ? {
            '@viscalyx/developer-mode-core': developerModeCoreNoopPathRelative,
            '@viscalyx/developer-mode-react':
              developerModeReactNoopPathRelative,
          }
        : {}),
    },
  },
  webpack() {
    throw new Error(UNSUPPORTED_WEBPACK_BUILD_MESSAGE)
  },
  async rewrites() {
    return {
      beforeFiles: [
        ...stewardshipWorkspaceRewrites,
        ...adminWorkspaceRewrites,
        adminDefaultWorkspaceRewrite,
      ],
      afterFiles: [],
      fallback: [],
    }
  },
  // Application pages receive a nonce-based CSP from proxy.ts. Static API
  // documentation bypasses the proxy and receives its inline-free CSP here.
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            // CSP frame-ancestors is the primary clickjacking control for
            // page responses, but reviewed framework, metadata, and public
            // assets intentionally skip the proxy. Keep this static fallback
            // on every route.
            value: 'DENY',
          },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cross-Origin-Embedder-Policy',
            // `credentialless` satisfies ZAP rule 90004 without requiring
            // every embedded resource to advertise CORP (as `require-corp`
            // would). All current sources are same-origin, so the
            // credential-stripping behaviour for any future cross-origin
            // no-cors load has no effect on the app today. Issue #112.
            value: 'credentialless',
          },
          {
            key: 'Cross-Origin-Resource-Policy',
            value: 'same-origin',
          },
          {
            key: 'Permissions-Policy',
            value: [
              'accelerometer=()',
              'autoplay=()',
              'camera=()',
              'cross-origin-isolated=()',
              'display-capture=()',
              'encrypted-media=()',
              'fullscreen=()',
              'geolocation=()',
              'gyroscope=()',
              'idle-detection=()',
              'magnetometer=()',
              'microphone=()',
              'midi=()',
              'payment=()',
              'picture-in-picture=()',
              'publickey-credentials-get=()',
              'screen-wake-lock=()',
              'serial=()',
              'usb=()',
              'web-share=()',
              'xr-spatial-tracking=()',
            ].join(', '),
          },
        ],
      },
      {
        source: '/api-docs/:path*',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: API_DOCS_CONTENT_SECURITY_POLICY,
          },
          {
            key: 'Reporting-Endpoints',
            value: 'csp="/api/security/csp-reports"',
          },
        ],
      },
    ]
  },
}

export default withNextIntl(nextConfig)
