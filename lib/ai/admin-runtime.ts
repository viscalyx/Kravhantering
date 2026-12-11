import {
  recordAdminPrivilegedActionAuditEvent,
  recordAdminPrivilegedActionSucceeded,
  recordAdminPrivilegedSecurityEvent,
} from '@/lib/admin/privileged-audit'
import { createSqlServerAiAdminStore } from '@/lib/dal/ai-connection-admin'
import { createSqlServerAiModelVerificationAttemptStore } from '@/lib/dal/ai-model-verification-attempts'
import type { SqlServerDatabase } from '@/lib/db'
import { getAdministrationAttempt } from '@/lib/observability/write-attempt'
import type { RequestContext } from '@/lib/requirements/auth'
import { createProductionAiAdminExternalOperations } from './admin-external'
import {
  type AiAdminExternalOperations,
  AiConnectionAdministrationService,
} from './admin-service'
import { parseAiModelVerificationPayload } from './model-verification-payload'
import {
  type AiProviderSecretKeyring,
  AiProviderSecretKeyringError,
  loadAiProviderSecretKeyring,
} from './provider-secret-keyring'
import {
  AiProviderSecretService,
  confirmAiProviderSecretRevocation,
  deleteAiProviderSecretCandidate,
  getAiManagementCredentialMetadata,
  getAiProviderSecretAvailabilities,
  getAiProviderSecretAvailability,
  removeAiManagementCredential,
  writeAiProviderSecretCandidate,
} from './provider-secret-service'

export interface CreateAiConnectionAdministrationRuntimeOptions {
  external?: AiAdminExternalOperations
}

/**
 * Server-only composition root. Provider-specific probing is installed as a
 * trusted adapter dependency; route handlers never receive plaintext secrets
 * or provider-specific configuration.
 */
export function createAiConnectionAdministrationRuntime(
  db: SqlServerDatabase,
  context: RequestContext,
  options: CreateAiConnectionAdministrationRuntimeOptions = {},
): AiConnectionAdministrationService {
  const keyring = (): AiProviderSecretKeyring => loadAiProviderSecretKeyring()
  const external =
    options.external ?? createProductionAiAdminExternalOperations(db, keyring)
  const audit = async (
    detail: Parameters<typeof recordAdminPrivilegedActionSucceeded>[1],
    executor?: Parameters<typeof recordAdminPrivilegedActionSucceeded>[2],
  ): Promise<undefined | (() => void)> => {
    if (executor) {
      getAdministrationAttempt()?.setStage('audit')
      await recordAdminPrivilegedActionAuditEvent(context, detail, executor)
      return () => recordAdminPrivilegedSecurityEvent(context, detail)
    }
    await recordAdminPrivilegedActionSucceeded(context, detail, db.manager)
  }
  return new AiConnectionAdministrationService({
    management: {
      metadata: connectionId =>
        getAiManagementCredentialMetadata(db, connectionId),
      write: async (connectionId, plaintext) => {
        await writeAiProviderSecretCandidate(
          db,
          keyring(),
          { connectionId, plaintext, purpose: 'management' },
          executor =>
            audit(
              {
                operation: 'rotate',
                resourceId: connectionId,
                resourceType: 'ai_management_credential',
              },
              executor,
            ),
        )
      },
      remove: (connectionId, secretVersionId) =>
        removeAiManagementCredential(
          db,
          connectionId,
          secretVersionId,
          executor =>
            audit(
              {
                operation: 'delete',
                resourceId: connectionId,
                resourceType: 'ai_management_credential',
              },
              executor,
            ),
        ),
    },
    verificationAttempts: createSqlServerAiModelVerificationAttemptStore(
      db,
      parseAiModelVerificationPayload,
    ),
    audit,
    external,
    secrets: {
      activateCandidate: input =>
        new AiProviderSecretService(
          db,
          keyring(),
          {
            verifyCandidate: (candidateContext, plaintext) =>
              external.verifySecretCandidate(
                input.connection,
                candidateContext,
                plaintext,
              ),
          },
          executor =>
            audit(
              {
                operation: 'activate',
                resourceId: input.connectionId,
                resourceType: 'ai_provider_secret',
              },
              executor,
            ),
        ).activateCandidate({
          connectionConfigurationVersion: input.connectionConfigurationVersion,
          connectionId: input.connectionId,
          connectionRevisionToken: input.connectionRevisionToken,
          secretVersionId: input.secretVersionId,
        }),
      availability: async connectionId => {
        try {
          return await getAiProviderSecretAvailability(
            db,
            keyring(),
            connectionId,
          )
        } catch (error) {
          if (!(error instanceof AiProviderSecretKeyringError)) throw error
          // Administrative metadata remains readable when deployment key
          // material is absent, but activation fails closed with a blocker.
          return {
            available: false,
            reason: 'root_key_version_missing',
          }
        }
      },
      availabilities: async connectionIds => {
        try {
          return await getAiProviderSecretAvailabilities(
            db,
            keyring(),
            connectionIds,
          )
        } catch (error) {
          if (!(error instanceof AiProviderSecretKeyringError)) throw error
          return new Map(
            connectionIds.map(connectionId => [
              connectionId.toLowerCase(),
              {
                available: false as const,
                reason: 'root_key_version_missing' as const,
              },
            ]),
          )
        }
      },
      confirmRevocation: input =>
        confirmAiProviderSecretRevocation(db, input, executor =>
          audit(
            {
              operation: 'delete',
              resourceId: input.connectionId,
              resourceType: 'ai_provider_secret',
            },
            executor,
          ),
        ),
      deleteCandidate: input =>
        deleteAiProviderSecretCandidate(db, input, executor =>
          audit(
            {
              operation: 'delete',
              resourceId: input.connectionId,
              resourceType: 'ai_provider_secret',
            },
            executor,
          ),
        ),
      writeCandidate: input =>
        writeAiProviderSecretCandidate(db, keyring(), input, executor =>
          audit(
            {
              operation: 'rotate',
              resourceId: input.connectionId,
              resourceType: 'ai_provider_secret',
            },
            executor,
          ),
        ),
    },
    store: createSqlServerAiAdminStore(db, audit),
  })
}
