import { NextResponse } from 'next/server'
import { listStatuses, listTransitions } from '@/lib/dal/requirement-statuses'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const [statuses, transitions] = await Promise.all([
    listStatuses(db),
    listTransitions(db),
  ])
  return NextResponse.json({ statuses, transitions })
}

export const GET = withSqlFailureResponse(getHandler)
