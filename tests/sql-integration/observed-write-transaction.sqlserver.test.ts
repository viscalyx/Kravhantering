import { afterEach, describe, expect, it, vi } from 'vitest'
import { observedWriteTransaction } from '@/lib/dal/observed-write-transaction'
import { createWriteAttempt } from '@/lib/observability/write-attempt'
import {
  createArea,
  useSqlIntegrationDatabase,
} from './helpers/sql-test-database'

describe('Observed write transactions with SQL Server', () => {
  const database = useSqlIntegrationDatabase()

  afterEach(() => vi.restoreAllMocks())

  it.each([
    { failure: 'callback', outcome: 'rolled_back' },
    { failure: 'commit', outcome: 'unknown' },
  ])(
    'reports $outcome after a $failure failure followed by acknowledged rollback',
    async ({ failure, outcome }) => {
      const db = database()
      const area = await createArea(db, { name: 'Original area name' })
      const runner = db.createQueryRunner()
      vi.spyOn(db, 'createQueryRunner').mockReturnValueOnce(runner)

      const originalError = new Error(`Controlled ${failure} failure`)
      if (failure === 'commit') {
        vi.spyOn(runner, 'commitTransaction').mockRejectedValueOnce(
          originalError,
        )
      }
      const rollback = vi.spyOn(runner, 'rollbackTransaction')
      const releaseRunner = runner.release.bind(runner)
      const release = vi
        .spyOn(runner, 'release')
        .mockImplementationOnce(async () => {
          await releaseRunner()
          throw new Error('Controlled release failure')
        })
      const info = vi.spyOn(console, 'info').mockImplementation(() => {})
      const attempt = createWriteAttempt('rest', 'requirement.publish')

      await expect(
        observedWriteTransaction(
          db,
          async (manager, markWriteStarted) => {
            markWriteStarted()
            await manager.query(
              'UPDATE requirement_areas SET name = @0 WHERE id = @1',
              ['Unconfirmed area name', area.id],
            )
            if (failure === 'callback') throw originalError
          },
          { attempt },
        ),
      ).rejects.toBe(originalError)
      attempt.finish(500)

      expect(rollback).toHaveBeenCalledOnce()
      await expect(rollback.mock.results[0]?.value).resolves.toBeUndefined()
      expect(release).toHaveBeenCalledOnce()
      expect(
        info.mock.calls.map(([entry]) => JSON.parse(String(entry))),
      ).toEqual([
        expect.objectContaining({
          event: 'write.attempt.completed',
          response_outcome: 'technical_error',
          write_outcome: outcome,
        }),
      ])
      await expect(
        db.query('SELECT name FROM requirement_areas WHERE id = @0', [area.id]),
      ).resolves.toEqual([{ name: 'Original area name' }])
    },
  )
})
