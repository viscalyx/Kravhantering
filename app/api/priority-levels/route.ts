import { NextResponse } from 'next/server'
import {
  countLinkedRequirements,
  listPriorityLevels,
} from '@/lib/dal/priority-levels'
import { getRequestSqlServerDataSource } from '@/lib/db'
import { withSqlFailureResponse } from '@/lib/http/response-policy'

async function getHandler() {
  const db = await getRequestSqlServerDataSource()
  const [priorityLevels, counts] = await Promise.all([
    listPriorityLevels(db),
    countLinkedRequirements(db),
  ])
  return NextResponse.json({
    priorityLevels: priorityLevels.map(r => ({
      ...r,
      linkedRequirementCount: counts[r.id] ?? 0,
    })),
  })
}

export const GET = withSqlFailureResponse(getHandler)
