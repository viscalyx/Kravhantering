import type { EntityManager, QueryRunner } from 'typeorm'
import type { SqlServerDatabase } from '@/lib/db'
import type { WriteAttempt } from '@/lib/observability/write-attempt'

export async function observedWriteTransaction<T>(
  db: SqlServerDatabase,
  work: (
    manager: EntityManager,
    markWriteStarted: (started?: boolean) => void,
  ) => Promise<T>,
  options: {
    attempt?: WriteAttempt
    isolation?: Parameters<QueryRunner['startTransaction']>[0]
  } = {},
): Promise<T> {
  const { attempt, isolation } = options
  if (!attempt) {
    const run = (manager: EntityManager) => work(manager, () => {})
    return isolation ? db.transaction(isolation, run) : db.transaction(run)
  }

  const runner = db.createQueryRunner()
  let writeStarted = false
  let commitAttempted = false
  let operationFailed = false
  const markWriteStarted = (started = true): void => {
    if (writeStarted === started) return
    writeStarted = started
    if (started) attempt.setStage('write')
    attempt.setWriteOutcome(started ? 'unknown' : 'not_started')
  }

  try {
    await runner.startTransaction(isolation)
    const result = await work(runner.manager, markWriteStarted)
    commitAttempted = true
    await runner.commitTransaction()
    if (writeStarted) attempt.setWriteOutcome('committed')
    return result
  } catch (error) {
    operationFailed = true
    if (runner.isTransactionActive) {
      try {
        await runner.rollbackTransaction()
        // The server may have committed before the acknowledgement was lost.
        if (writeStarted && !commitAttempted) {
          attempt.setWriteOutcome('rolled_back')
        }
      } catch {
        // A failed rollback leaves the write outcome unknown.
      }
    }
    throw error
  } finally {
    if (operationFailed) await runner.release().catch(() => undefined)
    else await runner.release()
  }
}
