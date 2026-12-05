import { NextResponse } from 'next/server'
import {
  accessReviewServiceActor,
  recordAccessReviewAuthorizationDenied,
} from '@/lib/access-review/route-audit'
import { requireAccessReviewRole } from '@/lib/access-review/service'
import { CsrfError } from '@/lib/auth/csrf'
import {
  getErrorMessage,
  logSanitizedError,
  redactSensitiveText,
  reportSqlFailure,
} from '@/lib/http/safe-errors'
import type { SecureMutationPreParseArgs } from '@/lib/http/secure-mutation-route'
import { isRequirementsServiceError } from '@/lib/requirements/errors'
import { toHttpErrorPayload } from '@/lib/requirements/http-errors'

export type AccessReviewRouteParams = Promise<{ id: string }>

export type AccessReviewItemRouteParams = Promise<{
  id: string
  itemId: string
}>

function unexpectedErrorBody(message: string, error: unknown) {
  const failure = reportSqlFailure(error, {
    source: 'rest',
    operation: message,
  })
  if (failure) return failure
  return {
    ...(process.env.NODE_ENV === 'development'
      ? { debugMessage: redactSensitiveText(getErrorMessage(error)) }
      : {}),
    error: message,
  }
}

export function accessReviewErrorResponse(
  message: string,
  error: unknown,
): NextResponse {
  let response: NextResponse

  if (error instanceof CsrfError || isRequirementsServiceError(error)) {
    const { body, status } = toHttpErrorPayload(error)
    response = NextResponse.json(body, { status })
  } else {
    logSanitizedError(message, error)
    response = NextResponse.json(unexpectedErrorBody(message, error), {
      status: 500,
    })
  }

  return response
}

export async function checkAccessReviewMutationRole(
  { context, request }: SecureMutationPreParseArgs,
  detail: { actionKind: string; reviewId?: number; itemId?: number },
) {
  try {
    requireAccessReviewRole(accessReviewServiceActor(context))
  } catch (error) {
    await recordAccessReviewAuthorizationDenied(context, request, detail, error)
    return accessReviewErrorResponse('Failed to authorize access review', error)
  }
}
