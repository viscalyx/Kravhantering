import { NextResponse } from 'next/server'
import { withRestResponsePolicy } from '@/lib/http/response-policy'
import { createRequestContext } from '@/lib/requirements/auth'

export function withAdminLoggingRead(
  read: (request: Request) => Promise<Response>,
): (request: Request) => Promise<Response> {
  return withRestResponsePolicy(async request => {
    const { actor } = await createRequestContext(request, 'rest')
    if (!actor.isAuthenticated)
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 },
      )
    if (!actor.roles.includes('Admin'))
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    return read(request)
  })
}
