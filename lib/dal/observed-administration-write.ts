import { AsyncLocalStorage } from 'node:async_hooks'
import type { EntityManager, QueryRunner } from 'typeorm'
import type { SqlServerDatabase } from '@/lib/db'
import { getAdministrationAttempt } from '@/lib/observability/write-attempt'
import { observedWriteTransaction } from './observed-write-transaction'

const currentWrite = new AsyncLocalStorage<() => void>()

export function markAdministrationWrite(): void {
  currentWrite.getStore()?.()
}

export function observeAdministrationReadback(): void {
  getAdministrationAttempt()?.setStage('readback')
}

export function observedAdministrationTransaction<T>(
  db: SqlServerDatabase,
  work: (manager: EntityManager) => Promise<T>,
  isolation?: Parameters<QueryRunner['startTransaction']>[0],
): Promise<T> {
  const attempt = getAdministrationAttempt()
  return observedWriteTransaction(
    db,
    (manager, markWriteStarted) =>
      attempt
        ? currentWrite.run(markWriteStarted, work, manager)
        : work(manager),
    { attempt, isolation },
  )
}
