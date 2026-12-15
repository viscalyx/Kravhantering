import childProcess from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import buildMetadataTools from '../build-metadata.js'
import { assertHsaIntegrationSupportLockSchema } from '../containers/generate-hsa-integration-support-lock.mjs'
import { assertStackLockSchema } from '../containers/generate-stack-lock.mjs'
import { assertTestSupportLockSchema } from '../containers/generate-test-support-lock.mjs'
import {
  buildDemoUsersDocument,
  DEFAULT_DEMO_USERS_PATH,
  DEFAULT_DEV_REALM_PATH,
} from '../keycloak-demo-users.mjs'
import { generateHsaPersonLookupSwaggerUi } from '../openapi/generate-hsa-person-lookup-swagger-ui.mjs'
import { verifyCleanupCompatibilityContract } from './cleanup-compatibility-contract.mjs'
import { MANIFEST_DIGEST_PATTERN } from './container-vulnerability-contract.mjs'
import {
  linkPublishedOperatorUpgradeNotes,
  parseOperatorUpgradeNotes,
} from './operator-upgrade-notes.mjs'
import { readCommittedOperatorNotes } from './publication.mjs'
import { collectSelectionInput } from './select-validation.mjs'
import { selectValidation } from './selection.mjs'

export const APP_RUNTIME_PACKAGE = 'kravhantering-app-runtime'
export const DB_JOB_PACKAGE = 'kravhantering-db-job'
export const DEMO_SEED_PACKAGE = 'kravhantering-demo-seed'
export const HSA_DIRECTORY_MOCK_PACKAGE = 'kravhantering-hsa-directory-mock'
export const HSA_PERSON_LOOKUP_ADAPTER_PACKAGE =
  'kravhantering-hsa-person-lookup-adapter'
export const HSA_MTLS_PROVISIONER_PACKAGE = 'kravhantering-hsa-mtls-provisioner'
export const DEFAULT_RELEASE_OUTPUT_DIR = 'tmp/container-release-artifacts'
export const DEFAULT_OPERATOR_UPGRADE_NOTES_PATH =
  'docs/operations/operator-upgrade-notes.md'
export const DEPLOYMENT_BUNDLE_SCHEMA_VERSION = 3
export const APP_RUNTIME_DESCRIPTION =
  'Runnable Next.js application image for the production web runtime.'
export const DB_JOB_DESCRIPTION =
  'Database job image for SQL Server health checks, migrations, required reconciliation and optional catalog initialization.'
export const DEMO_SEED_DESCRIPTION =
  'Optional destructive demo seed image for disposable demonstration and test environments.'
export const HSA_DIRECTORY_MOCK_DESCRIPTION =
  'Test-only HSA directory mock image for the single-node-demo release support topology.'
export const HSA_PERSON_LOOKUP_ADAPTER_DESCRIPTION =
  'REST to SOAP GetHsaPerson adapter image for optional HSA integration support.'
export const HSA_MTLS_PROVISIONER_DESCRIPTION =
  'One-shot test-PKI provisioner for strict repository-owned HSA support topologies.'

const USAGE = `Usage:
  node scripts/release/container-release.mjs plan --gitversion-json <path> --output <path> [--github-env <path>] [--changed-files <path>]
  node scripts/release/container-release.mjs identities --plan <path> --app-metadata <path> --app-artifact <path> --db-job-metadata <path> --db-job-artifact <path> [--hsa-directory-mock-metadata <path> --hsa-directory-mock-artifact <path>] [--hsa-person-lookup-adapter-metadata <path> --hsa-person-lookup-adapter-artifact <path>] [--hsa-mtls-provisioner-metadata <path> --hsa-mtls-provisioner-artifact <path>] [--demo-seed-metadata <path> --demo-seed-artifact <path>] --output <path> [--github-env <path>]
  node scripts/release/container-release.mjs notes --plan <path> --metadata <path> --hashes <path> --output <path>
  node scripts/release/container-release.mjs bundle --plan <path> --metadata <path> --stack-lock <path> --output-dir <path> [--hsa-integration-support-lock <path>] [--test-support-lock <path>] [--build-json <path>] [--hashes <path>] [--sbom-dir <path>] [--cleanup-contract <path> --cleanup-source <path>]
  node scripts/release/container-release.mjs ensure-tag --plan <path>`

const { readExpectedDatabaseSchemaVersion } = buildMetadataTools

export const DEPLOYMENT_BUNDLE_STATIC_ENTRIES = [
  {
    source: DEFAULT_OPERATOR_UPGRADE_NOTES_PATH,
    target: DEFAULT_OPERATOR_UPGRADE_NOTES_PATH,
  },
  {
    source: 'docs/development/trusted-container-publishing.md',
    target: 'docs/development/trusted-container-publishing.md',
  },
  {
    source: 'docs/operations/release-artifact-and-image-verification.md',
    target: 'docs/operations/release-artifact-and-image-verification.md',
  },
  {
    source: 'docs/operations/production-quadlet-containment.md',
    target: 'docs/operations/production-quadlet-containment.md',
  },
  {
    source: 'docs/operations/transient-state-cleanup.md',
    target: 'docs/operations/transient-state-cleanup.md',
  },
  {
    source: 'docs/operations/api-docs-edge-verification.md',
    target: 'docs/operations/api-docs-edge-verification.md',
  },
  {
    source: 'docs/operations/readiness-probe-boundary.md',
    target: 'docs/operations/readiness-probe-boundary.md',
  },
  {
    source: 'docs/operations/ai-connections.md',
    target: 'docs/operations/ai-connections.md',
  },
  ...[
    'docs/adr/0050-tidsbegransat-sql-lager-for-ai-forensisk-evidens.md',
    'docs/adr/0062-anonym-native-csp-rapportering.md',
    'docs/governance/admin-center.md',
    'docs/operations/access-log-and-client-ip-trust.md',
    'docs/operations/access-observability.md',
    'docs/operations/ai-control-monitoring.md',
    'docs/operations/ai-forensic-evidence.md',
    'docs/operations/capacity-management.md',
    'docs/operations/csp-reporting.md',
    'docs/operations/export-report-admission.md',
    'docs/operations/governance-observability.md',
    'docs/operations/hsa-verification-observability.md',
    'docs/operations/import-observability.md',
    'docs/operations/interactive-login-observability.md',
    'docs/operations/library-observability.md',
    'docs/operations/mcp-tool-observability.md',
    'docs/operations/observability-provisioning.md',
    'docs/operations/platform-logging.md',
    'docs/operations/sql-error-references.md',
    'docs/operations/stewardship-observability.md',
    'docs/operations/write-observability.md',
    'docs/security-privacy/audit-log.md',
    'docs/security-privacy/informationsmangder-kravhantering.md',
    'dev/grafana/private-dashboards',
    'dev/grafana/provisioning/alerting',
    'dev/grafana/provisioning/dashboards',
    'dev/grafana/restricted-security',
  ].map(filePath => ({ source: filePath, target: filePath })),
  {
    source: 'docs/operations/rhel10-production-deploy.md',
    target: 'docs/operations/rhel10-production-deploy.md',
  },
  {
    source: 'docs/operations/rhel10-production-disconnected.md',
    target: 'docs/operations/rhel10-production-disconnected.md',
  },
  {
    source: 'docs/operations/rhel10-production-upgrade.md',
    target: 'docs/operations/rhel10-production-upgrade.md',
  },
  {
    source: 'docs/operations/rhel10-production-uninstall.md',
    target: 'docs/operations/rhel10-production-uninstall.md',
  },
  {
    source:
      'docs/operations/rhel10-production-single-node-self-contained-deploy.md',
    target:
      'docs/operations/rhel10-production-single-node-self-contained-deploy.md',
  },
  {
    source:
      'docs/operations/rhel10-production-single-node-self-contained-disconnected.md',
    target:
      'docs/operations/rhel10-production-single-node-self-contained-disconnected.md',
  },
  {
    source:
      'docs/operations/rhel10-production-single-node-self-contained-upgrade.md',
    target:
      'docs/operations/rhel10-production-single-node-self-contained-upgrade.md',
  },
  {
    source:
      'docs/operations/rhel10-production-single-node-self-contained-uninstall.md',
    target:
      'docs/operations/rhel10-production-single-node-self-contained-uninstall.md',
  },
  { source: 'containers/production/env', target: 'env' },
  { source: 'containers/production/keycloak', target: 'keycloak' },
  { source: 'containers/kong/kong.strict.yml', target: 'kong/kong.strict.yml' },
  {
    source: 'containers/kong/strict-app-client-subject.conf',
    target: 'kong/strict-app-client-subject.conf',
  },
  { source: 'containers/production/nginx', target: 'nginx' },
  { source: 'containers/production/sqlserver', target: 'sqlserver' },
  { source: 'containers/production/quadlet', target: 'quadlet' },
  { source: 'containers/production/bin', target: 'bin' },
  {
    source: 'openapi/hsa-person-lookup.yaml',
    target: 'openapi/hsa-person-lookup.yaml',
  },
  {
    source: 'scripts/keycloak-demo-users.mjs',
    target: 'scripts/keycloak-demo-users.mjs',
  },
  {
    source: 'scripts/release/ai-deployment-gate.mjs',
    target: 'scripts/ai-deployment-gate.mjs',
  },
  {
    source: 'scripts/release/ai-staging-live-probe.mjs',
    target: 'scripts/ai-staging-live-probe.mjs',
  },
]

function readNonEmpty(value) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function readJsonFile(filePath, fsImpl = fs) {
  return JSON.parse(fsImpl.readFileSync(filePath, 'utf8'))
}

function writeJsonFile(filePath, value, fsImpl = fs) {
  fsImpl.mkdirSync(path.dirname(filePath), { recursive: true })
  fsImpl.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`)
}

function writeTextFile(filePath, value, fsImpl = fs) {
  fsImpl.mkdirSync(path.dirname(filePath), { recursive: true })
  fsImpl.writeFileSync(filePath, value)
}

export function extractUnreleasedOperatorUpgradeNotes(content, filePath) {
  return parseOperatorUpgradeNotes(content, filePath).unreleased || undefined
}

export function readOperatorUpgradeNotes(
  filePath = DEFAULT_OPERATOR_UPGRADE_NOTES_PATH,
  fsImpl = fs,
) {
  if (typeof fsImpl.existsSync === 'function' && !fsImpl.existsSync(filePath)) {
    throw new Error(`Operator upgrade notes file is missing: ${filePath}.`)
  }

  let content
  try {
    content = fsImpl.readFileSync(filePath, 'utf8')
  } catch (error) {
    if (error?.code === 'ENOENT') {
      throw new Error(`Operator upgrade notes file is missing: ${filePath}.`)
    }
    throw error
  }

  return extractUnreleasedOperatorUpgradeNotes(content, filePath)
}

export function parseArgs(args) {
  const [command, ...rest] = args
  const options = {}

  for (let index = 0; index < rest.length; index += 1) {
    const arg = rest[index]
    if (!arg.startsWith('--')) {
      throw new Error(`Unexpected argument: ${arg}`)
    }
    const key = arg.slice(2)
    const value = rest[index + 1]
    if (!value || value.startsWith('--')) {
      throw new Error(`Missing value for --${key}.`)
    }
    options[key] = value
    index += 1
  }

  return { command, options }
}

function normalizeOwner(owner) {
  const normalized = readNonEmpty(owner)?.toLowerCase()
  if (!normalized) throw new Error('Repository owner is required.')
  return normalized
}

export function isStableReleaseRef(ref, refName) {
  return (
    /^refs\/tags\/v\d+\.\d+\.\d+$/u.test(ref ?? '') ||
    /^v\d+\.\d+\.\d+$/u.test(refName ?? '')
  )
}

export function stableVersionFromRef(ref, refName) {
  const value =
    readNonEmpty(refName) ?? String(ref ?? '').replace(/^refs\/tags\//u, '')
  const match = value.match(/^v(?<version>\d+\.\d+\.\d+)$/u)
  return match?.groups?.version
}

export function isMainRef(ref, refName) {
  return ref === 'refs/heads/main' || refName === 'main'
}

export function isReleaseRelevantPath(filePath) {
  return selectValidation({
    eventName: 'push',
    ref: 'refs/heads/main',
    commitSha: '0'.repeat(40),
    collection: { complete: true, files: [filePath] },
  }).releaseEligible
}

export function changedFilesFromText(content) {
  return String(content)
    .split(/\r?\n/u)
    .map(line => line.trim())
    .filter(Boolean)
}

export function readChangedFiles(options = {}) {
  return collectSelectionInput(options).collection.files.map(file =>
    typeof file === 'string' ? file : file.filename,
  )
}

function gitVersionValue(gitVersion, key, fallback) {
  return readNonEmpty(gitVersion?.[key]) ?? fallback
}

function versionWithoutBuildMetadata(version) {
  return version.replace(/\+.*/u, '')
}

function csv(values) {
  return values.join(',')
}

function createCandidatePlan(packageName, fileName, sha) {
  return {
    artifactPath: `${DEFAULT_RELEASE_OUTPUT_DIR}/candidates/${fileName}.oci.tar`,
    localRef: `localhost/kravhantering-release-candidates/${packageName}:sha-${sha}`,
  }
}

export function createReleasePlan(input = {}) {
  const env = input.env ?? process.env
  const cwd = input.cwd ?? process.cwd()
  const fsImpl = input.fsImpl ?? fs
  const gitVersion = input.gitVersion ?? {}
  const repository =
    readNonEmpty(input.repository) ?? readNonEmpty(env.GITHUB_REPOSITORY)
  const repositoryPathOwner = readNonEmpty(repository?.split('/')[0])
  const githubRepositoryOwner = readNonEmpty(env.GITHUB_REPOSITORY_OWNER)
  if (
    repositoryPathOwner &&
    githubRepositoryOwner &&
    normalizeOwner(repositoryPathOwner) !==
      normalizeOwner(githubRepositoryOwner)
  ) {
    throw new Error('GITHUB_REPOSITORY_OWNER does not match GITHUB_REPOSITORY.')
  }
  const repositoryOwner =
    readNonEmpty(input.repositoryOwner) ??
    githubRepositoryOwner ??
    repositoryPathOwner
  const owner = normalizeOwner(repositoryOwner)
  const sha =
    readNonEmpty(input.sha) ?? readNonEmpty(env.GITHUB_SHA) ?? 'unknown'
  const shortSha = sha.slice(0, 12)
  const ref = readNonEmpty(input.ref) ?? readNonEmpty(env.GITHUB_REF) ?? ''
  const refName =
    readNonEmpty(input.refName) ??
    readNonEmpty(env.GITHUB_REF_NAME) ??
    ref.replace(/^refs\/(?:heads|tags)\//u, '')
  const runId =
    readNonEmpty(input.runId) ?? readNonEmpty(env.GITHUB_RUN_ID) ?? 'local'
  const eventName =
    readNonEmpty(input.eventName) ??
    readNonEmpty(env.GITHUB_EVENT_NAME) ??
    'workflow_dispatch'
  const changedFiles = input.changedFiles ?? []
  const isStableRelease = isStableReleaseRef(ref, refName)
  const isMain = isMainRef(ref, refName)
  const selection = selectValidation({
    eventName,
    ref,
    commitSha: sha,
    collection: input.collection ?? {
      complete: Array.isArray(input.changedFiles),
      files: changedFiles,
    },
    preview: input.preview ?? false,
    workflow: 'container-release',
  })
  const hasRelevantChange = changedFiles.some(isReleaseRelevantPath)
  const shouldCreatePreviewRelease =
    !isStableRelease && selection.releaseEligible
  const rawVersion =
    (isStableRelease ? stableVersionFromRef(ref, refName) : undefined) ??
    gitVersionValue(gitVersion, 'FullSemVer', undefined) ??
    gitVersionValue(gitVersion, 'SemVer', undefined) ??
    '0.0.0-local'
  const version = versionWithoutBuildMetadata(rawVersion)
  const expectedDatabaseSchemaVersion =
    readNonEmpty(input.expectedDatabaseSchemaVersion) ??
    readExpectedDatabaseSchemaVersion({ cwd, env, fsImpl })
  const releaseTagName =
    isStableRelease || shouldCreatePreviewRelease ? `v${version}` : ''
  const appRuntimeImage = `ghcr.io/${owner}/${APP_RUNTIME_PACKAGE}`
  const dbJobImage = `ghcr.io/${owner}/${DB_JOB_PACKAGE}`
  const demoSeedImage = `ghcr.io/${owner}/${DEMO_SEED_PACKAGE}`
  const hsaDirectoryMockImage = `ghcr.io/${owner}/${HSA_DIRECTORY_MOCK_PACKAGE}`
  const hsaPersonLookupAdapterImage = `ghcr.io/${owner}/${HSA_PERSON_LOOKUP_ADAPTER_PACKAGE}`
  const hsaMtlsProvisionerImage = `ghcr.io/${owner}/${HSA_MTLS_PROVISIONER_PACKAGE}`
  const commitTags = [`main-${shortSha}`, `sha-${sha}`]
  const tags = isStableRelease
    ? [version]
    : shouldCreatePreviewRelease
      ? [version, ...commitTags]
      : commitTags
  const candidates = {
    appRuntime: createCandidatePlan(APP_RUNTIME_PACKAGE, 'app-runtime', sha),
    dbJob: createCandidatePlan(DB_JOB_PACKAGE, 'db-job', sha),
    demoSeed: createCandidatePlan(DEMO_SEED_PACKAGE, 'demo-seed', sha),
    hsaDirectoryMock: createCandidatePlan(
      HSA_DIRECTORY_MOCK_PACKAGE,
      'hsa-directory-mock',
      sha,
    ),
    hsaPersonLookupAdapter: createCandidatePlan(
      HSA_PERSON_LOOKUP_ADAPTER_PACKAGE,
      'hsa-person-lookup-adapter',
      sha,
    ),
    hsaMtlsProvisioner: createCandidatePlan(
      HSA_MTLS_PROVISIONER_PACKAGE,
      'hsa-mtls-provisioner',
      sha,
    ),
  }

  return {
    selection,
    appRuntimeImage,
    appRuntimePackage: APP_RUNTIME_PACKAGE,
    appRuntimeTags: tags.map(tag => `${appRuntimeImage}:${tag}`),
    buildImageTag: `${appRuntimeImage}:${tags[0]}`,
    candidates,
    changedFiles,
    commitSha: sha,
    createGitHubRelease: selection.releaseEligible,
    dbJobImage,
    dbJobPackage: DB_JOB_PACKAGE,
    dbJobTags: tags.map(tag => `${dbJobImage}:${tag}`),
    demoSeedImage,
    demoSeedPackage: DEMO_SEED_PACKAGE,
    demoSeedTags: tags.map(tag => `${demoSeedImage}:${tag}`),
    eventName,
    expectedDatabaseSchemaVersion,
    hasRelevantChange,
    hsaDirectoryMockImage,
    hsaDirectoryMockPackage: HSA_DIRECTORY_MOCK_PACKAGE,
    hsaDirectoryMockTags: tags.map(tag => `${hsaDirectoryMockImage}:${tag}`),
    hsaPersonLookupAdapterImage,
    hsaPersonLookupAdapterPackage: HSA_PERSON_LOOKUP_ADAPTER_PACKAGE,
    hsaPersonLookupAdapterTags: tags.map(
      tag => `${hsaPersonLookupAdapterImage}:${tag}`,
    ),
    hsaMtlsProvisionerImage,
    hsaMtlsProvisionerPackage: HSA_MTLS_PROVISIONER_PACKAGE,
    hsaMtlsProvisionerTags: tags.map(
      tag => `${hsaMtlsProvisionerImage}:${tag}`,
    ),
    isMain,
    isStableRelease,
    makeLatest: isStableRelease,
    owner,
    prerelease: shouldCreatePreviewRelease,
    ref,
    refName,
    releaseTagName,
    repository,
    runId,
    shouldCreatePreviewRelease,
    shortSha,
    tag: tags[0],
    tags,
    version,
  }
}

export function githubEnvLines(values) {
  return Object.entries(values).map(([key, value]) => `${key}=${value}`)
}

export function releasePlanEnv(plan) {
  return {
    APP_RUNTIME_CANDIDATE_ARTIFACT: plan.candidates.appRuntime.artifactPath,
    APP_RUNTIME_CANDIDATE_REF: plan.candidates.appRuntime.localRef,
    APP_RUNTIME_DESCRIPTION,
    APP_RUNTIME_IMAGE: plan.appRuntimeImage,
    APP_RUNTIME_PACKAGE: plan.appRuntimePackage,
    APP_RUNTIME_PRIMARY_TAG: plan.appRuntimeTags[0],
    APP_RUNTIME_PRIMARY_TAG_NAME: plan.tags[0],
    APP_RUNTIME_TAGS_CSV: csv(plan.appRuntimeTags),
    BUILD_COMMIT_SHA: plan.commitSha,
    BUILD_EXPECTED_DATABASE_SCHEMA_VERSION: plan.expectedDatabaseSchemaVersion,
    BUILD_IMAGE_TAG: plan.buildImageTag,
    BUILD_VERSION: plan.version,
    CONTAINER_STACK_RUN_ID: plan.runId,
    DB_JOB_DESCRIPTION,
    DB_JOB_CANDIDATE_ARTIFACT: plan.candidates.dbJob.artifactPath,
    DB_JOB_CANDIDATE_REF: plan.candidates.dbJob.localRef,
    DB_JOB_IMAGE: plan.dbJobImage,
    DB_JOB_PACKAGE: plan.dbJobPackage,
    DB_JOB_PRIMARY_TAG: plan.dbJobTags[0],
    DB_JOB_PRIMARY_TAG_NAME: plan.tags[0],
    DB_JOB_TAGS_CSV: csv(plan.dbJobTags),
    DEMO_SEED_DESCRIPTION,
    DEMO_SEED_CANDIDATE_ARTIFACT: plan.candidates.demoSeed.artifactPath,
    DEMO_SEED_CANDIDATE_REF: plan.candidates.demoSeed.localRef,
    DEMO_SEED_IMAGE: plan.demoSeedImage,
    DEMO_SEED_PACKAGE: plan.demoSeedPackage,
    DEMO_SEED_PRIMARY_TAG: plan.demoSeedTags[0],
    DEMO_SEED_PRIMARY_TAG_NAME: plan.tags[0],
    DEMO_SEED_TAGS_CSV: csv(plan.demoSeedTags),
    HSA_DIRECTORY_MOCK_DESCRIPTION,
    HSA_DIRECTORY_MOCK_CANDIDATE_ARTIFACT:
      plan.candidates.hsaDirectoryMock.artifactPath,
    HSA_DIRECTORY_MOCK_CANDIDATE_REF: plan.candidates.hsaDirectoryMock.localRef,
    HSA_DIRECTORY_MOCK_IMAGE: plan.hsaDirectoryMockImage,
    HSA_DIRECTORY_MOCK_PACKAGE: plan.hsaDirectoryMockPackage,
    HSA_DIRECTORY_MOCK_PRIMARY_TAG: plan.hsaDirectoryMockTags[0],
    HSA_DIRECTORY_MOCK_PRIMARY_TAG_NAME: plan.tags[0],
    HSA_DIRECTORY_MOCK_TAGS_CSV: csv(plan.hsaDirectoryMockTags),
    HSA_PERSON_LOOKUP_ADAPTER_DESCRIPTION:
      HSA_PERSON_LOOKUP_ADAPTER_DESCRIPTION,
    HSA_PERSON_LOOKUP_ADAPTER_CANDIDATE_ARTIFACT:
      plan.candidates.hsaPersonLookupAdapter.artifactPath,
    HSA_PERSON_LOOKUP_ADAPTER_CANDIDATE_REF:
      plan.candidates.hsaPersonLookupAdapter.localRef,
    HSA_PERSON_LOOKUP_ADAPTER_IMAGE: plan.hsaPersonLookupAdapterImage,
    HSA_PERSON_LOOKUP_ADAPTER_PACKAGE: plan.hsaPersonLookupAdapterPackage,
    HSA_PERSON_LOOKUP_ADAPTER_PRIMARY_TAG: plan.hsaPersonLookupAdapterTags[0],
    HSA_PERSON_LOOKUP_ADAPTER_PRIMARY_TAG_NAME: plan.tags[0],
    HSA_PERSON_LOOKUP_ADAPTER_TAGS_CSV: csv(plan.hsaPersonLookupAdapterTags),
    HSA_MTLS_PROVISIONER_CANDIDATE_ARTIFACT:
      plan.candidates.hsaMtlsProvisioner.artifactPath,
    HSA_MTLS_PROVISIONER_CANDIDATE_REF:
      plan.candidates.hsaMtlsProvisioner.localRef,
    HSA_MTLS_PROVISIONER_DESCRIPTION,
    HSA_MTLS_PROVISIONER_IMAGE: plan.hsaMtlsProvisionerImage,
    HSA_MTLS_PROVISIONER_PACKAGE: plan.hsaMtlsProvisionerPackage,
    HSA_MTLS_PROVISIONER_PRIMARY_TAG: plan.hsaMtlsProvisionerTags[0],
    HSA_MTLS_PROVISIONER_PRIMARY_TAG_NAME: plan.tags[0],
    HSA_MTLS_PROVISIONER_TAGS_CSV: csv(plan.hsaMtlsProvisionerTags),
    RELEASE_CREATE_GITHUB_RELEASE: String(plan.createGitHubRelease),
    RELEASE_IS_STABLE: String(plan.isStableRelease),
    RELEASE_MAKE_LATEST: String(plan.makeLatest),
    RELEASE_PRERELEASE: String(plan.prerelease),
    RELEASE_SMOKE_RUN_ID: plan.runId,
    RELEASE_TAG_NAME: plan.releaseTagName,
    RELEASE_VERSION: plan.version,
  }
}

function appendGithubEnv(filePath, values, fsImpl = fs) {
  if (!filePath) return
  const lines = githubEnvLines(values)
  fsImpl.appendFileSync(filePath, `${lines.join('\n')}\n`)
}

function readGitVersionFile(filePath, fsImpl = fs) {
  if (!filePath) return {}
  return readJsonFile(filePath, fsImpl)
}

function readChangedFilesFile(filePath, fsImpl = fs) {
  if (!filePath) return undefined
  return changedFilesFromText(fsImpl.readFileSync(filePath, 'utf8'))
}

function readCandidateIdentity(plan, candidateName, archivePath, options = {}) {
  if (!archivePath) return undefined
  const candidatePlan = plan.candidates?.[candidateName]
  if (!candidatePlan?.localRef) {
    throw new Error(`Release plan is missing ${candidateName} candidate data.`)
  }
  return {
    artifactPath: archivePath,
    localRef: candidatePlan.localRef,
    ...readOciArchiveIdentity(archivePath, options),
  }
}

export function extractBuildxManifestDigest(metadata) {
  const manifestDigest =
    readNonEmpty(metadata?.['containerimage.digest']) ??
    readNonEmpty(metadata?.containerimage?.digest)
  if (!manifestDigest) {
    throw new Error('Buildx metadata is missing containerimage.digest.')
  }
  return manifestDigest
}

export function extractBuildxImageId(metadata) {
  const descriptorAnnotations =
    metadata?.['containerimage.descriptor']?.annotations ??
    metadata?.containerimage?.descriptor?.annotations
  const imageId =
    readNonEmpty(metadata?.['containerimage.config.digest']) ??
    readNonEmpty(metadata?.containerimage?.config?.digest) ??
    readNonEmpty(metadata?.containerimage?.configDigest) ??
    readNonEmpty(descriptorAnnotations?.['config.digest'])
  if (!imageId) {
    throw new Error('Buildx metadata is missing containerimage.config.digest.')
  }
  return imageId
}

function descriptorBlobPath(digest) {
  const match = String(digest ?? '').match(
    /^(?<algorithm>[a-z0-9]+):(?<value>[a-f\d]+)$/u,
  )
  if (!match?.groups) {
    throw new Error(`OCI descriptor has an invalid digest: ${digest}.`)
  }
  return `blobs/${match.groups.algorithm}/${match.groups.value}`
}

export function isImageIndex(mediaType) {
  return (
    mediaType === 'application/vnd.oci.image.index.v1+json' ||
    mediaType === 'application/vnd.docker.distribution.manifest.list.v2+json'
  )
}

export function extractOciArchiveIdentity(index, readDescriptorJson) {
  if (
    index?.schemaVersion !== 2 ||
    !Array.isArray(index?.manifests) ||
    index.manifests.length !== 1
  ) {
    throw new Error(
      'OCI candidate archive must contain exactly one root descriptor.',
    )
  }
  const root = index.manifests[0]
  const platformDescriptors = isImageIndex(root.mediaType)
    ? readDescriptorJson(root).manifests
    : [root]
  if (!Array.isArray(platformDescriptors) || platformDescriptors.length === 0) {
    throw new Error('OCI candidate archive has no platform manifests.')
  }
  platformDescriptors.forEach((descriptor, index) => {
    if (
      descriptor === null ||
      typeof descriptor !== 'object' ||
      Array.isArray(descriptor)
    ) {
      throw new Error(
        `OCI platform descriptor at index ${index} must be an object.`,
      )
    }
    descriptorBlobPath(descriptor.digest)
    if (!readNonEmpty(descriptor.mediaType)) {
      throw new Error(
        `OCI platform descriptor at index ${index} has an invalid mediaType.`,
      )
    }
    if (!Number.isSafeInteger(descriptor.size) || descriptor.size < 0) {
      throw new Error(
        `OCI platform descriptor at index ${index} has an invalid size.`,
      )
    }
  })
  return {
    manifestDigest: root.digest,
    mediaType: root.mediaType,
    platformManifests: platformDescriptors.map(descriptor => ({
      digest: descriptor.digest,
      mediaType: descriptor.mediaType,
      ...(descriptor.platform ? { platform: descriptor.platform } : {}),
      size: descriptor.size,
    })),
    size: root.size,
  }
}

function readTarMember(archivePath, member, execFileSync) {
  let lastError
  for (const candidate of [member, `./${member}`]) {
    try {
      return execFileSync('tar', ['-xOf', archivePath, candidate], {
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      lastError = error
      // Archives may include or omit a leading "./".
    }
  }
  const detail =
    lastError instanceof Error ? lastError.message : String(lastError)
  throw new Error(
    `Unable to read OCI candidate archive ${archivePath} member ${member}: ${detail}`,
    { cause: lastError },
  )
}

export function readOciArchiveIdentity(archivePath, options = {}) {
  const execFileSync = options.execFileSync ?? childProcess.execFileSync
  const index = JSON.parse(
    readTarMember(archivePath, 'index.json', execFileSync),
  )
  const readManifest = ({ digest }) => {
    if (typeof digest !== 'string' || !MANIFEST_DIGEST_PATTERN.test(digest)) {
      throw new Error(`OCI descriptor has an invalid digest: ${digest}.`)
    }
    const bytes = readTarMember(
      archivePath,
      descriptorBlobPath(digest),
      execFileSync,
    )
    const actual = `sha256:${createHash('sha256').update(bytes).digest('hex')}`
    if (actual !== digest) {
      throw new Error(
        `OCI candidate archive ${archivePath} manifest does not match digest ${digest}.`,
      )
    }
    return bytes
  }
  const readIdentity = layout =>
    extractOciArchiveIdentity(layout, descriptor =>
      JSON.parse(readManifest(descriptor)),
    )
  const identity = readIdentity(index)
  const remaining = [...identity.platformManifests]
  const verified = new Set()
  while (remaining.length) {
    const descriptor = remaining.pop()
    const key = `${descriptor.mediaType} ${descriptor.digest}`
    if (verified.has(key)) continue
    verified.add(key)
    if (isImageIndex(descriptor.mediaType)) {
      const nested = readIdentity({
        schemaVersion: 2,
        manifests: [descriptor],
      })
      remaining.push(...nested.platformManifests)
    } else {
      readManifest(descriptor)
    }
  }
  return identity
}

function createImageMetadata(image, tags, buildxMetadata, candidateIdentity) {
  const manifestDigest = extractBuildxManifestDigest(buildxMetadata)
  const imageId = extractBuildxImageId(buildxMetadata)
  if (
    candidateIdentity &&
    candidateIdentity.manifestDigest !== manifestDigest
  ) {
    throw new Error(
      `OCI candidate digest ${candidateIdentity.manifestDigest} does not match Buildx digest ${manifestDigest}.`,
    )
  }
  return {
    ...(candidateIdentity ? { candidate: candidateIdentity } : {}),
    imageId,
    image,
    manifestDigest,
    manifestRef: `${image}@${manifestDigest}`,
    tags,
  }
}

export function createReleaseMetadata(
  plan,
  appBuildxMetadata,
  dbJobBuildxMetadata,
  hsaDirectoryMockBuildxMetadata,
  hsaPersonLookupAdapterBuildxMetadata,
  demoSeedBuildxMetadata,
  candidateIdentities = {},
  hsaMtlsProvisionerBuildxMetadata,
) {
  const testSupport = hsaDirectoryMockBuildxMetadata
    ? {
        hsaDirectoryMock: createImageMetadata(
          plan.hsaDirectoryMockImage,
          plan.hsaDirectoryMockTags,
          hsaDirectoryMockBuildxMetadata,
          candidateIdentities.hsaDirectoryMock,
        ),
      }
    : undefined
  const hsaIntegrationSupport =
    hsaPersonLookupAdapterBuildxMetadata || hsaMtlsProvisionerBuildxMetadata
      ? {
          ...(hsaPersonLookupAdapterBuildxMetadata
            ? {
                hsaPersonLookupAdapter: createImageMetadata(
                  plan.hsaPersonLookupAdapterImage,
                  plan.hsaPersonLookupAdapterTags,
                  hsaPersonLookupAdapterBuildxMetadata,
                  candidateIdentities.hsaPersonLookupAdapter,
                ),
              }
            : {}),
          ...(hsaMtlsProvisionerBuildxMetadata
            ? {
                hsaMtlsProvisioner: createImageMetadata(
                  plan.hsaMtlsProvisionerImage,
                  plan.hsaMtlsProvisionerTags,
                  hsaMtlsProvisionerBuildxMetadata,
                  candidateIdentities.hsaMtlsProvisioner,
                ),
              }
            : {}),
        }
      : undefined
  return {
    appRuntime: createImageMetadata(
      plan.appRuntimeImage,
      plan.appRuntimeTags,
      appBuildxMetadata,
      candidateIdentities.appRuntime,
    ),
    commitSha: plan.commitSha,
    database: {
      expectedSchemaVersion: plan.expectedDatabaseSchemaVersion,
    },
    dbJob: createImageMetadata(
      plan.dbJobImage,
      plan.dbJobTags,
      dbJobBuildxMetadata,
      candidateIdentities.dbJob,
    ),
    ...(demoSeedBuildxMetadata
      ? {
          demoSeed: createImageMetadata(
            plan.demoSeedImage,
            plan.demoSeedTags,
            demoSeedBuildxMetadata,
            candidateIdentities.demoSeed,
          ),
        }
      : {}),
    generatedAt: new Date().toISOString(),
    ...(hsaIntegrationSupport ? { hsaIntegrationSupport } : {}),
    releaseTagName: plan.releaseTagName,
    ...(testSupport ? { testSupport } : {}),
    version: plan.version,
  }
}

export function releaseMetadataEnv(metadata) {
  const values = {
    APP_RUNTIME_IMAGE_ID: metadata.appRuntime.imageId,
    APP_RUNTIME_MANIFEST_DIGEST: metadata.appRuntime.manifestDigest,
    APP_RUNTIME_MANIFEST_DIGEST_REF: metadata.appRuntime.manifestRef,
    DB_JOB_IMAGE_ID: metadata.dbJob.imageId,
    DB_JOB_MANIFEST_DIGEST: metadata.dbJob.manifestDigest,
    DB_JOB_MANIFEST_DIGEST_REF: metadata.dbJob.manifestRef,
  }
  const hsaDirectoryMock = metadata.testSupport?.hsaDirectoryMock
  if (hsaDirectoryMock) {
    values.HSA_DIRECTORY_MOCK_IMAGE_ID = hsaDirectoryMock.imageId
    values.HSA_DIRECTORY_MOCK_MANIFEST_DIGEST = hsaDirectoryMock.manifestDigest
    values.HSA_DIRECTORY_MOCK_MANIFEST_DIGEST_REF = hsaDirectoryMock.manifestRef
  }
  const hsaPersonLookupAdapter =
    metadata.hsaIntegrationSupport?.hsaPersonLookupAdapter
  if (hsaPersonLookupAdapter) {
    values.HSA_PERSON_LOOKUP_ADAPTER_IMAGE_ID = hsaPersonLookupAdapter.imageId
    values.HSA_PERSON_LOOKUP_ADAPTER_MANIFEST_DIGEST =
      hsaPersonLookupAdapter.manifestDigest
    values.HSA_PERSON_LOOKUP_ADAPTER_MANIFEST_DIGEST_REF =
      hsaPersonLookupAdapter.manifestRef
  }
  const hsaMtlsProvisioner = metadata.hsaIntegrationSupport?.hsaMtlsProvisioner
  if (hsaMtlsProvisioner) {
    values.HSA_MTLS_PROVISIONER_IMAGE_ID = hsaMtlsProvisioner.imageId
    values.HSA_MTLS_PROVISIONER_MANIFEST_DIGEST =
      hsaMtlsProvisioner.manifestDigest
    values.HSA_MTLS_PROVISIONER_MANIFEST_DIGEST_REF =
      hsaMtlsProvisioner.manifestRef
  }
  const demoSeed = metadata.demoSeed
  if (demoSeed) {
    values.DEMO_SEED_IMAGE_ID = demoSeed.imageId
    values.DEMO_SEED_MANIFEST_DIGEST = demoSeed.manifestDigest
    values.DEMO_SEED_MANIFEST_DIGEST_REF = demoSeed.manifestRef
  }
  return values
}

export function productionDeploymentMetadata(metadata) {
  const { demoSeed: _demoSeed, ...productionMetadata } = metadata ?? {}
  return productionMetadata
}

export function deploymentBundleBaseName(version) {
  const normalized = readNonEmpty(version) ?? '0.0.0-local'
  return `kravhantering-production-deploy-${normalized}`
}

export function deploymentBundleArchiveName(version) {
  return `${deploymentBundleBaseName(version)}.tar.gz`
}

function manifestRef(service) {
  if (!service?.image || !service.manifestDigest) return undefined
  return `${service.image}@${service.manifestDigest}`
}

function imageId(service) {
  return readNonEmpty(service?.imageId)
}

function serviceByName(stackLock, name) {
  return stackLock.services?.find(service => service.name === name)
}

export function createDeploymentBundleManifest({
  files = [],
  generatedAt,
  hsaIntegrationSupportLock,
  metadata,
  plan,
  stackLock,
  testSupportLock,
} = {}) {
  assertStackLockSchema(stackLock)
  if (hsaIntegrationSupportLock) {
    assertHsaIntegrationSupportLockSchema(hsaIntegrationSupportLock)
  }
  if (testSupportLock) {
    assertTestSupportLockSchema(testSupportLock)
  }
  const timestamp = readNonEmpty(generatedAt) ?? new Date().toISOString()
  const services = {
    appRuntime: serviceByName(stackLock, 'app-runtime'),
    dbJob: serviceByName(stackLock, 'db-job'),
    keycloak: serviceByName(stackLock, 'keycloak'),
    nginx: serviceByName(stackLock, 'nginx'),
    sqlserver: serviceByName(stackLock, 'sqlserver'),
  }
  const testSupportServices = testSupportLock
    ? {
        hsaDirectoryMock: serviceByName(testSupportLock, 'hsa-directory-mock'),
      }
    : undefined
  const hsaIntegrationSupportServices = hsaIntegrationSupportLock
    ? {
        hsaMtlsProvisioner: serviceByName(
          hsaIntegrationSupportLock,
          'hsa-mtls-provisioner',
        ),
        hsaPersonLookupAdapter: serviceByName(
          hsaIntegrationSupportLock,
          'hsa-person-lookup-adapter',
        ),
        kong: serviceByName(hsaIntegrationSupportLock, 'kong'),
      }
    : undefined

  return {
    schemaVersion: DEPLOYMENT_BUNDLE_SCHEMA_VERSION,
    name: deploymentBundleBaseName(plan.version),
    version: plan.version,
    commitSha: plan.commitSha,
    generatedAt: timestamp,
    sourceRelease: {
      tag: plan.releaseTagName,
      workflowRun: `https://github.com/${plan.repository}/actions/runs/${plan.runId}`,
    },
    images: {
      appRuntime:
        metadata.appRuntime?.manifestRef ?? manifestRef(services.appRuntime),
      dbJob: metadata.dbJob?.manifestRef ?? manifestRef(services.dbJob),
      nginx: manifestRef(services.nginx),
      sqlserver: manifestRef(services.sqlserver),
      keycloak: manifestRef(services.keycloak),
    },
    imageIds: {
      appRuntime: metadata.appRuntime?.imageId ?? imageId(services.appRuntime),
      dbJob: metadata.dbJob?.imageId ?? imageId(services.dbJob),
      nginx: imageId(services.nginx),
      sqlserver: imageId(services.sqlserver),
      keycloak: imageId(services.keycloak),
    },
    database: {
      expectedSchemaVersion:
        metadata.database?.expectedSchemaVersion ??
        plan.expectedDatabaseSchemaVersion,
    },
    ...(testSupportServices
      ? {
          testSupportImages: {
            hsaDirectoryMock:
              metadata.testSupport?.hsaDirectoryMock?.manifestRef ??
              manifestRef(testSupportServices.hsaDirectoryMock),
          },
          testSupportImageIds: {
            hsaDirectoryMock:
              metadata.testSupport?.hsaDirectoryMock?.imageId ??
              imageId(testSupportServices.hsaDirectoryMock),
          },
        }
      : {}),
    ...(hsaIntegrationSupportServices
      ? {
          hsaIntegrationSupportImages: {
            hsaMtlsProvisioner:
              metadata.hsaIntegrationSupport?.hsaMtlsProvisioner?.manifestRef ??
              manifestRef(hsaIntegrationSupportServices.hsaMtlsProvisioner),
            hsaPersonLookupAdapter:
              metadata.hsaIntegrationSupport?.hsaPersonLookupAdapter
                ?.manifestRef ??
              manifestRef(hsaIntegrationSupportServices.hsaPersonLookupAdapter),
            kong: manifestRef(hsaIntegrationSupportServices.kong),
          },
          hsaIntegrationSupportImageIds: {
            hsaMtlsProvisioner:
              metadata.hsaIntegrationSupport?.hsaMtlsProvisioner?.imageId ??
              imageId(hsaIntegrationSupportServices.hsaMtlsProvisioner),
            hsaPersonLookupAdapter:
              metadata.hsaIntegrationSupport?.hsaPersonLookupAdapter?.imageId ??
              imageId(hsaIntegrationSupportServices.hsaPersonLookupAdapter),
            kong: imageId(hsaIntegrationSupportServices.kong),
          },
        }
      : {}),
    supportedTopologies: ['app-node-tls', 'app-node-http', 'single-node'],
    files: [...files].sort(),
  }
}

function copyBundleEntry(entry, bundleRoot, options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const fsImpl = options.fsImpl ?? fs
  const source = path.resolve(cwd, entry.source)
  const target = path.resolve(bundleRoot, entry.target)

  fsImpl.mkdirSync(path.dirname(target), { recursive: true })
  fsImpl.cpSync(source, target, { recursive: true })
}

const MARKDOWN_IMAGE_PATTERN =
  /!\[[^\]\n]*\]\((?<target><[^>\n]+>|[^)\s\n]+)(?:\s+(?:"[^"]*"|'[^']*'))?\)/gu
const MARKDOWN_REMOTE_TARGET_PATTERN = /^[a-z][a-z0-9+.-]*:/iu

function normalizeBundleRelativePath(value) {
  const normalized = path.posix.normalize(String(value).replaceAll('\\', '/'))
  if (
    normalized === '.' ||
    normalized.startsWith('../') ||
    path.posix.isAbsolute(normalized)
  ) {
    return undefined
  }
  return normalized
}

function markdownImageTargets(content) {
  return [...String(content).matchAll(MARKDOWN_IMAGE_PATTERN)]
    .map(match => match.groups?.target?.trim())
    .filter(Boolean)
}

function markdownLocalAssetTarget(target) {
  let localTarget = target.trim()
  if (localTarget.startsWith('<') && localTarget.endsWith('>')) {
    localTarget = localTarget.slice(1, -1).trim()
  }

  localTarget = localTarget.replace(/[?#].*$/u, '')
  if (
    !localTarget ||
    localTarget.startsWith('/') ||
    localTarget.startsWith('#') ||
    MARKDOWN_REMOTE_TARGET_PATTERN.test(localTarget)
  ) {
    return undefined
  }
  return localTarget
}

export function resolveBundledMarkdownAssets(entry, content) {
  const sourcePath = normalizeBundleRelativePath(entry.source)
  const targetPath = normalizeBundleRelativePath(entry.target)
  if (!sourcePath?.endsWith('.md') || !targetPath?.endsWith('.md')) {
    return []
  }

  const assetsByTarget = new Map()
  const sourceDir = path.posix.dirname(sourcePath)
  const targetDir = path.posix.dirname(targetPath)

  for (const rawTarget of markdownImageTargets(content)) {
    const localTarget = markdownLocalAssetTarget(rawTarget)
    if (!localTarget) continue

    const source = normalizeBundleRelativePath(
      path.posix.join(sourceDir, localTarget),
    )
    const target = normalizeBundleRelativePath(
      path.posix.join(targetDir, localTarget),
    )
    if (!source || !target) {
      throw new Error(
        `Bundled Markdown asset link escapes the bundle root: ${rawTarget}`,
      )
    }
    if (source.startsWith('public/')) {
      throw new Error(
        `Bundled Markdown ${sourcePath} links to ${source}. Move release documentation images under docs/.`,
      )
    }
    assetsByTarget.set(target, { source, target })
  }

  return [...assetsByTarget.values()]
}

function copyBundleMarkdownAssets(entry, bundleRoot, options = {}) {
  if (!String(entry.source).endsWith('.md')) return

  const cwd = options.cwd ?? process.cwd()
  const fsImpl = options.fsImpl ?? fs
  const source = path.resolve(cwd, entry.source)
  const content = fsImpl.readFileSync(source, 'utf8')

  for (const asset of resolveBundledMarkdownAssets(entry, content)) {
    copyBundleEntry(asset, bundleRoot, { cwd, fsImpl })
  }
}

function copyOptionalFile(source, target, options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const fsImpl = options.fsImpl ?? fs
  const absoluteSource = path.resolve(cwd, source)
  if (!fsImpl.existsSync(absoluteSource)) return false

  const absoluteTarget = path.resolve(target)
  fsImpl.mkdirSync(path.dirname(absoluteTarget), { recursive: true })
  fsImpl.copyFileSync(absoluteSource, absoluteTarget)
  return true
}

function listFilesRecursive(root, options = {}) {
  const fsImpl = options.fsImpl ?? fs
  const files = []

  function visit(dir) {
    for (const entry of fsImpl.readdirSync(dir, { withFileTypes: true })) {
      const absolute = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        visit(absolute)
        continue
      }
      if (entry.isFile()) {
        files.push(path.relative(root, absolute).replaceAll(path.sep, '/'))
      }
    }
  }

  visit(root)
  return files.sort()
}

export function stageProductionDeploymentBundle(options = {}) {
  const cwd = options.cwd ?? process.cwd()
  const fsImpl = options.fsImpl ?? fs
  const outputDir =
    readNonEmpty(options.outputDir) ??
    path.join(DEFAULT_RELEASE_OUTPUT_DIR, 'deployment')
  const plan = options.plan
  const metadata = options.metadata
  const stackLock = options.stackLock
  const hsaIntegrationSupportLock = options.hsaIntegrationSupportLock
  const testSupportLock = options.testSupportLock

  if (!plan || !metadata || !stackLock) {
    throw new Error('plan, metadata and stackLock are required.')
  }
  if (options.cleanupContractPath && !readNonEmpty(options.cleanupSourcePath)) {
    throw new Error('--cleanup-source is required with --cleanup-contract.')
  }

  const sourceNotesContent =
    options.sourceNotesContent ??
    fsImpl.readFileSync(
      path.resolve(cwd, DEFAULT_OPERATOR_UPGRADE_NOTES_PATH),
      'utf8',
    )
  parseOperatorUpgradeNotes(sourceNotesContent)
  const bundleName = deploymentBundleBaseName(plan.version)
  const bundleRoot = path.resolve(cwd, outputDir, bundleName)
  fsImpl.rmSync(bundleRoot, { force: true, recursive: true })
  fsImpl.mkdirSync(bundleRoot, { recursive: true })

  for (const entry of DEPLOYMENT_BUNDLE_STATIC_ENTRIES) {
    copyBundleEntry(entry, bundleRoot, { cwd, fsImpl })
    copyBundleMarkdownAssets(entry, bundleRoot, { cwd, fsImpl })
  }
  writeTextFile(
    path.join(bundleRoot, DEFAULT_OPERATOR_UPGRADE_NOTES_PATH),
    sourceNotesContent,
    fsImpl,
  )
  generateHsaPersonLookupSwaggerUi({
    fsImpl,
    openapiPath: path.resolve(cwd, 'openapi/hsa-person-lookup.yaml'),
    outputDir: path.join(bundleRoot, 'api-docs/hsa-person-lookup'),
  })

  const demoUsersDocument = buildDemoUsersDocument(
    readJsonFile(path.resolve(cwd, DEFAULT_DEV_REALM_PATH), fsImpl),
    { generatedAt: options.generatedAt },
  )
  writeJsonFile(
    path.join(bundleRoot, DEFAULT_DEMO_USERS_PATH),
    demoUsersDocument,
    fsImpl,
  )

  const dynamicFiles = [
    [options.stackLockPath, 'container-stack.lock.json'],
    [
      options.hsaIntegrationSupportLockPath,
      'container-hsa-integration-support.lock.json',
    ],
    [options.testSupportLockPath, 'container-test-support.lock.json'],
    [options.buildJsonPath, 'public/build.json'],
    [options.hashesPath, 'hashes.sha256'],
  ]
  const sbomDir = readNonEmpty(options.sbomDir)
  if (sbomDir) {
    dynamicFiles.push(
      [
        path.join(sbomDir, 'app-runtime.spdx.json'),
        'sbom/app-runtime.spdx.json',
      ],
      [path.join(sbomDir, 'db-job.spdx.json'), 'sbom/db-job.spdx.json'],
      [
        path.join(sbomDir, 'hsa-mtls-provisioner.spdx.json'),
        'sbom/hsa-mtls-provisioner.spdx.json',
      ],
      [
        path.join(sbomDir, 'hsa-person-lookup-adapter.spdx.json'),
        'sbom/hsa-person-lookup-adapter.spdx.json',
      ],
      [
        path.join(sbomDir, 'hsa-directory-mock.spdx.json'),
        'sbom/hsa-directory-mock.spdx.json',
      ],
    )
  }

  for (const [source, target] of dynamicFiles) {
    if (!readNonEmpty(source)) continue
    copyOptionalFile(source, path.join(bundleRoot, target), { cwd, fsImpl })
  }
  writeJsonFile(
    path.join(bundleRoot, 'release-metadata.json'),
    productionDeploymentMetadata(metadata),
    fsImpl,
  )

  const filesBeforeManifest = listFilesRecursive(bundleRoot, { fsImpl })
  const manifest = createDeploymentBundleManifest({
    files: [...filesBeforeManifest, 'DEPLOYMENT-MANIFEST.json'],
    generatedAt: options.generatedAt,
    hsaIntegrationSupportLock,
    metadata,
    plan,
    stackLock,
    testSupportLock,
  })
  if (options.cleanupContractPath) {
    const contract = verifyCleanupCompatibilityContract(
      readJsonFile(path.resolve(cwd, options.cleanupContractPath), fsImpl),
      manifest,
      stackLock,
      [readJsonFile(path.resolve(cwd, options.cleanupSourcePath), fsImpl)],
    )
    writeJsonFile(
      path.join(bundleRoot, 'cleanup-compatibility.json'),
      contract,
      fsImpl,
    )
    writeJsonFile(
      path.join(bundleRoot, 'cleanup-source.json'),
      contract.sources[0],
      fsImpl,
    )
    manifest.files.push('cleanup-compatibility.json', 'cleanup-source.json')
    manifest.files.sort()
    manifest.cleanup = {
      imageId: contract.imageId,
      manifestDigest: contract.manifestDigest,
      contract: 'cleanup-compatibility.json',
    }
  }
  writeJsonFile(
    path.join(bundleRoot, 'DEPLOYMENT-MANIFEST.json'),
    manifest,
    fsImpl,
  )

  return {
    archiveName: deploymentBundleArchiveName(plan.version),
    bundleName,
    bundleRoot,
    files: listFilesRecursive(bundleRoot, { fsImpl }),
    manifest,
  }
}

function parseJsonText(content, fallback) {
  try {
    return JSON.parse(content)
  } catch {
    return fallback
  }
}

function cleanSingleLine(value) {
  return String(value ?? '')
    .replace(/\s+/gu, ' ')
    .trim()
}

function encodePathSegment(value) {
  return encodeURIComponent(String(value))
}

function repositoryPackageUrl(plan, packageName) {
  return `https://github.com/${plan.repository}/pkgs/container/${encodePathSegment(packageName)}`
}

function packageTagFallbackUrls(plan, packageName, tags = []) {
  const fallbackUrl = repositoryPackageUrl(plan, packageName)
  return Object.fromEntries(tags.map(tag => [tag, fallbackUrl]))
}

export function packageVersionUrlFromVersions(
  plan,
  packageName,
  versions,
  tag,
) {
  if (!Array.isArray(versions)) return undefined
  const match = versions.find(version =>
    version?.metadata?.container?.tags?.includes(tag),
  )
  const packageVersionId =
    match?.id === undefined || match?.id === null
      ? undefined
      : readNonEmpty(String(match.id))
  if (packageVersionId) {
    return (
      `https://github.com/${plan.repository}/pkgs/container/` +
      `${encodePathSegment(packageName)}/${packageVersionId}` +
      `?tag=${encodeURIComponent(tag)}`
    )
  }
  return readNonEmpty(match?.html_url) ?? readNonEmpty(match?.package_html_url)
}

export function packageTagUrlsFromVersions(
  plan,
  packageName,
  versions,
  tags = [],
) {
  return Object.fromEntries(
    tags.map(tag => [
      tag,
      packageVersionUrlFromVersions(plan, packageName, versions, tag) ??
        repositoryPackageUrl(plan, packageName),
    ]),
  )
}

export function resolvePackageTagUrls(
  plan,
  packageName,
  tags = [],
  options = {},
) {
  const normalizedTags = tags.filter(Boolean)
  if (
    !plan.repository ||
    !plan.owner ||
    !packageName ||
    normalizedTags.length === 0
  ) {
    return {}
  }

  const owner = encodePathSegment(plan.owner)
  const packageSegment = encodePathSegment(packageName)
  const endpoints = [
    `/orgs/${owner}/packages/container/${packageSegment}/versions?per_page=100`,
    `/users/${owner}/packages/container/${packageSegment}/versions?per_page=100`,
  ]

  for (const endpoint of endpoints) {
    try {
      const versions = parseJsonText(
        execText('gh', ['api', endpoint], options),
        [],
      )
      return packageTagUrlsFromVersions(
        plan,
        packageName,
        versions,
        normalizedTags,
      )
    } catch {
      // Fall back below when the package API is unavailable for this token.
    }
  }

  return packageTagFallbackUrls(plan, packageName, normalizedTags)
}

export function resolvePackageVersionUrl(plan, packageName, tag, options = {}) {
  return resolvePackageTagUrls(plan, packageName, [tag], options)[tag]
}

function imageTagUrls(imageRefs = [], rawTags = [], rawTagUrls = {}) {
  return Object.fromEntries(
    imageRefs.map((imageRef, index) => {
      const rawTag = rawTags[index] ?? imageRef.split(':').at(-1)
      return [imageRef, rawTagUrls[rawTag]]
    }),
  )
}

export function withReleasePackageUrls(plan, metadata, options = {}) {
  const rawTags = plan.tags ?? []
  const appRuntimePackage = plan.appRuntimePackage ?? APP_RUNTIME_PACKAGE
  const dbJobPackage = plan.dbJobPackage ?? DB_JOB_PACKAGE
  const demoSeedPackage = plan.demoSeedPackage ?? DEMO_SEED_PACKAGE
  const hsaDirectoryMockPackage =
    plan.hsaDirectoryMockPackage ?? HSA_DIRECTORY_MOCK_PACKAGE
  const hsaPersonLookupAdapterPackage =
    plan.hsaPersonLookupAdapterPackage ?? HSA_PERSON_LOOKUP_ADAPTER_PACKAGE
  const hsaMtlsProvisionerPackage =
    plan.hsaMtlsProvisionerPackage ?? HSA_MTLS_PROVISIONER_PACKAGE
  const appRuntimeTagUrls = resolvePackageTagUrls(
    plan,
    appRuntimePackage,
    rawTags,
    options,
  )
  const dbJobTagUrls = resolvePackageTagUrls(
    plan,
    dbJobPackage,
    rawTags,
    options,
  )
  const demoSeed = metadata.demoSeed
  const demoSeedTagUrls = demoSeed
    ? resolvePackageTagUrls(plan, demoSeedPackage, rawTags, options)
    : {}
  const hsaDirectoryMock = metadata.testSupport?.hsaDirectoryMock
  const hsaDirectoryMockTagUrls = hsaDirectoryMock
    ? resolvePackageTagUrls(plan, hsaDirectoryMockPackage, rawTags, options)
    : {}
  const hsaPersonLookupAdapter =
    metadata.hsaIntegrationSupport?.hsaPersonLookupAdapter
  const hsaPersonLookupAdapterTagUrls = hsaPersonLookupAdapter
    ? resolvePackageTagUrls(
        plan,
        hsaPersonLookupAdapterPackage,
        rawTags,
        options,
      )
    : {}
  const hsaMtlsProvisioner = metadata.hsaIntegrationSupport?.hsaMtlsProvisioner
  const hsaMtlsProvisionerTagUrls = hsaMtlsProvisioner
    ? resolvePackageTagUrls(plan, hsaMtlsProvisionerPackage, rawTags, options)
    : {}
  return {
    ...metadata,
    appRuntime: {
      ...metadata.appRuntime,
      tagUrls: imageTagUrls(
        metadata.appRuntime.tags,
        rawTags,
        appRuntimeTagUrls,
      ),
    },
    dbJob: {
      ...metadata.dbJob,
      tagUrls: imageTagUrls(metadata.dbJob.tags, rawTags, dbJobTagUrls),
    },
    ...(demoSeed
      ? {
          demoSeed: {
            ...demoSeed,
            tagUrls: imageTagUrls(demoSeed.tags, rawTags, demoSeedTagUrls),
          },
        }
      : {}),
    ...(hsaDirectoryMock
      ? {
          testSupport: {
            ...metadata.testSupport,
            hsaDirectoryMock: {
              ...hsaDirectoryMock,
              tagUrls: imageTagUrls(
                hsaDirectoryMock.tags,
                rawTags,
                hsaDirectoryMockTagUrls,
              ),
            },
          },
        }
      : {}),
    ...(hsaPersonLookupAdapter || hsaMtlsProvisioner
      ? {
          hsaIntegrationSupport: {
            ...metadata.hsaIntegrationSupport,
            ...(hsaMtlsProvisioner
              ? {
                  hsaMtlsProvisioner: {
                    ...hsaMtlsProvisioner,
                    tagUrls: imageTagUrls(
                      hsaMtlsProvisioner.tags,
                      rawTags,
                      hsaMtlsProvisionerTagUrls,
                    ),
                  },
                }
              : {}),
            ...(hsaPersonLookupAdapter
              ? {
                  hsaPersonLookupAdapter: {
                    ...hsaPersonLookupAdapter,
                    tagUrls: imageTagUrls(
                      hsaPersonLookupAdapter.tags,
                      rawTags,
                      hsaPersonLookupAdapterTagUrls,
                    ),
                  },
                }
              : {}),
          },
        }
      : {}),
  }
}

function renderDemonstrationContainerImagesSection(plan, metadata) {
  const demoSeed = metadata.demoSeed
  if (!demoSeed) return []

  return [
    '',
    '## Demonstration Container Images',
    '',
    'These images are explicit opt-in support for disposable demonstration or test environments and are not part of the production runtime topology.',
    '',
    ...renderContainerImageBlock(
      plan.demoSeedPackage ?? DEMO_SEED_PACKAGE,
      DEMO_SEED_DESCRIPTION,
      demoSeed,
    ),
  ]
}

function isSameReleaseKind(plan, release) {
  const isPrerelease = release?.isPrerelease === true
  return plan.prerelease ? isPrerelease : !isPrerelease
}

export function selectPreviousReleaseTag(plan, releases = []) {
  if (!plan.releaseTagName) return undefined
  const match = releases.find(
    release =>
      release?.tagName &&
      release.tagName !== plan.releaseTagName &&
      release.isDraft !== true &&
      isSameReleaseKind(plan, release),
  )
  return readNonEmpty(match?.tagName)
}

export function readPublishedGitHubReleases(plan, options = {}) {
  if (!plan.repository) return []
  const output = execText(
    'gh',
    [
      'release',
      'list',
      '--repo',
      plan.repository,
      '--limit',
      '100',
      '--exclude-drafts',
      '--json',
      'tagName,isPrerelease,isDraft,publishedAt',
    ],
    options,
  )
  const releases = parseJsonText(output, [])
  return Array.isArray(releases) ? releases : []
}

export function readGeneratedReleaseNotes(plan, previousTagName, options = {}) {
  if (!plan.releaseTagName || !previousTagName) return undefined
  const output = execText(
    'gh',
    [
      'api',
      `repos/${plan.repository}/releases/generate-notes`,
      '--method',
      'POST',
      '-f',
      `tag_name=${plan.releaseTagName}`,
      '-f',
      `target_commitish=${plan.commitSha}`,
      '-f',
      `previous_tag_name=${previousTagName}`,
      '-f',
      'configuration_file_path=.github/release.yml',
    ],
    options,
  )
  const response = parseJsonText(output, {})
  return readNonEmpty(response?.body)
}

export function createReleaseChangelog(plan, options = {}) {
  if (!plan.releaseTagName) {
    return {
      commits: [],
      generatedNotes: undefined,
      generatedNotesNotice: undefined,
      previousTagName: undefined,
    }
  }

  let previousTagName
  let generatedNotes
  let generatedNotesNotice

  try {
    previousTagName = selectPreviousReleaseTag(
      plan,
      readPublishedGitHubReleases(plan, options),
    )
  } catch (error) {
    generatedNotesNotice = `GitHub release lookup was unavailable: ${cleanSingleLine(error instanceof Error ? error.message : error)}`
  }

  if (!previousTagName) {
    generatedNotesNotice =
      generatedNotesNotice ??
      `No previous ${plan.prerelease ? 'preview' : 'stable'} GitHub Release was found.`
    return {
      commits: [],
      generatedNotes,
      generatedNotesNotice,
      previousTagName,
    }
  }

  try {
    generatedNotes = readGeneratedReleaseNotes(plan, previousTagName, options)
  } catch (error) {
    generatedNotesNotice = `GitHub-generated release notes were unavailable: ${cleanSingleLine(error instanceof Error ? error.message : error)}`
  }

  return {
    commits: [],
    generatedNotes,
    generatedNotesNotice,
    previousTagName,
  }
}

function renderGeneratedNotesSection(changelog) {
  const generatedNotes = readNonEmpty(changelog?.generatedNotes)
  if (generatedNotes) {
    return /^##\s+What's Changed\b/mu.test(generatedNotes)
      ? generatedNotes
      : `## What's Changed\n\n${generatedNotes}`
  }

  const notice = readNonEmpty(changelog?.generatedNotesNotice)
  if (!notice) return undefined

  return `## What's Changed\n\n${notice}`
}

function codeLink(value, url) {
  const code = `\`${value}\``
  return url ? `[${code}](${url})` : code
}

function releaseAssetDownloadUrl(plan, assetName) {
  if (!plan.repository || !plan.releaseTagName) return undefined
  return (
    `https://github.com/${plan.repository}/releases/download/` +
    `${encodePathSegment(plan.releaseTagName)}/${encodePathSegment(assetName)}`
  )
}

function renderContainerImageBlock(packageName, description, imageMetadata) {
  return [
    `### ${packageName}`,
    '',
    description,
    '',
    ...imageMetadata.tags.map(
      imageRef => `- ${codeLink(imageRef, imageMetadata.tagUrls?.[imageRef])}`,
    ),
    '',
    'Immutable manifest digest reference:',
    '',
    `- \`${imageMetadata.manifestRef}\``,
    '',
  ]
}

function renderTestSupportContainerImagesSection(plan, metadata) {
  const hsaDirectoryMock = metadata.testSupport?.hsaDirectoryMock
  if (!hsaDirectoryMock) return []

  return [
    '',
    '## Test Support Container Images',
    '',
    'These images support the test-only `single-node-demo` topology and are not part of the production runtime topology.',
    '',
    ...renderContainerImageBlock(
      plan.hsaDirectoryMockPackage ?? HSA_DIRECTORY_MOCK_PACKAGE,
      HSA_DIRECTORY_MOCK_DESCRIPTION,
      hsaDirectoryMock,
    ),
  ]
}

function renderHsaIntegrationSupportContainerImagesSection(plan, metadata) {
  const hsaPersonLookupAdapter =
    metadata.hsaIntegrationSupport?.hsaPersonLookupAdapter
  const hsaMtlsProvisioner = metadata.hsaIntegrationSupport?.hsaMtlsProvisioner
  if (!hsaPersonLookupAdapter && !hsaMtlsProvisioner) return []

  return [
    '',
    '## HSA Integration Support Container Images',
    '',
    'These images support optional Kong plus adapter HSA person lookup topology and are not part of the required production runtime topology.',
    '',
    ...(hsaMtlsProvisioner
      ? renderContainerImageBlock(
          plan.hsaMtlsProvisionerPackage ?? HSA_MTLS_PROVISIONER_PACKAGE,
          HSA_MTLS_PROVISIONER_DESCRIPTION,
          hsaMtlsProvisioner,
        )
      : []),
    ...(hsaPersonLookupAdapter
      ? renderContainerImageBlock(
          plan.hsaPersonLookupAdapterPackage ??
            HSA_PERSON_LOOKUP_ADAPTER_PACKAGE,
          HSA_PERSON_LOOKUP_ADAPTER_DESCRIPTION,
          hsaPersonLookupAdapter,
        )
      : []),
  ]
}

function renderOperatorUpgradeNotesSection(plan, operatorUpgradeNotes) {
  const notes = readNonEmpty(operatorUpgradeNotes)
  if (!notes) return undefined
  const linkedNotes = linkPublishedOperatorUpgradeNotes(notes, plan)
  return `## Operator Upgrade Notes\n\n${linkedNotes}`
}

export function renderReleaseNotes(
  plan,
  metadata,
  _hashesContent,
  changelog,
  operatorUpgradeNotes,
) {
  const generatedNotesSection = renderGeneratedNotesSection(changelog)
  const operatorUpgradeNotesSection = renderOperatorUpgradeNotesSection(
    plan,
    operatorUpgradeNotes,
  )
  const deploymentArchive = deploymentBundleArchiveName(plan.version)
  const deploymentChecksum = `${deploymentArchive}.sha256`
  const lines = [
    ...(generatedNotesSection ? [generatedNotesSection, ''] : []),
    ...(operatorUpgradeNotesSection ? [operatorUpgradeNotesSection, ''] : []),
    '## Container Images',
    '',
    ...renderContainerImageBlock(
      plan.appRuntimePackage ?? APP_RUNTIME_PACKAGE,
      APP_RUNTIME_DESCRIPTION,
      metadata.appRuntime,
    ),
    ...renderContainerImageBlock(
      plan.dbJobPackage ?? DB_JOB_PACKAGE,
      DB_JOB_DESCRIPTION,
      metadata.dbJob,
    ),
    ...renderDemonstrationContainerImagesSection(plan, metadata),
    ...renderHsaIntegrationSupportContainerImagesSection(plan, metadata),
    ...renderTestSupportContainerImagesSection(plan, metadata),
    '',
    '## Production Deployment Bundle',
    '',
    'The rootless Podman Quadlet deployment archive passes production smoke validation before promotion.',
    '',
    `- ${codeLink(deploymentArchive, releaseAssetDownloadUrl(plan, deploymentArchive))}`,
    `- ${codeLink(deploymentChecksum, releaseAssetDownloadUrl(plan, deploymentChecksum))}`,
    '',
  ]

  return `${lines.join('\n')}`
}

function execText(command, args, options = {}) {
  const execFileSync = options.execFileSync ?? childProcess.execFileSync
  return execFileSync(command, args, {
    cwd: options.cwd,
    encoding: 'utf8',
    env: { ...process.env, ...options.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
}

function runCommand(command, args, options = {}) {
  const spawnSync = options.spawnSync ?? childProcess.spawnSync
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    stdio: options.stdio ?? 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with ${result.status}`)
  }
}

export function ensureGitTag(plan, options = {}) {
  if (!plan.releaseTagName) return 'skipped'
  const existing = (() => {
    try {
      return execText(
        'git',
        ['rev-parse', `${plan.releaseTagName}^{}`],
        options,
      )
    } catch {
      return undefined
    }
  })()

  if (existing) {
    if (existing !== plan.commitSha) {
      throw new Error(
        `Release tag ${plan.releaseTagName} already points at ${existing}, not ${plan.commitSha}.`,
      )
    }
    return 'exists'
  }

  runCommand('git', ['tag', plan.releaseTagName, plan.commitSha], options)
  runCommand('git', ['push', 'origin', plan.releaseTagName], options)
  return 'created'
}

/* v8 ignore start -- CLI dispatch and file/subprocess orchestration. */
export async function main(args, dependencies = {}) {
  const consoleObj = dependencies.consoleObj ?? console
  const fsImpl = dependencies.fsImpl ?? fs
  const env = dependencies.env ?? process.env
  try {
    const { command, options } = parseArgs(args)

    if (command === 'plan') {
      const gitVersion = readGitVersionFile(options['gitversion-json'], fsImpl)
      const changedFiles = readChangedFilesFile(
        options['changed-files'],
        fsImpl,
      )
      const selectionInput = changedFiles
        ? {
            collection: { complete: true, files: changedFiles },
            preview: false,
          }
        : collectSelectionInput({ ...dependencies, env, fsImpl })
      const plan = createReleasePlan({
        ...selectionInput,
        changedFiles: selectionInput.collection.files.map(file =>
          typeof file === 'string' ? file : file.filename,
        ),
        env,
        gitVersion,
      })
      writeJsonFile(options.output, plan, fsImpl)
      appendGithubEnv(options['github-env'], releasePlanEnv(plan), fsImpl)
      consoleObj.log(`Wrote ${options.output}`)
      return 0
    }

    if (command === 'identities' || command === 'digests') {
      const plan = readJsonFile(options.plan, fsImpl)
      const hsaDirectoryMockBuildxMetadata = options[
        'hsa-directory-mock-metadata'
      ]
        ? readJsonFile(options['hsa-directory-mock-metadata'], fsImpl)
        : undefined
      const hsaPersonLookupAdapterBuildxMetadata = options[
        'hsa-person-lookup-adapter-metadata'
      ]
        ? readJsonFile(options['hsa-person-lookup-adapter-metadata'], fsImpl)
        : undefined
      const hsaMtlsProvisionerBuildxMetadata = options[
        'hsa-mtls-provisioner-metadata'
      ]
        ? readJsonFile(options['hsa-mtls-provisioner-metadata'], fsImpl)
        : undefined
      const demoSeedBuildxMetadata = options['demo-seed-metadata']
        ? readJsonFile(options['demo-seed-metadata'], fsImpl)
        : undefined
      const candidateOptions = {
        execFileSync: dependencies.execFileSync,
      }
      const candidateIdentities = {
        appRuntime: readCandidateIdentity(
          plan,
          'appRuntime',
          options['app-artifact'],
          candidateOptions,
        ),
        dbJob: readCandidateIdentity(
          plan,
          'dbJob',
          options['db-job-artifact'],
          candidateOptions,
        ),
        demoSeed: readCandidateIdentity(
          plan,
          'demoSeed',
          options['demo-seed-artifact'],
          candidateOptions,
        ),
        hsaDirectoryMock: readCandidateIdentity(
          plan,
          'hsaDirectoryMock',
          options['hsa-directory-mock-artifact'],
          candidateOptions,
        ),
        hsaPersonLookupAdapter: readCandidateIdentity(
          plan,
          'hsaPersonLookupAdapter',
          options['hsa-person-lookup-adapter-artifact'],
          candidateOptions,
        ),
        ...(options['hsa-mtls-provisioner-artifact']
          ? {
              hsaMtlsProvisioner: readCandidateIdentity(
                plan,
                'hsaMtlsProvisioner',
                options['hsa-mtls-provisioner-artifact'],
                candidateOptions,
              ),
            }
          : {}),
      }
      const metadata = createReleaseMetadata(
        plan,
        readJsonFile(options['app-metadata'], fsImpl),
        readJsonFile(options['db-job-metadata'], fsImpl),
        hsaDirectoryMockBuildxMetadata,
        hsaPersonLookupAdapterBuildxMetadata,
        demoSeedBuildxMetadata,
        candidateIdentities,
        hsaMtlsProvisionerBuildxMetadata,
      )
      writeJsonFile(options.output, metadata, fsImpl)
      appendGithubEnv(
        options['github-env'],
        releaseMetadataEnv(metadata),
        fsImpl,
      )
      consoleObj.log(`Wrote ${options.output}`)
      return 0
    }

    if (command === 'notes') {
      const plan = readJsonFile(options.plan, fsImpl)
      const metadata = withReleasePackageUrls(
        plan,
        readJsonFile(options.metadata, fsImpl),
        {
          cwd: dependencies.cwd,
          env,
          execFileSync: dependencies.execFileSync,
        },
      )
      const hashes = fsImpl.existsSync(options.hashes)
        ? fsImpl.readFileSync(options.hashes, 'utf8')
        : ''
      const changelog = createReleaseChangelog(plan, {
        cwd: dependencies.cwd,
        env,
        execFileSync: dependencies.execFileSync,
      })
      const operatorUpgradeNotes = extractUnreleasedOperatorUpgradeNotes(
        readCommittedOperatorNotes(plan, dependencies),
      )
      writeTextFile(
        options.output,
        renderReleaseNotes(
          plan,
          metadata,
          hashes,
          changelog,
          operatorUpgradeNotes,
        ),
        fsImpl,
      )
      consoleObj.log(`Wrote ${options.output}`)
      return 0
    }

    if (command === 'bundle') {
      if (
        options['cleanup-contract'] &&
        !readNonEmpty(options['cleanup-source'])
      )
        throw new Error('--cleanup-source is required with --cleanup-contract.')
      const plan = readJsonFile(options.plan, fsImpl)
      const metadata = readJsonFile(options.metadata, fsImpl)
      const stackLock = readJsonFile(options['stack-lock'], fsImpl)
      const hsaIntegrationSupportLock = options['hsa-integration-support-lock']
        ? readJsonFile(options['hsa-integration-support-lock'], fsImpl)
        : undefined
      const testSupportLock = options['test-support-lock']
        ? readJsonFile(options['test-support-lock'], fsImpl)
        : undefined
      const result = stageProductionDeploymentBundle({
        sourceNotesContent: readCommittedOperatorNotes(plan, dependencies),
        cleanupContractPath: options['cleanup-contract'],
        cleanupSourcePath: options['cleanup-source'],
        buildJsonPath: options['build-json'],
        cwd: dependencies.cwd,
        fsImpl,
        generatedAt: options['generated-at'],
        hashesPath: options.hashes,
        hsaIntegrationSupportLock,
        hsaIntegrationSupportLockPath: options['hsa-integration-support-lock'],
        metadata,
        metadataPath: options.metadata,
        outputDir: options['output-dir'],
        plan,
        sbomDir: options['sbom-dir'],
        stackLock,
        stackLockPath: options['stack-lock'],
        testSupportLock,
        testSupportLockPath: options['test-support-lock'],
      })
      consoleObj.log(
        `Staged ${path.relative(dependencies.cwd ?? process.cwd(), result.bundleRoot)}`,
      )
      return 0
    }

    if (command === 'ensure-tag') {
      const plan = readJsonFile(options.plan, fsImpl)
      const result = ensureGitTag(plan, {
        cwd: dependencies.cwd,
        env,
        execFileSync: dependencies.execFileSync,
        spawnSync: dependencies.spawnSync,
      })
      consoleObj.log(`Release tag ${result}.`)
      return 0
    }

    consoleObj.error(USAGE)
    return 1
  } catch (error) {
    consoleObj.error(error instanceof Error ? error.message : String(error))
    consoleObj.error(USAGE)
    return 1
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  process.exitCode = await main(process.argv.slice(2))
}
/* v8 ignore stop */
