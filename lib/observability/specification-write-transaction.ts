import { observedWriteTransaction } from '@/lib/dal/observed-write-transaction'
import { getWriteAttempt } from './write-attempt'

type SpecificationTransaction = <T>(
  work: Parameters<typeof observedWriteTransaction<T>>[1],
) => Promise<T>

export function specificationTransaction(
  db: Parameters<typeof observedWriteTransaction>[0],
  isolation?: NonNullable<
    Parameters<typeof observedWriteTransaction>[2]
  >['isolation'],
): SpecificationTransaction {
  return <T>(work: Parameters<typeof observedWriteTransaction<T>>[1]) => {
    const attempt = getWriteAttempt()
    attempt?.setStage('read')
    return observedWriteTransaction(db, work, { attempt, isolation })
  }
}
