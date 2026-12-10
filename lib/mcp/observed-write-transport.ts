import { AsyncLocalStorage } from 'node:async_hooks'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js'
import {
  importDestination,
  importOperations,
} from '@/lib/observability/import-operations'
import {
  getRequirementTransitionOperation,
  requirementWriteOperations,
  unclassifiedTransitionOperation,
} from '@/lib/observability/requirement-write-operations'
import { getSuggestionReviewOperation } from '@/lib/observability/review-operations'
import { getNormReferenceMcpOperation } from '@/lib/observability/stewardship-operations'
import {
  createWriteAttempt,
  runWithWriteAttempt,
  type WriteAttempt,
  type WriteOperation,
} from '@/lib/observability/write-attempt'

interface WriteToolObservation {
  attempt: WriteAttempt
  id: string | number
  resultStatus?: number
}

const writeToolContext = new AsyncLocalStorage<WriteToolObservation>()

export function getWriteToolObservation() {
  return writeToolContext.getStore()
}

function resolveToolOperation(
  params: Record<string, unknown>,
): WriteOperation | undefined {
  const args = params.arguments
  const input =
    args != null && typeof args === 'object'
      ? (args as {
          operation?: unknown
          toStatusId?: unknown
          destination?: { kind?: unknown }
        })
      : undefined
  if (params.name === 'requirements_manage_improvement_suggestion') {
    return getSuggestionReviewOperation(input?.operation)
  }
  if (params.name === 'requirements_manage_norm_reference') {
    return getNormReferenceMcpOperation(input?.operation)
  }
  if (params.name === 'requirements_manage_import') {
    if (input?.operation === 'execute') return importOperations.unknown.execute
    if (input?.operation === 'validate') {
      return importOperations[importDestination(input.destination?.kind)]
        .preview
    }
  }
  if (params.name === 'requirements_transition_requirement') {
    return typeof input?.toStatusId === 'number'
      ? getRequirementTransitionOperation(input.toStatusId)
      : unclassifiedTransitionOperation
  }
  if (params.name === 'requirements_manage_requirement') {
    const operation = input?.operation
    return typeof operation === 'string' &&
      Object.hasOwn(requirementWriteOperations, operation)
      ? requirementWriteOperations[
          operation as keyof typeof requirementWriteOperations
        ]
      : 'requirement.manage_unclassified'
  }
  return undefined
}

export function observeMcpWriteTransport(
  transport: Transport,
  request: Request,
  receivedAt?: number,
): Transport {
  const observed: Transport = {
    get sessionId() {
      return transport.sessionId
    },
    start() {
      transport.onclose = observed.onclose
      transport.onerror = observed.onerror
      transport.onmessage = (message, extra) => {
        const operation =
          'method' in message &&
          message.method === 'tools/call' &&
          'id' in message &&
          message.params
            ? resolveToolOperation(message.params)
            : undefined
        if (operation && 'id' in message && message.id != null) {
          const attempt = createWriteAttempt(
            'mcp',
            operation,
            request,
            receivedAt,
          )
          attempt.setStage('validation')
          const observation = { attempt, id: message.id }
          runWithWriteAttempt(attempt, () =>
            writeToolContext.run(observation, () =>
              observed.onmessage?.(message, extra),
            ),
          )
        } else {
          observed.onmessage?.(message, extra)
        }
      }
      return transport.start()
    },
    async send(message, options) {
      const observation = getWriteToolObservation()
      if (
        !observation ||
        !('id' in message) ||
        message.id !== observation.id ||
        !('result' in message || 'error' in message)
      ) {
        return transport.send(message, options)
      }
      try {
        await transport.send(message, options)
      } catch (error) {
        observation.attempt.finish(500)
        throw error
      }
      observation.attempt.finish(resolveResultStatus(message, observation))
    },
    close: () => transport.close(),
    setProtocolVersion: version => transport.setProtocolVersion?.(version),
  }
  return observed
}

function resolveResultStatus(
  message: JSONRPCMessage,
  { resultStatus }: WriteToolObservation,
): number {
  if ('error' in message) return 500
  if ('result' in message && message.result.isError === true) {
    // The SDK rejects input before the callback and validates output after it.
    return resultStatus === 200 ? 500 : (resultStatus ?? 400)
  }
  return resultStatus ?? 200
}
