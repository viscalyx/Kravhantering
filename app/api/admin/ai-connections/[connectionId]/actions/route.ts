import { NextResponse } from 'next/server'
import {
  type AiConnectionAction,
  aiConnectionActionSchema,
  aiConnectionParamsSchema,
} from '@/lib/ai/admin-contracts'
import { createAiConnectionAdministrationRuntime } from '@/lib/ai/admin-runtime'
import { assertAiStagingLiveVerificationAllowed } from '@/lib/ai/staging-live-policy'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { reportSqlFailure } from '@/lib/http/safe-errors'
import {
  adminMutationPolicy,
  secureMutationRoute,
} from '@/lib/http/secure-mutation-route'
import { aiAdministrationActionOperations } from '@/lib/observability/administration-operations'
import {
  aiControlFailure,
  recordAiControl,
} from '@/lib/observability/ai-control-observation'
import type { WriteOperation } from '@/lib/observability/write-attempt'

const observedActions: Partial<
  Record<AiConnectionAction['action'], WriteOperation>
> = aiAdministrationActionOperations

export const POST = secureMutationRoute({
  bodySchema: aiConnectionActionSchema,
  errorMessage: 'Failed to perform AI connection action.',
  handlerErrorDetails: 'ai_admin_model_dependencies',
  observeBody: body => observedActions[body.action],
  paramsSchema: aiConnectionParamsSchema,
  policy: adminMutationPolicy(),
  protectedSqlErrors: true,
  handler: async ({ body, context, params, request }) => {
    if (body.action === 'verify_live_path') {
      assertAiStagingLiveVerificationAllowed(body.expectedEnvironmentId)
    }
    const db = await getRequestSqlServerDataSource()
    const service = createAiConnectionAdministrationRuntime(db, context)
    const connectionId = params.connectionId
    switch (body.action) {
      case 'fetch_financial_status':
        return NextResponse.json(
          await service.getFinancialStatus(connectionId, request.signal),
        )
      case 'write_management_credential':
        await service.writeManagementCredential(connectionId, body.secret)
        return new NextResponse(null, { status: 201 })
      case 'verify_management_credential':
        await service.verifyManagementCredential(
          connectionId,
          body.secretVersionId,
          request.signal,
        )
        return new NextResponse(null, { status: 204 })
      case 'remove_management_credential':
        await service.removeManagementCredential(
          connectionId,
          body.secretVersionId,
        )
        return new NextResponse(null, { status: 204 })
      case 'activate_secret':
        return NextResponse.json(
          await service.activateSecret({
            connectionConfigurationVersion: body.connectionConfigurationVersion,
            connectionId,
            connectionRevisionToken: body.connectionRevisionToken,
            secretVersionId: body.secretVersionId,
          }),
        )
      case 'attest':
        return NextResponse.json(
          await service.saveAttestation({
            attestation: body.attestation,
            connectionId,
            currentAttestationRevisionToken:
              body.currentAttestationRevisionToken,
            makeValid: true,
          }),
        )
      case 'confirm_secret_revocation':
        return NextResponse.json(
          await service.confirmSecretRevocation(
            connectionId,
            body.secretVersionId,
          ),
        )
      case 'delete_secret_candidate':
        await service.deleteSecretCandidate(connectionId, body.secretVersionId)
        return new NextResponse(null, { status: 204 })
      case 'delete_model_revision':
        await service.deleteModelRevision({
          connectionId,
          modelRevisionId: body.modelRevisionId,
          revisionToken: body.revisionToken,
        })
        return new NextResponse(null, { status: 204 })
      case 'discard_model_verification':
        await service.discardModelVerification(connectionId, body.attemptId)
        return new NextResponse(null, { status: 204 })
      case 'discard_attestation_draft':
        await service.discardAttestationDraft({
          connectionId,
          currentAttestationRevisionToken: body.currentAttestationRevisionToken,
          draftAttestationId: body.draftAttestationId,
          draftAttestationRevisionToken: body.draftAttestationRevisionToken,
        })
        return new NextResponse(null, { status: 204 })
      case 'fetch_catalog':
        return NextResponse.json(await service.fetchCatalog(connectionId))
      case 'probe_health':
        return NextResponse.json(
          await service.probeHealth({
            connectionId,
            modelRevisionId: body.modelRevisionId,
            revisionToken: body.revisionToken,
          }),
        )
      case 'save_attestation':
        return NextResponse.json(
          await service.saveAttestation({
            attestation: body.attestation,
            connectionId,
            makeValid: false,
          }),
        )
      case 'save_model_revision':
        return NextResponse.json(
          await service.saveModelRevision({
            connectionId,
            modelRevision: body.modelRevision,
          }),
        )
      case 'end_model_revision':
        return NextResponse.json(
          await service.endModelRevision({
            connectionId,
            modelRevisionId: body.modelRevisionId,
            revisionToken: body.revisionToken,
          }),
        )
      case 'set_lifecycle':
        return NextResponse.json(
          await service.setConnectionLifecycle({
            connectionId,
            revisionToken: body.revisionToken,
            status: body.status,
          }),
        )
      case 'verify_model_candidate': {
        const encoder = new TextEncoder()
        const verificationAbort = new AbortController()
        const abortVerification = (): void => verificationAbort.abort()
        if (request.signal.aborted) abortVerification()
        else
          request.signal.addEventListener('abort', abortVerification, {
            once: true,
          })
        let streamInactive = false
        const stream = new ReadableStream<Uint8Array>({
          cancel() {
            streamInactive = true
            abortVerification()
          },
          async start(controller) {
            const send = (value: unknown): void => {
              if (streamInactive) return
              try {
                controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`))
              } catch {
                streamInactive = true
                abortVerification()
              }
            }
            const started = performance.now()
            try {
              const result = await service.verifyModelCandidate({
                candidate: {
                  name: body.name,
                  description: body.description,
                  modelId: body.modelId,
                  modelToken: body.modelToken,
                  reasoning: body.reasoning,
                  externalModelId: body.externalModelId,
                  externalModelVersion: body.externalModelVersion,
                },
                connectionId,
                onProgress: progress => send({ progress, type: 'progress' }),
                signal: verificationAbort.signal,
              })
              const failures = [
                result.connection,
                result.baseline,
                ...Object.values(result.capabilities ?? {}),
              ].flatMap(check => check?.failureCategory ?? [])
              const technicalFailure = failures.some(
                category =>
                  category !== 'capability_mismatch' &&
                  category !== 'request_rejected',
              )
              const check = result.saveable
                ? ({ outcome: 'success', result: 'passed' } as const)
                : technicalFailure || failures.length === 0
                  ? ({ outcome: 'technical_error', result: 'failed' } as const)
                  : ({ outcome: 'rejected', result: 'incompatible' } as const)
              recordAiControl(
                { control: 'model_verification' },
                { ...check, activeProfileImpact: 'none' },
                started,
              )
              send({ result, type: 'completed' })
            } catch (error) {
              recordAiControl(
                { control: 'model_verification' },
                {
                  ...aiControlFailure(error, verificationAbort.signal.aborted),
                  activeProfileImpact: 'none',
                },
                started,
              )
              send({
                ...(reportSqlFailure(error, {
                  ...context,
                  operation: 'admin.ai.verify_model_candidate',
                  protectedContent: true,
                }) ?? {
                  error: 'Model verification could not be completed.',
                }),
                type: 'failed',
              })
            } finally {
              request.signal.removeEventListener('abort', abortVerification)
              if (!streamInactive) {
                try {
                  controller.close()
                } catch {
                  // The response consumer may cancel between the final send and close.
                }
              }
              streamInactive = true
            }
          },
        })
        return new Response(stream, {
          headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
          },
        })
      }
      case 'verify_live_path':
        return NextResponse.json(
          await service.verifyLivePath({
            connectionId,
            expectedEnvironmentId: body.expectedEnvironmentId,
            modelRevisionId: body.modelRevisionId,
            profileKey: body.profileKey,
          }),
        )
      case 'write_secret':
        return NextResponse.json(
          await service.writeSecret(connectionId, body.secret),
          { status: 201 },
        )
    }
  },
})
