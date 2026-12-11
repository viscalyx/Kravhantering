import type { EntityManager, QueryRunner } from 'typeorm'
import type { SqlServerDatabase } from '@/lib/db'
import { getStewardshipAttempt } from '@/lib/observability/write-attempt'
import { observedWriteTransaction } from './observed-write-transaction'

export function stewardshipTransaction<T>(
  db: SqlServerDatabase,
  work: (manager: EntityManager, markWriteStarted: () => void) => Promise<T>,
  isolation?: Parameters<QueryRunner['startTransaction']>[0],
): Promise<T> {
  const attempt = getStewardshipAttempt()
  attempt?.setStage('read')
  return observedWriteTransaction(db, work, { attempt, isolation })
}

export async function stewardshipStatement<T>(
  write: () => Promise<T>,
  changed: (result: T) => boolean,
): Promise<T> {
  const attempt = getStewardshipAttempt()
  if (!attempt) return write()
  attempt.setStage('write')
  attempt.setWriteOutcome('unknown')
  const result = await write()
  attempt.setWriteOutcome(changed(result) ? 'committed' : 'not_started')
  return result
}
