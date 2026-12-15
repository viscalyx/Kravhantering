import { recordSecurityEvent } from '@/lib/auth/audit'
import { getMcpAuthConfig } from '@/lib/auth/config'
import { describeMcpAccessFailure, McpAuthError } from '@/lib/auth/mcp-token'
import { getRequestSqlServerDataSource } from '@/lib/db'
import {
  createMcpAuthenticationErrorResponse,
  handleRequirementsMcpRequest,
} from '@/lib/mcp/http'
import {
  AccessAttempt,
  recordAccessDiagnostic,
} from '@/lib/observability/access-observation'

async function handleRequest(request: Request) {
  const access = new AccessAttempt('mcp_token')
  try {
    if (getMcpAuthConfig() === null) {
      return new Response(null, { status: 404 })
    }
  } catch {
    recordSecurityEvent({
      actor: { source: 'mcp' },
      detail: { reason: 'auth_configuration_invalid' },
      event: 'auth.token.rejected',
      outcome: 'failure',
      request,
    })
    const error = new McpAuthError('auth_configuration_invalid')
    const result = describeMcpAccessFailure(error)
    access.finish(result)
    recordAccessDiagnostic(request, 'mcp_token', result)
    return createMcpAuthenticationErrorResponse(error)
  }
  return handleRequirementsMcpRequest(request, getRequestSqlServerDataSource)
}

export async function GET(request: Request) {
  return handleRequest(request)
}

export async function POST(request: Request) {
  return handleRequest(request)
}

export async function DELETE(request: Request) {
  return handleRequest(request)
}
