import { getSqlServerDataSource } from '@/lib/db'
import {
  type LoginObservation,
  type LoginOutcome,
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

function resolvedLoginStages(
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
type TerminalLoginSample = PendingLoginSample & { outcome: LoginOutcome }
interface StoredLoginSample {
  phase: number
  redirectedAt: Date | null
  sample: string
}

const phaseNumber = { redirected: 0, session_saved: 1, terminal: 2 } as const
const sweepInterval = 10_000
// Leave time for asynchronous request bookkeeping after the actual deadline.
const writeGraceMs = 20_000
const retentionMs = 10 * 60_000
const batchSize = 200

export function advanceLoginObservation(
  key: LoginObservationKey,
  phase: 'redirected' | 'session_saved',
  expiresAt: number,
  sample: PendingLoginSample,
  redirectedAt?: number,
): Promise<void>
export function advanceLoginObservation(
  key: LoginObservationKey,
  phase: 'terminal',
  expiresAt: number,
  sample: TerminalLoginSample,
): Promise<void>
export async function advanceLoginObservation(
  key: LoginObservationKey,
  phase: Phase,
  expiresAt: number,
  sample: PendingLoginSample | TerminalLoginSample,
  redirectedAt?: number,
): Promise<void> {
  const db = await getSqlServerDataSource()
  // Redirect, callback and access bookkeeping run after independent responses.
  // A terminal sample waits for a delayed redirect and an empty sample marks
  // the claim, so concurrent requests and the sweep can publish it only once.
  const rows: StoredLoginSample[] = await db.query(
    `MERGE [interactive_login_observations] WITH (HOLDLOCK) AS target
    USING (
      SELECT CONVERT(uniqueidentifier, @0) AS [id],
        CONVERT(tinyint, @1) AS [phase],
        CASE WHEN @1 = 2 THEN SYSUTCDATETIME()
          ELSE CONVERT(datetime2(3), @2, 126) END AS [expires_at],
        CONVERT(nvarchar(512), @3) AS [sample],
        CONVERT(datetime2(3), @4, 126) AS [latest_write_at],
        CONVERT(datetime2(3), @5, 126) AS [redirected_at]
    ) AS source ON target.[id] = source.[id]
    WHEN MATCHED AND SYSUTCDATETIME() <= source.[latest_write_at] AND (
      target.[phase] < source.[phase] OR (
        target.[redirected_at] IS NULL AND source.[redirected_at] IS NOT NULL
        AND (target.[phase] < 2 OR target.[sample] <> N'{}')
      )
    ) THEN
      UPDATE SET
        [phase] = CASE WHEN target.[phase] < source.[phase] THEN source.[phase] ELSE target.[phase] END,
        [expires_at] = CASE WHEN target.[phase] < source.[phase] THEN source.[expires_at] ELSE target.[expires_at] END,
        [sample] = CASE WHEN target.[phase] < source.[phase] THEN source.[sample] ELSE target.[sample] END,
        [redirected_at] = COALESCE(target.[redirected_at], source.[redirected_at])
    WHEN NOT MATCHED AND SYSUTCDATETIME() <= source.[latest_write_at] THEN
      INSERT ([id], [phase], [expires_at], [sample], [redirected_at])
      VALUES (source.[id], source.[phase], source.[expires_at], source.[sample], source.[redirected_at]);

    UPDATE [interactive_login_observations] SET [sample] = N'{}'
      OUTPUT DELETED.[phase], DELETED.[sample], DELETED.[redirected_at] AS [redirectedAt]
    WHERE [id] = CONVERT(uniqueidentifier, @0) AND [phase] = 2
      AND [sample] <> N'{}' AND [redirected_at] IS NOT NULL;`,
    [
      key.id,
      phaseNumber[phase],
      new Date(expiresAt).toISOString(),
      JSON.stringify(sample),
      new Date(expiresAt + writeGraceMs).toISOString(),
      redirectedAt === undefined ? null : new Date(redirectedAt).toISOString(),
    ],
  )
  for (const row of rows) recordStoredSample(row)
}

function recordStoredSample(row: StoredLoginSample): void {
  const { outcome, ...sample } = JSON.parse(
    row.sample,
  ) as Partial<TerminalLoginSample>
  recordLoginObservation({
    ...resolvedLoginStages(sample, row.redirectedAt),
    outcome:
      outcome ?? (row.phase === 0 ? 'no_callback' : 'no_access_decision'),
  })
}

export async function expireLoginObservations(now = Date.now()): Promise<void> {
  const db = await getSqlServerDataSource()
  const rows: StoredLoginSample[] = await db.query(
    `UPDATE TOP (${batchSize}) [interactive_login_observations]
       SET [phase] = 2, [sample] = N'{}'
       OUTPUT DELETED.[phase], DELETED.[sample], DELETED.[redirected_at] AS [redirectedAt]
     WHERE ([phase] < 2 OR [sample] <> N'{}')
       AND [expires_at] <= CONVERT(datetime2(3), @0, 126);`,
    [new Date(now - writeGraceMs).toISOString()],
  )
  for (const row of rows) recordStoredSample(row)
  await db.query(
    `DELETE TOP (${batchSize}) FROM [interactive_login_observations]
     WHERE [phase] = 2 AND [sample] = N'{}'
       AND [expires_at] <= CONVERT(datetime2(3), @0, 126);`,
    [new Date(now - retentionMs).toISOString()],
  )
}

export function startLoginObservationSweep(
  onSuccess: () => void,
): NodeJS.Timeout {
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
