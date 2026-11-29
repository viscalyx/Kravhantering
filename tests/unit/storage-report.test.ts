import { spawnSync } from 'node:child_process'
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createLinkedWorktreeFixture } from '@/tests/support/git-worktree-fixture'

const workspaceRoot = path.resolve(import.meta.dirname, '../..')
const storageReport = path.join(
  workspaceRoot,
  'scripts/azure-dev/templates/storage-report.sh',
)
const fixtureRoots = new Set<string>()

function fakeCommandPath() {
  const root = mkdtempSync(path.join(tmpdir(), 'storage-report-'))
  fixtureRoots.add(root)
  const bin = path.join(root, 'bin')
  mkdirSync(bin)
  const data = path.join(root, 'data')
  mkdirSync(data)
  const fakeDf = path.join(bin, 'df')
  writeFileSync(
    fakeDf,
    `#!/bin/sh
human=false
path_value=''
for argument in "$@"; do
  if [ "$argument" = '-hP' ]; then
    human=true
  elif [ "\${argument#-}" = "$argument" ]; then
    path_value="$argument"
  fi
done
if [ "$path_value" != '/' ]; then
  used_percent="\${FAKE_DATA_USED_PERCENT:-50}"
  device='/dev/fake-data'
  mount='/fake-data'
else
  used_percent="\${FAKE_ROOT_USED_PERCENT:-50}"
  device='/dev/fake-root'
  mount='/'
fi
available_percent=$((100 - used_percent))
if [ "$human" = true ]; then
  printf 'Filesystem Size Used Avail Use%% Mounted on\\n'
  printf '%s 100G %sG %sG %s%%%% %s\\n' \
    "$device" "$used_percent" "$available_percent" "$used_percent" "$mount"
else
  printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n'
  printf '%s 100 %s %s %s%%%% %s\\n' \
    "$device" "$used_percent" "$available_percent" "$used_percent" "$mount"
fi
`,
  )
  chmodSync(fakeDf, 0o755)
  return { bin, data }
}

function runCheck(rootUsed: number, dataUsed: number) {
  const { bin, data } = fakeCommandPath()
  return spawnSync('bash', [storageReport, '--check'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      FAKE_DATA_USED_PERCENT: String(dataUsed),
      FAKE_ROOT_USED_PERCENT: String(rootUsed),
      KRAV_STORAGE_DATA_MOUNT: data,
      PATH: `${bin}:${process.env.PATH}`,
    },
  })
}

function runReport(
  configureFixture?: (fixture: {
    bin: string
    workspace: string
    worktreeRoot: string
  }) => void,
) {
  const { bin, data } = fakeCommandPath()
  const workspace = path.join(data, 'workspace')
  const worktreeRoot = path.join(data, 'configured-worktrees')
  mkdirSync(workspace)
  mkdirSync(worktreeRoot)
  const fakeDu = path.join(bin, 'du')
  writeFileSync(
    fakeDu,
    `#!/bin/sh
for argument in "$@"; do
  if [ "\${argument#-}" = "$argument" ]; then
    measured_path="$argument"
  fi
done
if [ ! -e "$measured_path" ]; then
  exit 1
fi
printf '4.0K\\t%s\\n' "$measured_path"
`,
  )
  chmodSync(fakeDu, 0o755)
  // Keep privileged retries on the fixture PATH; real sudo can select host du.
  const fakeSudo = path.join(bin, 'sudo')
  writeFileSync(
    fakeSudo,
    `#!/bin/sh
if [ "$1" = '-n' ]; then
  shift
fi
exec "$@"
`,
  )
  chmodSync(fakeSudo, 0o755)
  for (const command of ['docker', 'podman']) {
    const fakeCommand = path.join(bin, command)
    writeFileSync(fakeCommand, '#!/bin/sh\nexit 0\n')
    chmodSync(fakeCommand, 0o755)
  }
  configureFixture?.({ bin, workspace, worktreeRoot })

  return {
    result: spawnSync('bash', [storageReport], {
      encoding: 'utf8',
      env: {
        ...process.env,
        KRAV_AZURE_WORKTREE_ROOT: worktreeRoot,
        KRAV_STORAGE_DATA_MOUNT: data,
        KRAV_STORAGE_WORKSPACE: workspace,
        PATH: `${bin}:${process.env.PATH}`,
      },
    }),
    workspace,
    worktreeRoot,
  }
}

afterEach(() => {
  for (const root of fixtureRoots) {
    rmSync(root, { force: true, recursive: true })
  }
  fixtureRoots.clear()
})

describe('storage-report', () => {
  it('stays silent while both filesystems are below the warning threshold', () => {
    const result = runCheck(79, 79)

    expect(result.status).toBe(0)
    expect(result.stdout).toBe('')
    expect(result.stderr).toBe('')
  })

  it('warns at 80 percent and points to the read-only report', () => {
    const result = runCheck(80, 79)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      'Storage warning: root filesystem is 80% used with 20G available.',
    )
    expect(result.stdout).toContain(
      'Run this command in the terminal for read-only diagnostics and cleanup suggestions:',
    )
    expect(result.stdout).toContain('\n  storage-report\n')
  })

  it('uses an urgent warning at 90 percent without failing the shell', () => {
    const result = runCheck(79, 90)

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      'Urgent storage warning: Azure data disk is 90% used with 10G available.',
    )
  })

  it('rejects unsupported arguments without changing storage', () => {
    const result = spawnSync('bash', [storageReport, '--clean'], {
      encoding: 'utf8',
    })

    expect(result.status).toBe(2)
    expect(result.stderr).toContain('Usage: storage-report [--check]')
  })

  it('sizes the configured non-default Azure worktree root', () => {
    const { result, workspace, worktreeRoot } = runReport()

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(`4.0K\t${worktreeRoot}`)
    expect(result.stdout).not.toContain(`${workspace}/.worktrees`)
  })

  it('maps container reclaimable categories to manual cleanup commands', () => {
    const { result } = runReport()

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      '  docker system df -v && docker image prune -a && docker builder prune\n',
    )
    expect(result.stdout).toContain(
      '  podman system df -v && podman system prune --all\n',
    )
    expect(result.stdout).toContain('  docker system df -v\n')
    expect(result.stdout).toContain('  podman system df -v\n')
    expect(result.stdout).toContain('  docker image prune -a\n')
    expect(result.stdout).toContain('  podman image prune -a\n')
    expect(result.stdout).toContain('docker builder prune')
    expect(result.stdout).toContain('  podman system prune --all\n')
    expect(result.stdout).toContain('  docker rm <container>\n')
    expect(result.stdout).toContain('  podman rm <container>\n')
    expect(result.stdout).toContain('Do not prune container volumes')
  })

  it('reports registered external worktrees by their actual paths', () => {
    let linkedWorktree = ''
    const { result } = runReport(({ workspace, worktreeRoot }) => {
      linkedWorktree = createLinkedWorktreeFixture({
        workspace,
        worktreeRoot,
      })
    })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      `${linkedWorktree} (4.0K): clean; commits remain on test/issue-1032`,
    )
  })

  it('reports missing worktrees and continues to cleanup suggestions', () => {
    let linkedWorktree = ''
    const { result } = runReport(({ workspace, worktreeRoot }) => {
      linkedWorktree = createLinkedWorktreeFixture({
        workspace,
        worktreeRoot,
      })
      rmSync(linkedWorktree, { recursive: true })
    })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain(
      `${linkedWorktree}: missing; review with git worktree prune --dry-run`,
    )
    expect(result.stdout).toContain(
      'Cleanup suggestions (never run automatically)',
    )
  })

  it.each(['partial output', 'no output'])(
    'continues to cleanup suggestions when sizing fails with %s',
    output => {
      const { result, workspace } = runReport(
        ({ bin, workspace, worktreeRoot }) => {
          createLinkedWorktreeFixture({ workspace, worktreeRoot })
          writeFileSync(
            path.join(bin, 'du'),
            `#!/bin/sh
${output === 'partial output' ? "printf '4.0K\\tpartial\\n'" : ''}
exit 1
`,
          )
        },
      )

      expect(result.status).toBe(0)
      expect(result.stdout).toContain(
        `${workspace} (unknown size): primary worktree, keep`,
      )
      expect(result.stdout).toContain('Candidate command: git')
      expect(result.stdout).toContain(
        'Cleanup suggestions (never run automatically)',
      )
    },
  )
})
