import { getSqlServerDataSource } from '@/lib/db'
import {
  type LoginObservation,
  recordLoginObservation,
} from './interactive-login'

export interface LoginObservationKey {
  id: string
  startedAt: number
  statePreparedAt: number
}

export interface PendingLoginSample extends Omit<LoginObservation, 'outcome'> {
  startedAt?: number
  validatedCallbackAt?: number
}

export function resolvedLoginStages(
  pending: PendingLoginSample,
  redirectedAt: Date | null,
): Omit<LoginObservation, 'outcome'> {
  const { startedAt, validatedCallbackAt, ...sample } = pending
  if (!redirectedAt || startedAt === undefined) return sample
  const sentAt = redirectedAt.getTime()
  return {
    ...sample,
    loginMs: sentAt - startedAt,
    ...(validatedCallbackAt === undefined
      ? {}
      : { providerMs: validatedCallbackAt - sentAt }),
  }
}
type Phase = 'redirected' | 'session_saved' | 'terminal'

const phaseNumber = { redirected: 0, session_saved: 1, terminal: 2 } as const
const sweepInterval = 10_000
// Leave time for asynchronous request bookkeeping after the actual deadline.
const writeGraceMs = 20_000
const retentionMs = 10 * 60_000
const batchSize = 200

export async function advanceLoginObservation(
  key: LoginObservationKey,
  phase: Phase,
  expiresAt: number,
  sample: PendingLoginSample,
  redirectedAt?: number,
): Promise<{ redirectedAt: Date | null } | undefined> {
  const db = await getSqlServerDataSource()
  const rows: Array<{ redirectedAt: Date | null }> = await db.query(
    `MERGE [interactive_login_observations] WITH (HOLDLOCK) AS target
    USING (
      SELECT CONVERT(uniqueidentifier, @0) AS [id],
        CONVERT(tinyint, @1) AS [phase],
        CONVERT(datetime2(3), @2, 126) AS [expires_at],
        CONVERT(nvarchar(512), @3) AS [sample],
        CONVERT(datetime2(3), @4, 126) AS [latest_write_at],
        CONVERT(datetime2(3), @5, 126) AS [redirected_at]
    ) AS source ON target.[id] = source.[id]
    WHEN MATCHED AND target.[phase] < source.[phase]
      AND SYSUTCDATETIME() <= source.[latest_write_at] THEN
      UPDATE SET [phase] = source.[phase], [expires_at] = source.[expires_at],
        [sample] = source.[sample]
    WHEN NOT MATCHED AND SYSUTCDATETIME() <= source.[latest_write_at] THEN
      INSERT ([id], [phase], [expires_at], [sample], [redirected_at])
      VALUES (source.[id], source.[phase], source.[expires_at], source.[sample], source.[redirected_at])
    OUTPUT INSERTED.[redirected_at] AS [redirectedAt];`,
    [
      key.id,
      phaseNumber[phase],
      new Date(expiresAt).toISOString(),
      JSON.stringify(sample),
      new Date(expiresAt + writeGraceMs).toISOString(),
      redirectedAt === undefined ? null : new Date(redirectedAt).toISOString(),
    ],
  )
  return rows[0]
}

export async function expireLoginObservations(now = Date.now()): Promise<void> {
  const db = await getSqlServerDataSource()
  const rows: Array<{
    phase: number
    sample: string
    redirectedAt: Date | null
  }> = await db.query(
    `UPDATE TOP (${batchSize}) [interactive_login_observations]
       SET [phase] = 2, [sample] = N'{}'
       OUTPUT DELETED.[phase], DELETED.[sample], DELETED.[redirected_at] AS [redirectedAt]
     WHERE [phase] < 2 AND [expires_at] <= CONVERT(datetime2(3), @0, 126);`,
    [new Date(now - writeGraceMs).toISOString()],
  )
  for (const row of rows) {
    const sample = JSON.parse(row.sample) as PendingLoginSample
    recordLoginObservation({
      ...resolvedLoginStages(sample, row.redirectedAt),
      outcome: row.phase === 0 ? 'no_callback' : 'no_access_decision',
    })
  }
  await db.query(
    `DELETE TOP (${batchSize}) FROM [interactive_login_observations]
     WHERE [phase] = 2 AND [expires_at] <= CONVERT(datetime2(3), @0, 126);`,
    [new Date(now - retentionMs).toISOString()],
  )
}

export function startLoginObservationSweep(onSuccess: () => void) {
  let running = false
  const sweep = async () => {
    if (running) return
    running = true
    try {
      await expireLoginObservations()
      onSuccess()
    } catch {
      // A stale sweep signal keeps the dashboard in the unknown state.
    } finally {
      running = false
    }
  }
  void sweep()
  return setInterval(() => void sweep(), sweepInterval).unref()
}
