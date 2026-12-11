import { AsyncLocalStorage } from 'node:async_hooks'
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js'
import { type McpToolName, mcpTools } from '@/lib/mcp/tool-names'
import {
  importDestination,
  importOperations,
} from '@/lib/observability/import-operations'
import {
  getMcpToolAttempt,
  hasMcpToolRecorder,
  McpToolAttempt,
  runWithMcpToolAttempt,
} from '@/lib/observability/mcp-tool-observation'
import {
  getRequirementTransitionOperation,
  requirementWriteOperations,
  unclassifiedManageOperation,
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

export function getWriteToolObservation(): WriteToolObservation | undefined {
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
      : unclassifiedManageOperation
  }
  return undefined
}

const registeredNames = new Set<string>(Object.values(mcpTools))

function isMcpToolName(value: unknown): value is McpToolName {
  return typeof value === 'string' && registeredNames.has(value)
}

export function observeMcpToolTransport(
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
        if (
          !('method' in message) ||
          message.method !== 'tools/call' ||
          !('id' in message) ||
          !message.params ||
          !isMcpToolName(message.params.name)
        ) {
          observed.onmessage?.(message, extra)
          return
        }
        const toolAttempt = hasMcpToolRecorder()
          ? new McpToolAttempt(message.params.name, message.id, receivedAt)
          : undefined
        toolAttempt?.trackCancellation(request.signal)
        const invoke = () =>
          runWithMcpToolAttempt(toolAttempt, () =>
            observed.onmessage?.(message, extra),
          )
        const operation = resolveToolOperation(message.params)
        if (operation) {
          const attempt = createWriteAttempt(
            'mcp',
            operation,
            request,
            receivedAt,
          )
          attempt.setStage('validation')
          const observation = { attempt, id: message.id }
          runWithWriteAttempt(attempt, () =>
            writeToolContext.run(observation, invoke),
          )
        } else {
          invoke()
        }
      }
      return transport.start()
    },
    async send(message, options) {
      const tool = getMcpToolAttempt()
      if (
        tool &&
        ('error' in message || 'result' in message) &&
        message.id === tool.id
      ) {
        tool.finishResult(
          'result' in message && message.result.isError === true,
          'error' in message ? message.error.code : undefined,
        )
      }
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
