import type { EntityManager } from 'typeorm'
import type { IsolationLevel } from 'typeorm/driver/types/IsolationLevel'
import type { SqlServerDatabase } from '@/lib/db'
import type { WriteAttempt } from '@/lib/observability/write-attempt'

export async function observedWriteTransaction<T>(
  db: SqlServerDatabase,
  work: (manager: EntityManager, markWriteStarted: () => void) => Promise<T>,
  options: { attempt?: WriteAttempt; isolation?: IsolationLevel } = {},
): Promise<T> {
  const { attempt, isolation } = options
  if (!attempt || attempt.isExcluded()) {
    const run = (manager: EntityManager) => work(manager, () => {})
    return isolation ? db.transaction(isolation, run) : db.transaction(run)
  }

  const runner = db.createQueryRunner()
  let writeStarted = false
  const markWriteStarted = () => {
    if (writeStarted) return
    writeStarted = true
    attempt.setStage('write')
    attempt.setWriteOutcome('unknown')
  }

  try {
    await runner.startTransaction(isolation)
    const result = await work(runner.manager, markWriteStarted)
    await runner.commitTransaction()
    if (writeStarted) attempt.setWriteOutcome('committed')
    return result
  } catch (error) {
    if (runner.isTransactionActive) {
      try {
        await runner.rollbackTransaction()
        if (writeStarted) attempt.setWriteOutcome('rolled_back')
      } catch {
        // A failed rollback leaves the write outcome unknown.
      }
    }
    throw error
  } finally {
    await runner.release()
  }
}
