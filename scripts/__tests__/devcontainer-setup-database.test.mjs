// @vitest-environment node
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

describe('devcontainer database setup', () => {
  let directory

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'devcontainer-db-'))
    writeFileSync(
      join(directory, 'npm'),
      `#!/bin/sh
if [ -e "$CALL_LOG" ]; then
    setup_status=$RETRY_STATUS
else
    setup_status=$FIRST_STATUS
fi
printf 'npm %s\n' "$*" >> "$CALL_LOG"
exit "$setup_status"
`,
      { mode: 0o700 },
    )
    writeFileSync(
      join(directory, 'sleep'),
      '#!/bin/sh\nprintf "sleep %s\\n" "$*" >> "$CALL_LOG"\n',
      { mode: 0o700 },
    )
  })

  afterEach(() => {
    rmSync(directory, { recursive: true, force: true })
  })

  it.each([
    { first: 0, retry: 1, status: 0, retries: false },
    { first: 1, retry: 0, status: 0, retries: true },
    { first: 1, retry: 23, status: 23, retries: true },
  ])(
    'reports status $status when the first setup exits $first and the retry exits $retry',
    ({ first, retry, status, retries }) => {
      const callLog = join(directory, 'calls')
      const result = spawnSync('sh', ['.devcontainer/setup-database.sh'], {
        encoding: 'utf8',
        env: {
          ...process.env,
          PATH: [directory, process.env.PATH].join(delimiter),
          CALL_LOG: callLog,
          FIRST_STATUS: String(first),
          RETRY_STATUS: String(retry),
        },
      })

      expect(result.status).toBe(status)
      expect(readFileSync(callLog, 'utf8').trim().split('\n')).toEqual(
        retries
          ? ['npm run db:setup', 'sleep 10', 'npm run db:setup']
          : ['npm run db:setup'],
      )
      expect(result.stderr.includes('Check the database container logs.')).toBe(
        status !== 0,
      )
    },
  )
})
