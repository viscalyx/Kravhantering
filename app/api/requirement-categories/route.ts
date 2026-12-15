import { NextResponse } from 'next/server'
import { listCategories } from '@/lib/dal/requirement-categories'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const categories = await listCategories(db)
  return NextResponse.json({ categories })
}

export const GET = withSqlFailureResponse(getHandler)
