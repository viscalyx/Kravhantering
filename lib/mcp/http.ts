import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import {
  formatMcpRequestPayloadKiB,
  MCP_REQUEST_PAYLOAD_DEFAULT_BYTES,
} from '@/lib/ai/generation-availability'
import { recordSecurityEvent } from '@/lib/auth/audit'
import {
  describeMcpAccessFailure,
  McpAuthError,
  verifyMcpBearerToken,
} from '@/lib/auth/mcp-token'
import { getCachedMcpRuntimeSettings } from '@/lib/dal/ai-settings'
import type { SqlServerDatabase } from '@/lib/db'
import { createKravhanteringMcpServer } from '@/lib/mcp/server'
import {
  AccessAttempt,
  recordAccessDiagnostic,
} from '@/lib/observability/access-observation'
import { attachVerifiedActor } from '@/lib/requirements/auth'
import { createRequirementsRuntime } from '@/lib/requirements/server'

export const MCP_DEFAULT_REQUEST_BYTES = MCP_REQUEST_PAYLOAD_DEFAULT_BYTES

interface RequestPayloadSize {
  contentLength?: number
  measuredBytes?: number
}

function createMethodNotAllowedResponse() {
  return new Response(
    JSON.stringify({
      error: {
        code: -32000,
        message: 'Method not allowed.',
      },
      id: null,
      jsonrpc: '2.0',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
      },
      status: 405,
    },
  )
}

function createPayloadTooLargeResponse(limitBytes: number) {
  return new Response(
    JSON.stringify({
      error: {
        code: -32000,
        message: `MCP request payload exceeds the ${formatMcpRequestPayloadKiB(limitBytes)} KiB size limit.`,
      },
      id: null,
      jsonrpc: '2.0',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
      },
      status: 413,
    },
  )
}

export function createMcpAuthenticationErrorResponse(
  authError: McpAuthError,
): Response {
  return new Response(
    JSON.stringify({
      error: { code: -32000, message: authError.message },
      id: null,
      jsonrpc: '2.0',
    }),
    {
      headers: {
        'Content-Type': 'application/json',
        'WWW-Authenticate': 'Bearer',
      },
      status: authError.status,
    },
  )
}

function parseContentLength(request: Request): number | undefined {
  const value = request.headers.get('content-length')
  if (!value) return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
}

async function inspectRequestPayloadSize(
  request: Request,
  limitBytes: number,
): Promise<RequestPayloadSize> {
  if (request.method !== 'POST') return {}
  const contentLength = parseContentLength(request)
  if (contentLength !== undefined && contentLength > limitBytes) {
    return { contentLength }
  }
  if (!request.body) return {}

  const reader = request.clone().body?.getReader()
  if (!reader) return {}

  let totalBytes = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) {
      return { contentLength, measuredBytes: totalBytes }
    }
    totalBytes += value.byteLength
    if (totalBytes > limitBytes) {
      void reader.cancel().catch(() => undefined)
      return { contentLength, measuredBytes: totalBytes }
    }
  }
}

function requestPayloadExceedsLimit(
  payloadSize: RequestPayloadSize,
  limitBytes: number,
): boolean {
  return (
    (payloadSize.contentLength ?? 0) > limitBytes ||
    (payloadSize.measuredBytes ?? 0) > limitBytes
  )
}

export async function handleRequirementsMcpRequest(
  request: Request,
  getDatabase: () => Promise<SqlServerDatabase>,
): Promise<Response> {
  const receivedAt = performance.timeOrigin + performance.now()
  if (!['DELETE', 'GET', 'POST'].includes(request.method)) {
    return createMethodNotAllowedResponse()
  }

  const access = new AccessAttempt('mcp_token', receivedAt)
  try {
    const verified = await verifyMcpBearerToken(request, access)
    attachVerifiedActor(request, verified.actor)
    access.finish({
      outcome: 'success',
      reason: 'token_accepted',
      stage: 'token_validation',
    })
  } catch (err) {
    const authError =
      err instanceof McpAuthError
        ? err
        : new McpAuthError('auth_boundary_failed')
    const result = describeMcpAccessFailure(authError)
    access.finish(result)
    if (result.blocking) recordAccessDiagnostic(request, 'mcp_token', result)
    if (!(err instanceof McpAuthError)) {
      recordSecurityEvent({
        event: 'auth.token.rejected',
        outcome: 'failure',
        actor: { source: 'mcp' },
        request,
        detail: { reason: authError.reason },
      })
    }
    return createMcpAuthenticationErrorResponse(authError)
  }

  const db = await getDatabase()
  const mcpSettings = await getCachedMcpRuntimeSettings(db)
  if (request.method === 'POST') {
    const payloadSize = await inspectRequestPayloadSize(
      request,
      mcpSettings.mcpMaxRequestBytes,
    )
    if (
      requestPayloadExceedsLimit(payloadSize, mcpSettings.mcpMaxRequestBytes)
    ) {
      return createPayloadTooLargeResponse(mcpSettings.mcpMaxRequestBytes)
    }
  }

  const { service } = createRequirementsRuntime(db)
  const server = createKravhanteringMcpServer(
    service,
    request,
    mcpSettings,
    receivedAt,
  )
  const transport = new WebStandardStreamableHTTPServerTransport({
    // The SDK applies its own 4 MiB default; keep the configured limit authoritative.
    maxRequestBodySize: mcpSettings.mcpMaxRequestBytes,
    sessionIdGenerator: undefined,
  })

  await server.connect(transport)
  return transport.handleRequest(request)
}
