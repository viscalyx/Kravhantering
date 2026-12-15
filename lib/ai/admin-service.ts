import { createHash } from 'node:crypto'
import { observeAdministrationReadback } from '@/lib/dal/observed-administration-write'
import type { SqlServerEntityManager } from '@/lib/db'
import { reportSqlFailure } from '@/lib/http/safe-errors'
import {
  aiControlFailure,
  recordAiControl,
} from '@/lib/observability/ai-control-observation'
import {
  conflictError,
  internalError,
  isRequirementsServiceError,
  notFoundError,
  validationError,
} from '@/lib/requirements/errors'
import type { AiAdminBlocker } from './admin-blockers'
import type {
  AiCapability,
  CreateAiConnection,
  SaveAiAttestation,
  SaveAiModelRevision,
  SaveAiRunProfile,
} from './admin-contracts'
import {
  AI_FINANCIAL_UNSUPPORTED,
  type AiConnectionFinancialStatus,
  AiFinancialRequestError,
  type AiManagementCredentialMetadata,
} from './financial-contracts'
import {
  type AiModelVerificationAttempt,
  AiModelVerificationAttemptError,
  type AiModelVerificationAttemptStore,
} from './model-verification-attempts'
import {
  type AiModelVerificationPayload,
  aiModelVerificationSnapshotSchema,
} from './model-verification-payload'
import type { AiRunProfileKey } from './profile-resolver'
import type {
  AiProviderSecretAvailability,
  AiProviderSecretVersionMetadata,
} from './provider-secret-service'
import { AI_ADMIN_FUNCTIONAL_PROBE_VERSION } from './provider-secret-service'
import { requireAiReasoningConfiguration } from './reasoning'
import { assertAiStagingLiveVerificationAllowed } from './staging-live-policy'

export type {
  AiAdminBlocker,
  AiAdminBlockerCode,
  AiAdminBlockerField,
} from './admin-blockers'
export {
  AI_ADMIN_BLOCKER_CODES,
  AI_ADMIN_BLOCKER_FIELDS,
} from './admin-blockers'

export interface AiAdminConnectionSummary {
  administrationName: string
  configurationVersion: number
  id: string
  lifecycleStatus:
    | 'active'
    | 'draft'
    | 'retired'
    | 'suspended'
    | 'verification_required'
  operationalHealth: 'degraded' | 'healthy' | 'unavailable' | 'unknown'
  publicName: string
  revisionToken: string
}

export interface AiAdminStoredConnectionDetail
  extends AiAdminConnectionSummary {
  activeSecret: AiProviderSecretAvailability
  adapterKey: string
  adapterVersion: string
  agentRuntimeKey: string | null
  agentRuntimeVersion: string | null
  attestation: AiAdminAttestationRecord | null
  attestationDraft: AiAdminAttestationRecord | null
  authenticationType:
    | 'mtls'
    | 'none'
    | 'oauth2_client_credentials'
    | 'static_secret'
  blockers: readonly AiAdminBlocker[]
  connectionEvidenceId: string | null
  dataPolicySummary: string
  description: string | null
  egressPolicyKey: string
  endpointUrl: string
  maximumConcurrency: number
  models: readonly AiAdminModelRecord[]
  tlsPolicyKey: string
}

export interface AiAdminConnectionDetail extends AiAdminStoredConnectionDetail {
  adapterAvailability: AiAdminAdapterAvailability
  pendingVerifications?: readonly AiModelVerificationAttempt<AiModelVerificationPayload>[]
}

export interface AiAdminAttestationRecord extends SaveAiAttestation {
  id: string
  revisionNumber: number
  revisionToken: string
  status: 'draft' | 'expired' | 'revoked' | 'superseded' | 'valid'
}

export interface AiAdminModelRevisionRecord {
  agentRuntimeVersion: string | null
  connectionConfigurationVersion: number
  declaredCapabilities: AiCapability
  discoveredCapabilities: AiCapability | null
  externalModelId: string
  externalModelVersion: string | null
  id: string
  profileCompatibility: Readonly<
    Record<AiRunProfileKey, AiAdminProfileCompatibility>
  > | null
  reasoning: import('./reasoning').AiReasoningConfiguration | null
  revisionNumber: number
  revisionToken: string
  status: 'ended' | 'new_revision_required' | 'verified'
  testSuiteVersion: string | null
  verifiedAt: string | null
  verifiedCapabilities: AiCapability | null
}

export interface AiAdminModelRecord {
  description: string | null
  id: string
  name: string
  revisions: readonly AiAdminModelRevisionRecord[]
  revisionToken: string
}

export interface AiAdminRunProfileRecord {
  administrativeStatus: 'active' | 'blocked' | 'paused' | 'unconfigured'
  blockers: readonly AiAdminBlocker[]
  configurationStatus: 'blocked' | 'configured' | 'unconfigured'
  configurationVersion: number
  id: string
  inactivityTimeBudgetSeconds: number
  maximumBufferedEvents: number
  maximumOutputBytes: number
  maximumOutputTokens: number
  maximumRetainedMemoryBytes: number
  modelRevisionId: string | null
  operationalStatus: 'enabled' | 'suspended'
  profileKey: AiRunProfileKey
  queueCapacity: number
  revisionToken: string
  totalTimeBudgetSeconds: number
}

export function deriveAiRunProfileAdministrativeStatus(
  profile: Pick<
    AiAdminRunProfileRecord,
    'configurationStatus' | 'modelRevisionId' | 'operationalStatus'
  >,
): AiAdminRunProfileRecord['administrativeStatus'] {
  if (profile.modelRevisionId === null) return 'unconfigured'
  if (profile.operationalStatus === 'suspended') return 'paused'
  return profile.configurationStatus === 'configured' ? 'active' : 'blocked'
}

export interface AiAdminHealthProbeResult {
  failureCategory: string | null
  health: 'degraded' | 'healthy' | 'unavailable'
  invalidationScope: 'connection' | 'model' | 'none'
}

export type AiAdminVerificationOutcome =
  | 'inconclusive'
  | 'not_checked'
  | 'not_verified'
  | 'verified'

export interface AiAdminCapabilityVerification {
  diagnosticCode: string | null
  failureCategory: string | null
  outcome: AiAdminVerificationOutcome
}

export interface AiAdminModelVerificationCandidate {
  externalModelId: string
  externalModelVersion: string | null
  reasoning: import('./reasoning').AiReasoningConfiguration
}

export interface AiAdminProfileCompatibility {
  diagnosticCode: string | null
  failureCategory: string | null
  missingCapabilities: readonly (keyof AiCapability)[]
  outcome: AiAdminVerificationOutcome
  supported: boolean
}

export interface AiAdminCandidateVerificationResult {
  baseline: AiAdminCapabilityVerification
  canonicalExternalModelVersion: string | null
  capabilities: Readonly<
    Record<keyof AiCapability, AiAdminCapabilityVerification>
  >
  connection: AiAdminCapabilityVerification
  profileCompatibility: Readonly<
    Record<AiRunProfileKey, AiAdminProfileCompatibility>
  >
  reasoning: import('./reasoning').AiReasoningConfiguration
  saveable: boolean
  testSuiteVersion: string
}

export interface AiAdminCandidateVerificationAttemptResult
  extends AiAdminCandidateVerificationResult {
  attemptExpiresAt: string | null
  attemptId: string | null
}

export type AiAdminVerificationCheck =
  | 'baseline_model_access'
  | 'connection_authentication'
  | 'summary'
  | `capability:${keyof AiCapability}`
  | `profile:${AiRunProfileKey}`

export interface AiAdminVerificationProgress {
  check: AiAdminVerificationCheck
  diagnosticCode: string | null
  failureCategory: string | null
  outcome: AiAdminVerificationOutcome
  state: 'completed' | 'running'
}

export interface AiAdminLivePathExternalResult {
  adapterType: string
  adapterVersion: string
  executionId: string
  externalLiveCallMade: boolean
  failureCategory: string | null
  outcome: 'failed' | 'passed'
  testSuiteVersion: string
}

export interface AiAdminLivePathVerificationResult
  extends AiAdminLivePathExternalResult {
  aiConnectionId: string
  aiConnectionModelRevisionId: string
  aiRunProfileConfigurationVersion: number
  aiRunProfileId: string
  connectionRevisionToken: string
  modelRevisionToken: string
  profileToken: string
}

export interface AiAdminLivePathSelection {
  adapterType: string
  adapterVersion: string
  aiConnectionId: string
  aiConnectionModelRevisionId: string
  aiRunProfileConfigurationVersion: number
  aiRunProfileId: string
  connectionRevisionToken: string
  expectedEnvironmentId: string
  modelRevisionToken: string
  profileKey: AiRunProfileKey
  profileToken: string
}

export interface AiAdminCatalogItem {
  capabilities: AiCapability
  capabilitySupport?: AiAdminCapabilitySupportMap
  externalModelId: string
  externalModelVersion: string | null
  inputPricePerMillionTokens: AiAdminCatalogPrice | null
  modelProviderName: string | null
  name: string
  outputPricePerMillionTokens: AiAdminCatalogPrice | null
}

export type AiAdminCapabilitySupport = 'supported' | 'unsupported' | 'unknown'

export type AiAdminCapabilitySupportMap = Readonly<
  Record<keyof AiCapability, AiAdminCapabilitySupport>
>

export interface AiAdminCatalogPrice {
  amount: string
  currency: string
}

export type AiAdminAdapterAvailability =
  | { available: true }
  | { available: false; reason: 'adapter_not_registered' }

export interface AiAdminExternalOperations {
  adapterAvailability(
    connection: Readonly<
      Pick<AiAdminStoredConnectionDetail, 'adapterKey' | 'adapterVersion'>
    >,
  ): AiAdminAdapterAvailability
  authorizeConnectionTarget(
    connection: Readonly<AiAdminConnectionDetail>,
  ): Promise<boolean>
  authorizeRunProfile(
    connection: Readonly<AiAdminConnectionDetail>,
    profileKey: AiRunProfileKey,
  ): Promise<
    | 'authorized'
    | 'data_policy_blocked'
    | 'data_policy_missing'
    | 'egress_policy_blocked'
  >
  fetchCatalog(
    connection: Readonly<AiAdminConnectionDetail>,
  ): Promise<readonly AiAdminCatalogItem[]>
  financial?: {
    capabilities(
      connection: Readonly<AiAdminConnectionDetail>,
    ): import('./financial-contracts').AiFinancialCapabilities
    fetch(
      connection: Readonly<AiAdminConnectionDetail>,
      signal: AbortSignal,
    ): Promise<readonly import('./financial-contracts').AiFinancialResult[]>
    activateManagement(
      connection: Readonly<AiAdminConnectionDetail>,
      secretVersionId: string,
      signal: AbortSignal,
      beforeCommit: import('./provider-secret-service').AiProviderSecretBeforeCommit,
    ): Promise<void>
  }
  probeHealth(
    connection: Readonly<AiAdminConnectionDetail>,
    revision: Readonly<AiAdminModelRevisionRecord>,
  ): Promise<Readonly<AiAdminHealthProbeResult>>
  verifyLivePath(
    connection: Readonly<AiAdminConnectionDetail>,
    revision: Readonly<AiAdminModelRevisionRecord>,
    selection: Readonly<AiAdminLivePathSelection>,
  ): Promise<Readonly<AiAdminLivePathExternalResult>>
  verifyModelCandidate(
    connection: Readonly<AiAdminConnectionDetail>,
    candidate: Readonly<AiAdminModelVerificationCandidate>,
    options: Readonly<{
      onProgress?: (
        progress: Readonly<AiAdminVerificationProgress>,
      ) => Promise<void> | void
      signal: AbortSignal
    }>,
  ): Promise<Readonly<AiAdminCandidateVerificationResult>>
  verifySecretCandidate(
    connection: Readonly<AiAdminConnectionDetail>,
    context: Readonly<{ connectionId: string; secretVersionId: string }>,
    plaintext: string,
  ): Promise<void>
}

export interface AiAdminSecretOperations {
  activateCandidate(input: {
    connection: Readonly<AiAdminConnectionDetail>
    connectionConfigurationVersion: number
    connectionId: string
    connectionRevisionToken: string
    secretVersionId: string
  }): Promise<AiProviderSecretVersionMetadata>
  availabilities(
    connectionIds: readonly string[],
  ): Promise<ReadonlyMap<string, AiProviderSecretAvailability>>
  availability(connectionId: string): Promise<AiProviderSecretAvailability>
  confirmRevocation(input: {
    connectionId: string
    secretVersionId: string
  }): Promise<AiProviderSecretVersionMetadata>
  deleteCandidate(input: {
    connectionId: string
    secretVersionId: string
  }): Promise<boolean>
  writeCandidate(input: {
    connectionId: string
    plaintext: string
  }): Promise<AiProviderSecretVersionMetadata>
}

export interface AiAdminActivationSnapshot {
  attestationRevisionToken: string | null
  connection: AiAdminStoredConnectionDetail
  connectionEvidenceId: string | null
  modelRevision: AiAdminModelRevisionRecord | null
  profile: AiAdminRunProfileRecord
  secretVersionId: string | null
}

export interface AiAdminStore {
  activateConnection(input: {
    attestationId: string
    attestationRevisionToken: string
    connectionEvidenceId: string
    connectionId: string
    connectionRevisionToken: string
    modelRevisionId: string
    modelRevisionToken: string
    secretVersionId: string | null
  }): Promise<AiAdminConnectionSummary | null>
  createConnection(
    input: CreateAiConnection,
  ): Promise<AiAdminStoredConnectionDetail>
  deleteModelRevision(input: {
    connectionId: string
    modelRevisionId: string
    revisionToken: string
  }): Promise<boolean>
  discardAttestationDraft(input: {
    connectionId: string
    currentAttestationRevisionToken: string
    draftAttestationId: string
    draftAttestationRevisionToken: string
  }): Promise<boolean>
  endModelRevision(input: {
    connectionId: string
    modelRevisionId: string
    revisionToken: string
  }): Promise<AiAdminModelRevisionRecord | null>
  getConnection(
    connectionId: string,
  ): Promise<AiAdminStoredConnectionDetail | null>
  getModelRevisionConnection(
    modelRevisionId: string,
  ): Promise<AiAdminStoredConnectionDetail | null>
  getRunProfileSnapshot(
    profileKey: AiRunProfileKey,
  ): Promise<AiAdminActivationSnapshot | null>
  listConnections(): Promise<readonly AiAdminConnectionSummary[]>
  listRunProfiles(): Promise<readonly AiAdminRunProfileRecord[]>
  recordHealth(input: {
    connectionConfigurationVersion: number
    connectionId: string
    connectionRevisionToken: string
    health: 'degraded' | 'healthy' | 'unavailable'
    invalidationScope: 'connection' | 'model' | 'none'
    modelRevisionId: string
    modelRevisionToken: string
  }): Promise<AiAdminStoredConnectionDetail>
  saveAttestation(input: {
    attestation: SaveAiAttestation
    connectionId: string
    currentAttestationRevisionToken: string | null
    makeValid: boolean
  }): Promise<AiAdminAttestationRecord>
  saveModelRevision(input: {
    connection: AiAdminStoredConnectionDetail
    connectionId: string
    modelRevision: SaveAiModelRevision
    verification(
      manager: SqlServerEntityManager,
    ): Promise<Readonly<AiAdminCandidateVerificationResult>>
  }): Promise<AiAdminModelRecord>
  saveRunProfile(input: {
    profileKey: AiRunProfileKey
    profile: SaveAiRunProfile
  }): Promise<AiAdminRunProfileRecord>
  setConnectionLifecycle(input: {
    connectionId: string
    revisionToken: string
    status: 'retired' | 'suspended'
  }): Promise<AiAdminConnectionSummary | null>
  setRunProfileOperationalStatus(input: {
    profileKey: AiRunProfileKey
    revisionToken: string
    status: 'enabled' | 'suspended'
  }): Promise<AiAdminRunProfileRecord | null>
  updateConnection(input: {
    connection: CreateAiConnection
    connectionId: string
    revisionToken: string
  }): Promise<AiAdminStoredConnectionDetail | null>
}

export interface AiAdminAuditDetail {
  changedFields?: readonly string[]
  details?: Record<
    string,
    import('@/lib/auth/audit').SecurityEventDetailValue | null | undefined
  >
  operation:
    | 'activate'
    | 'create'
    | 'delete'
    | 'discard'
    | 'probe'
    | 'retire'
    | 'rotate'
    | 'save'
    | 'suspend'
    | 'update'
    | 'verify'
    | 'view'
  resourceId: string
  resourceType:
    | 'ai_connection'
    | 'ai_connection_attestation'
    | 'ai_connection_model'
    | 'ai_connection_model_revision'
    | 'ai_provider_secret'
    | 'ai_management_credential'
    | 'ai_financial_status'
    | 'ai_run_profile'
}

/** Transactional callers run any returned external delivery only after commit. */
export type AiAdminAudit =
  import('@/lib/audit/committed-mutation').MutationAudit<
    [
      detail: Readonly<AiAdminAuditDetail>,
      executor?: import('./provider-secret-service').AiProviderSecretMutationExecutor,
    ]
  >

function completeAttestation(attestation: SaveAiAttestation): boolean {
  return (
    attestation.responsibleOrganizationUnitReference !== null &&
    attestation.purpose !== null &&
    attestation.maximumInformationClass !== null &&
    attestation.isPersonalDataProcessed !== null &&
    attestation.providerName !== null &&
    attestation.subprocessors !== null &&
    attestation.processingRegions !== null &&
    attestation.processingRegions.length > 0 &&
    attestation.isTrainingAllowed !== null &&
    attestation.maximumRetentionDays !== null &&
    attestation.incidentResponseReference !== null &&
    attestation.decisionReference !== null &&
    attestation.reviewedAt !== null
  )
}

function currentAttestation(attestation: SaveAiAttestation): boolean {
  if (!attestation.reviewedAt) return false
  const now = Date.now()
  const reviewedAt = Date.parse(attestation.reviewedAt)
  const reviewDueAt = attestation.reviewDueAt
    ? Date.parse(attestation.reviewDueAt)
    : null
  return (
    Number.isFinite(reviewedAt) &&
    reviewedAt <= now &&
    (reviewDueAt === null ||
      (Number.isFinite(reviewDueAt) && reviewDueAt > now))
  )
}

function connectionBlockers(
  connection: AiAdminStoredConnectionDetail,
): AiAdminBlocker[] {
  return [...connection.blockers]
}

function profileActivationBlockers(
  snapshot: AiAdminActivationSnapshot,
): AiAdminBlocker[] {
  return [
    ...connectionBlockers(snapshot.connection),
    ...(snapshot.connection.lifecycleStatus === 'active'
      ? []
      : [{ code: 'connection_inactive' as const }]),
    ...(snapshot.modelRevision?.status === 'verified'
      ? []
      : [{ code: 'model_revision_unverified' as const }]),
    ...snapshot.profile.blockers,
  ]
}

function activationConflict(): never {
  throw conflictError(
    'AI administration state changed. Reload and try again.',
    {
      blocker: 'optimistic_concurrency_conflict',
    },
  )
}

function assertNoBlockers(blockers: readonly AiAdminBlocker[]): void {
  if (blockers.length > 0) {
    throw validationError('AI configuration cannot be activated.', {
      blockers,
    })
  }
}

function modelVerificationFingerprint(
  connection: AiAdminStoredConnectionDetail,
  candidate: Pick<
    AiModelVerificationPayload['candidate'],
    | 'modelId'
    | 'modelToken'
    | 'reasoning'
    | 'externalModelId'
    | 'externalModelVersion'
  >,
  testSuiteVersion: string,
): string {
  return fingerprint({
    connection: {
      adapterKey: connection.adapterKey,
      adapterVersion: connection.adapterVersion,
      agentRuntimeKey: connection.agentRuntimeKey,
      agentRuntimeVersion: connection.agentRuntimeVersion,
      authenticationType: connection.authenticationType,
      configurationVersion: connection.configurationVersion,
      egressPolicyKey: connection.egressPolicyKey,
      endpointUrl: connection.endpointUrl,
      tlsPolicyKey: connection.tlsPolicyKey,
    },
    model: {
      modelId: candidate.modelId?.toLowerCase() ?? null,
      modelToken: candidate.modelToken?.toLowerCase() ?? null,
      reasoning: requireAiReasoningConfiguration(candidate.reasoning),
      externalModelId: candidate.externalModelId,
      externalModelVersion: candidate.externalModelVersion,
    },
    testSuiteVersion,
  })
}

function fingerprint(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}

function livePathActivationFence(snapshot: AiAdminActivationSnapshot): string {
  const connection = snapshot.connection
  const modelRevision = snapshot.modelRevision
  return fingerprint({
    attestationRevisionToken: snapshot.attestationRevisionToken,
    connection: {
      activeSecretVersionId: connection.activeSecret.available
        ? connection.activeSecret.secretVersionId
        : null,
      adapterKey: connection.adapterKey,
      adapterVersion: connection.adapterVersion,
      agentRuntimeKey: connection.agentRuntimeKey,
      agentRuntimeVersion: connection.agentRuntimeVersion,
      authenticationType: connection.authenticationType,
      blockers: connection.blockers,
      configurationVersion: connection.configurationVersion,
      dataPolicySummary: connection.dataPolicySummary,
      egressPolicyKey: connection.egressPolicyKey,
      endpointUrl: connection.endpointUrl,
      id: connection.id,
      lifecycleStatus: connection.lifecycleStatus,
      maximumConcurrency: connection.maximumConcurrency,
      revisionToken: connection.revisionToken,
      tlsPolicyKey: connection.tlsPolicyKey,
    },
    connectionEvidenceId: snapshot.connectionEvidenceId,
    modelRevision,
    profile: snapshot.profile,
    secretVersionId: snapshot.secretVersionId,
  })
}

function isCurrentLivePathActivation(
  expected: AiAdminActivationSnapshot,
  current: AiAdminActivationSnapshot,
): boolean {
  return (
    current.connection.lifecycleStatus === 'active' &&
    current.modelRevision?.status === 'verified' &&
    current.profile.operationalStatus === 'enabled' &&
    current.profile.configurationStatus === 'configured' &&
    current.profile.blockers.length === 0 &&
    profileActivationBlockers(current).length === 0 &&
    livePathActivationFence(current) === livePathActivationFence(expected)
  )
}

export interface AiAdminManagementOperations {
  metadata(connectionId: string): Promise<AiManagementCredentialMetadata>
  remove(connectionId: string, secretVersionId: string): Promise<void>
  write(connectionId: string, plaintext: string): Promise<void>
}

export class AiConnectionAdministrationService {
  readonly #management?: AiAdminManagementOperations
  readonly #audit: AiAdminAudit
  readonly #external: AiAdminExternalOperations
  readonly #secrets: AiAdminSecretOperations
  readonly #store: AiAdminStore
  readonly #verificationAttempts: AiModelVerificationAttemptStore<
    AiModelVerificationPayload,
    SqlServerEntityManager
  >

  constructor(input: {
    management?: AiAdminManagementOperations
    audit: AiAdminAudit
    external: AiAdminExternalOperations
    secrets: AiAdminSecretOperations
    store: AiAdminStore
    verificationAttempts: AiModelVerificationAttemptStore<
      AiModelVerificationPayload,
      SqlServerEntityManager
    >
  }) {
    this.#audit = input.audit
    this.#management = input.management
    this.#external = input.external
    this.#secrets = input.secrets
    this.#store = input.store
    this.#verificationAttempts = input.verificationAttempts
  }

  async #withSecretAvailability(
    connection: AiAdminStoredConnectionDetail,
    resolvedAvailability?: AiProviderSecretAvailability,
  ): Promise<AiAdminConnectionDetail> {
    const activeSecret =
      connection.authenticationType === 'none'
        ? connection.activeSecret
        : (resolvedAvailability ??
          (await this.#secrets.availability(connection.id)))
    const secretMissing =
      connection.authenticationType !== 'none' && !activeSecret.available
    const blockers = connection.blockers.filter(
      blocker => blocker.code !== 'active_secret_missing' || secretMissing,
    )
    if (
      secretMissing &&
      !blockers.some(blocker => blocker.code === 'active_secret_missing')
    ) {
      const verificationIndex = blockers.findIndex(
        blocker =>
          blocker.code === 'connection_verification_missing' ||
          blocker.code === 'model_revision_unverified',
      )
      blockers.splice(
        verificationIndex === -1 ? blockers.length : verificationIndex,
        0,
        { code: 'active_secret_missing' },
      )
    }
    return {
      ...connection,
      activeSecret,
      adapterAvailability: this.#external.adapterAvailability(connection),
      blockers,
    }
  }

  async #assertAuthorizedTarget(
    connection: AiAdminConnectionDetail,
  ): Promise<void> {
    if (!(await this.#external.authorizeConnectionTarget(connection))) {
      throw validationError('The AI connection target is not authorized.', {
        blockers: [{ code: 'egress_policy_blocked' }],
      })
    }
  }

  async #assertAuthorizedProfile(
    connection: AiAdminConnectionDetail,
    profileKey: AiRunProfileKey,
  ): Promise<void> {
    const result = await this.#external.authorizeRunProfile(
      connection,
      profileKey,
    )
    if (result !== 'authorized') {
      throw validationError(
        'The AI run profile trust policy is not satisfied.',
        {
          blockers: [{ code: result }],
        },
      )
    }
  }

  listConnections(): Promise<readonly AiAdminConnectionSummary[]> {
    return this.#store.listConnections()
  }

  async listRunProfiles(): Promise<readonly AiAdminRunProfileRecord[]> {
    return this.#store.listRunProfiles()
  }

  async #getConnectionDetail(
    connectionId: string,
  ): Promise<AiAdminConnectionDetail> {
    const connection = await this.#store.getConnection(connectionId)
    if (!connection) throw notFoundError('AI connection not found.')
    return this.#withSecretAvailability(connection)
  }

  async getConnection(connectionId: string): Promise<AiAdminConnectionDetail> {
    return {
      ...(await this.#getConnectionDetail(connectionId)),
      pendingVerifications: await this.#verificationAttempts.list(connectionId),
    }
  }

  async getFinancialStatus(
    connectionId: string,
    signal: AbortSignal,
  ): Promise<AiConnectionFinancialStatus> {
    const connection = await this.#getConnectionDetail(connectionId)
    const capabilities =
      this.#external.financial?.capabilities(connection) ??
      AI_FINANCIAL_UNSUPPORTED
    const results =
      (await this.#external.financial?.fetch(connection, signal)) ?? []
    const managementCredential = (await this.#management?.metadata(
      connectionId,
    )) ?? { active: null, candidates: [] }
    const current = await this.#getConnectionDetail(connectionId)
    const status = {
      capabilities,
      managementCredential,
      results:
        current.configurationVersion === connection.configurationVersion
          ? results
          : results.map(result => ({
              ...result,
              binding: null,
              state: 'temporary_error' as const,
              snapshot: null,
              lastSuccessfulAt: null,
            })),
    }
    await this.#audit({
      operation: 'probe',
      resourceId: connectionId,
      resourceType: 'ai_financial_status',
      details: {
        outcomes: status.results
          .map(result => `${result.operation.scope}:${result.state}`)
          .join(','),
      },
    })
    await this.#audit({
      operation: 'view',
      resourceId: connectionId,
      resourceType: 'ai_financial_status',
    })
    return status
  }

  async writeManagementCredential(
    connectionId: string,
    plaintext: string,
  ): Promise<void> {
    const connection = await this.#getConnectionDetail(connectionId)
    if (
      !this.#management ||
      !this.#external.financial
        ?.capabilities(connection)
        .operations.some(item => item.credentialPurpose === 'management')
    ) {
      throw validationError(
        'Management credentials are unsupported for this adapter.',
      )
    }
    await this.#management.write(connectionId, plaintext)
  }

  async verifyManagementCredential(
    connectionId: string,
    secretVersionId: string,
    signal: AbortSignal,
  ): Promise<void> {
    const connection = await this.#getConnectionDetail(connectionId)
    if (!this.#external.financial)
      throw validationError(
        'Management credentials are unsupported for this adapter.',
      )
    try {
      await this.#external.financial.activateManagement(
        connection,
        secretVersionId,
        signal,
        executor =>
          this.#audit(
            {
              operation: 'activate',
              resourceId: connectionId,
              resourceType: 'ai_management_credential',
            },
            executor,
          ),
      )
    } catch (error) {
      await this.#audit({
        operation: 'verify',
        resourceId: connectionId,
        resourceType: 'ai_management_credential',
        details: { outcome: 'failed' },
      })
      if (error instanceof AiFinancialRequestError)
        throw validationError('Management credential verification failed.', {
          reason: error.code,
        })
      throw error
    }
  }

  async removeManagementCredential(
    connectionId: string,
    secretVersionId: string,
  ): Promise<void> {
    await this.#getConnectionDetail(connectionId)
    if (!this.#management)
      throw validationError('Management credentials are unavailable.')
    await this.#management.remove(connectionId, secretVersionId)
  }

  async createConnection(
    input: CreateAiConnection,
  ): Promise<AiAdminConnectionDetail> {
    const saved = await this.#store.createConnection(input)
    return this.#presentSavedConnection(saved)
  }

  async updateConnection(input: {
    connection: CreateAiConnection
    connectionId: string
    revisionToken: string
  }): Promise<AiAdminConnectionDetail> {
    const stored = await this.#store.updateConnection(input)
    if (!stored) activationConflict()
    return this.#presentSavedConnection(stored)
  }

  #presentSavedConnection(
    saved: AiAdminStoredConnectionDetail,
  ): Promise<AiAdminConnectionDetail> {
    if (saved.authenticationType !== 'none') observeAdministrationReadback()
    return this.#withSecretAvailability(saved)
  }

  async saveAttestation(input: {
    attestation: SaveAiAttestation
    connectionId: string
    currentAttestationRevisionToken?: string | null
    makeValid: boolean
  }): Promise<AiAdminAttestationRecord> {
    if (input.makeValid && !completeAttestation(input.attestation)) {
      throw validationError('The AI connection attestation is incomplete.', {
        blockers: [{ code: 'attestation_incomplete' }],
      })
    }
    if (input.makeValid && !currentAttestation(input.attestation)) {
      throw validationError('The AI connection attestation is not current.', {
        blockers: [{ code: 'attestation_invalid' }],
      })
    }
    if (input.makeValid && !input.attestation.revisionToken) {
      throw validationError('Save the AI connection attestation draft first.', {
        blockers: [{ code: 'attestation_incomplete' }],
      })
    }
    return this.#store.saveAttestation({
      ...input,
      currentAttestationRevisionToken:
        input.currentAttestationRevisionToken ?? null,
    })
  }

  async discardAttestationDraft(input: {
    connectionId: string
    currentAttestationRevisionToken: string
    draftAttestationId: string
    draftAttestationRevisionToken: string
  }): Promise<void> {
    if (!(await this.#store.discardAttestationDraft(input))) {
      activationConflict()
    }
  }

  async writeSecret(
    connectionId: string,
    plaintext: string,
  ): Promise<AiProviderSecretVersionMetadata> {
    return this.#secrets.writeCandidate({
      connectionId,
      plaintext,
    })
  }

  async activateSecret(input: {
    connectionConfigurationVersion: number
    connectionId: string
    connectionRevisionToken: string
    secretVersionId: string
  }): Promise<AiProviderSecretVersionMetadata> {
    const connection = await this.#getConnectionDetail(input.connectionId)
    if (
      connection.configurationVersion !==
        input.connectionConfigurationVersion ||
      connection.revisionToken !== input.connectionRevisionToken
    ) {
      activationConflict()
    }
    await this.#assertAuthorizedTarget(connection)
    return this.#secrets.activateCandidate({
      connection,
      ...input,
    })
  }

  async confirmSecretRevocation(
    connectionId: string,
    secretVersionId: string,
  ): Promise<AiProviderSecretVersionMetadata> {
    return this.#secrets.confirmRevocation({
      connectionId,
      secretVersionId,
    })
  }

  async deleteSecretCandidate(
    connectionId: string,
    secretVersionId: string,
  ): Promise<void> {
    if (
      !(await this.#secrets.deleteCandidate({
        connectionId,
        secretVersionId,
      }))
    ) {
      throw notFoundError('AI provider-secret candidate not found.')
    }
  }

  async fetchCatalog(
    connectionId: string,
  ): Promise<readonly AiAdminCatalogItem[]> {
    const connection = await this.#getConnectionDetail(connectionId)
    await this.#assertAuthorizedTarget(connection)
    const catalog = await this.#external.fetchCatalog(connection)
    await this.#audit({
      operation: 'probe',
      resourceId: connectionId,
      resourceType: 'ai_connection',
    })
    return catalog
  }

  async verifyModelCandidate(input: {
    candidate: AiAdminModelVerificationCandidate &
      Partial<
        Pick<
          AiModelVerificationPayload['candidate'],
          'name' | 'description' | 'modelId' | 'modelToken'
        >
      >
    connectionId: string
    onProgress?: (
      progress: Readonly<AiAdminVerificationProgress>,
    ) => Promise<void> | void
    signal: AbortSignal
  }): Promise<AiAdminCandidateVerificationAttemptResult> {
    const candidate = aiModelVerificationSnapshotSchema.parse(input.candidate)
    const connection = await this.getConnection(input.connectionId)
    if (
      candidate.modelId &&
      !connection.models.some(
        model =>
          model.id.toLowerCase() === candidate.modelId?.toLowerCase() &&
          model.revisionToken.toLowerCase() ===
            candidate.modelToken?.toLowerCase(),
      )
    )
      activationConflict()
    await this.#assertAuthorizedTarget(connection)
    const result = await this.#external.verifyModelCandidate(
      connection,
      {
        externalModelId: candidate.externalModelId,
        externalModelVersion: candidate.externalModelVersion,
        reasoning: candidate.reasoning,
      },
      { onProgress: input.onProgress, signal: input.signal },
    )
    input.signal.throwIfAborted()
    const verificationFingerprint = modelVerificationFingerprint(
      connection,
      { ...candidate, reasoning: result.reasoning },
      result.testSuiteVersion,
    )
    const attempt = result.saveable
      ? await this.#verificationAttempts.create(
          {
            connectionId: connection.id,
            fingerprint: verificationFingerprint,
            result: {
              candidate,
              verification: result,
            },
          },
          executor =>
            this.#audit(
              {
                operation: 'verify',
                resourceId: connection.id,
                resourceType: 'ai_connection',
              },
              executor,
            ),
        )
      : null
    if (!result.saveable)
      await this.#audit({
        operation: 'verify',
        resourceId: connection.id,
        resourceType: 'ai_connection',
      })
    return {
      ...result,
      attemptExpiresAt: attempt?.expiresAt ?? null,
      attemptId: attempt?.id ?? null,
    }
  }

  async discardModelVerification(
    connectionId: string,
    attemptId: string,
  ): Promise<void> {
    await this.#verificationAttempts.discard(
      { connectionId, attemptId },
      executor =>
        this.#audit(
          {
            operation: 'discard',
            resourceId: connectionId,
            resourceType: 'ai_connection',
          },
          executor,
        ),
    )
  }

  async probeHealth(input: {
    connectionId: string
    modelRevisionId: string
    revisionToken: string
  }): Promise<AiAdminConnectionDetail> {
    const connection = await this.#getConnectionDetail(input.connectionId)
    const modelRevision = connection.models
      .flatMap(model => model.revisions)
      .find(revision => revision.id === input.modelRevisionId)
    if (!modelRevision)
      throw notFoundError('AI connection model revision not found.')
    if (modelRevision.revisionToken !== input.revisionToken)
      activationConflict()
    await this.#assertAuthorizedTarget(connection)
    const started = performance.now()
    try {
      const result = await this.#external.probeHealth(connection, modelRevision)
      const updated = await this.#withSecretAvailability(
        await this.#store.recordHealth({
          connectionConfigurationVersion: connection.configurationVersion,
          connectionId: input.connectionId,
          connectionRevisionToken: connection.revisionToken,
          health: result.health,
          invalidationScope: result.invalidationScope,
          modelRevisionId: input.modelRevisionId,
          modelRevisionToken: input.revisionToken,
        }),
      )
      recordAiControl(
        { control: 'manual_health' },
        {
          outcome: result.health === 'healthy' ? 'success' : 'technical_error',
          result: result.health === 'healthy' ? 'healthy' : 'unhealthy',
          activeProfileImpact:
            result.invalidationScope === 'none' ? 'none' : 'unknown',
        },
        started,
      )
      return updated
    } catch (error) {
      recordAiControl(
        { control: 'manual_health' },
        { ...aiControlFailure(error, false), activeProfileImpact: 'unknown' },
        started,
      )
      throw error
    }
  }

  async saveModelRevision(input: {
    connectionId: string
    modelRevision: SaveAiModelRevision
  }): Promise<AiAdminModelRecord> {
    if (!input.modelRevision.attemptId) {
      throw validationError('Verify the AI model before saving it.')
    }
    const connection = await this.getConnection(input.connectionId)
    const verificationFingerprint = modelVerificationFingerprint(
      connection,
      input.modelRevision,
      AI_ADMIN_FUNCTIONAL_PROBE_VERSION,
    )
    try {
      return await this.#store.saveModelRevision({
        connection,
        connectionId: input.connectionId,
        modelRevision: input.modelRevision,
        verification: async manager => {
          const attempt = await this.#verificationAttempts.consume(
            {
              attemptId: input.modelRevision.attemptId,
              connectionId: connection.id,
              fingerprint: verificationFingerprint,
            },
            manager,
          )
          return attempt.result.verification
        },
      })
    } catch (error) {
      if (
        reportSqlFailure(error, {
          operation: 'ai.model_revision.save',
          protectedContent: true,
        })
      )
        throw error
      if (error instanceof AiModelVerificationAttemptError) {
        throw conflictError('The model verification cannot be used.', {
          blocker: error.code,
        })
      }
      if (isRequirementsServiceError(error)) throw error
      throw internalError(undefined, undefined, { cause: error })
    }
  }

  async verifyLivePath(input: {
    connectionId: string
    expectedEnvironmentId: string
    modelRevisionId: string
    profileKey: AiRunProfileKey
  }): Promise<AiAdminLivePathVerificationResult> {
    assertAiStagingLiveVerificationAllowed(input.expectedEnvironmentId)
    const connection = await this.getConnection(input.connectionId)
    const modelRevision = connection.models
      .flatMap(model => model.revisions)
      .find(revision => revision.id === input.modelRevisionId)
    const snapshot = await this.#store.getRunProfileSnapshot(input.profileKey)
    if (!modelRevision || !snapshot) {
      throw notFoundError('The exact active AI path was not found.')
    }
    const exactSnapshot = {
      ...snapshot,
      connection,
      modelRevision,
      profile: snapshot.profile,
    }
    if (
      connection.lifecycleStatus !== 'active' ||
      modelRevision.status !== 'verified' ||
      snapshot.profile.operationalStatus !== 'enabled' ||
      snapshot.profile.configurationStatus !== 'configured' ||
      snapshot.connection.id !== connection.id ||
      snapshot.modelRevision?.id !== modelRevision.id ||
      snapshot.profile.modelRevisionId !== input.modelRevisionId
    ) {
      throw validationError('The exact AI path is not active and verified.')
    }
    assertNoBlockers(profileActivationBlockers(exactSnapshot))
    await this.#assertAuthorizedProfile(connection, snapshot.profile.profileKey)
    const selection = Object.freeze({
      adapterType: connection.adapterKey,
      adapterVersion: connection.adapterVersion,
      aiConnectionId: connection.id,
      aiConnectionModelRevisionId: modelRevision.id,
      aiRunProfileConfigurationVersion: snapshot.profile.configurationVersion,
      aiRunProfileId: snapshot.profile.id,
      connectionRevisionToken: connection.revisionToken,
      expectedEnvironmentId: input.expectedEnvironmentId,
      modelRevisionToken: modelRevision.revisionToken,
      profileKey: snapshot.profile.profileKey,
      profileToken: snapshot.profile.revisionToken,
    })
    assertAiStagingLiveVerificationAllowed(input.expectedEnvironmentId)
    const result = await this.#external.verifyLivePath(
      connection,
      modelRevision,
      selection,
    )
    assertAiStagingLiveVerificationAllowed(input.expectedEnvironmentId)
    const referenced = await this.#store.getRunProfileSnapshot(
      snapshot.profile.profileKey,
    )
    if (
      !referenced ||
      !isCurrentLivePathActivation(exactSnapshot, referenced)
    ) {
      throw validationError('The exact AI path changed during verification.')
    }
    await this.#audit({
      operation: 'verify',
      resourceId: snapshot.profile.id,
      resourceType: 'ai_run_profile',
    })
    return {
      ...result,
      aiConnectionId: selection.aiConnectionId,
      aiConnectionModelRevisionId: selection.aiConnectionModelRevisionId,
      aiRunProfileConfigurationVersion:
        selection.aiRunProfileConfigurationVersion,
      aiRunProfileId: selection.aiRunProfileId,
      connectionRevisionToken: selection.connectionRevisionToken,
      modelRevisionToken: selection.modelRevisionToken,
      profileToken: selection.profileToken,
    }
  }

  async endModelRevision(input: {
    connectionId: string
    modelRevisionId: string
    revisionToken: string
  }): Promise<AiAdminModelRevisionRecord> {
    const result = await this.#store.endModelRevision(input)
    if (!result) activationConflict()
    return result
  }

  async deleteModelRevision(input: {
    connectionId: string
    modelRevisionId: string
    revisionToken: string
  }): Promise<void> {
    const deleted = await this.#store.deleteModelRevision(input)
    if (!deleted) activationConflict()
  }

  async setConnectionLifecycle(input: {
    connectionId: string
    revisionToken: string
    status: 'active' | 'retired' | 'suspended'
  }): Promise<AiAdminConnectionSummary> {
    if (input.status !== 'active') {
      const updated = await this.#store.setConnectionLifecycle({
        ...input,
        status: input.status,
      })
      if (!updated) activationConflict()
      return updated
    }
    const connection = await this.#getConnectionDetail(input.connectionId)
    assertNoBlockers(connectionBlockers(connection))
    const modelRevision = connection.models
      .flatMap(model => model.revisions)
      .find(revision => revision.status === 'verified')
    if (!modelRevision) {
      throw validationError('A verified AI connection model is required.', {
        blockers: [{ code: 'model_revision_unverified' }],
      })
    }
    const connectionEvidenceId = connection.connectionEvidenceId
    if (!connectionEvidenceId) {
      throw validationError('The AI connection must be verified first.', {
        blockers: [{ code: 'connection_verification_missing' }],
      })
    }
    const attestation = connection.attestation
    if (attestation?.status !== 'valid') {
      throw validationError('A valid AI connection attestation is required.', {
        blockers: [{ code: 'attestation_invalid' }],
      })
    }
    await this.#assertAuthorizedTarget(connection)
    const updated = await this.#store.activateConnection({
      attestationId: attestation.id,
      attestationRevisionToken: attestation.revisionToken,
      connectionEvidenceId,
      connectionId: input.connectionId,
      connectionRevisionToken: input.revisionToken,
      modelRevisionId: modelRevision.id,
      modelRevisionToken: modelRevision.revisionToken,
      secretVersionId: connection.activeSecret.available
        ? connection.activeSecret.secretVersionId
        : null,
    })
    if (!updated) activationConflict()
    return updated
  }

  async saveRunProfile(input: {
    profileKey: AiRunProfileKey
    profile: SaveAiRunProfile
  }): Promise<AiAdminRunProfileRecord> {
    if (input.profile.modelRevisionId) {
      const connection = await this.#store.getModelRevisionConnection(
        input.profile.modelRevisionId,
      )
      if (!connection) {
        throw validationError(
          'AI connection model revision is no longer available.',
          { blockers: [{ code: 'model_revision_unverified' }] },
        )
      }
      await this.#assertAuthorizedProfile(
        await this.#withSecretAvailability(connection),
        input.profileKey,
      )
    }
    return this.#store.saveRunProfile(input)
  }

  async setRunProfileOperationalStatus(input: {
    profileKey: AiRunProfileKey
    revisionToken: string
    status: 'enabled' | 'suspended'
  }): Promise<AiAdminRunProfileRecord> {
    if (input.status === 'suspended') {
      const profile = (await this.#store.listRunProfiles()).find(
        candidate => candidate.profileKey === input.profileKey,
      )
      if (!profile) activationConflict()
      if (profile.modelRevisionId === null) {
        throw validationError(
          'An unconfigured AI run profile cannot be paused.',
          {
            blockers: [{ code: 'model_revision_missing' }],
          },
        )
      }
    }
    const result = await this.#store.setRunProfileOperationalStatus(input)
    if (!result) activationConflict()
    return result
  }
}

export const __testing = {
  completeAttestation,
  currentAttestation,
  profileActivationBlockers,
}
