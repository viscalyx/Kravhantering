import type { EntityManager } from 'typeorm'
import type { SqlServerDatabase } from '@/lib/db'
import { getReviewAttempt } from '@/lib/observability/write-attempt'
import { observedWriteTransaction } from './observed-write-transaction'

export async function reviewWriteTransaction<T>(
  db: SqlServerDatabase,
  targetId: number,
  work: (manager: EntityManager, markWriteStarted: () => void) => Promise<T>,
): Promise<T> {
  const attempt = getReviewAttempt()
  attempt?.setTarget({ id: targetId })
  attempt?.setStage('read')
  try {
    return await observedWriteTransaction(db, work, { attempt })
  } catch (error) {
    if (attempt?.isPostWriteFailure()) attempt.setStage('response')
    throw error
  }
}
