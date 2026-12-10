import { NextResponse } from 'next/server'
import { listStatuses, listTransitions } from '@/lib/dal/requirement-statuses'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'

import { libraryReadSourceHeader } from '@/lib/observability/library-contract'
import { observeLibraryRead } from '@/lib/observability/library-observation'

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const [statuses, transitions] = await Promise.all([
    listStatuses(db),
    listTransitions(db),
  ])
  return NextResponse.json({ statuses, transitions })
}

const read = withSqlFailureResponse(getHandler)
export async function GET(request: Request) {
  return request.headers.has(libraryReadSourceHeader)
    ? observeLibraryRead(request, 'workflow', () => read(request))
    : read(request)
}
