import { NextResponse } from 'next/server'
import { listTypes } from '@/lib/dal/requirement-types'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const types = await listTypes(db)
  return NextResponse.json({ types })
}

export const GET = withSqlFailureResponse(getHandler)
