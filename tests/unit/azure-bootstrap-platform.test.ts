import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const bootstrap = readFileSync(
  'scripts/azure-dev/templates/bootstrap-host.sh',
  'utf8',
)
const selector = bootstrap.match(
  /select_host_platform\(\) \{[\s\S]*?\n\}/u,
)?.[0]

function selectPlatform(args: string[]) {
  return spawnSync(
    'bash',
    [
      '-c',
      `set -eu\nlog() { printf '%s\\n' "$*" >&2; }\n${selector}\nselect_host_platform "$@"\nprintf '%s %s\\n' "$HOST_CODENAME" "$HOST_DOTNET_MAJOR"`,
      'platform-test',
      ...args,
    ],
    { encoding: 'utf8' },
  )
}

describe('Azure bootstrap supported host platform', () => {
  it.each(['26.04.1', '26.04.2', '26.04.10'])(
    'selects native Resolute packages for Ubuntu %s',
    version => {
      const result = selectPlatform([
        'ubuntu',
        '26.04',
        `${version} LTS (Resolute Raccoon)`,
        'resolute',
        'amd64',
      ])
      expect(result.status).toBe(0)
      expect(result.stdout).toBe('resolute 10\n')
    },
  )

  it('requests passt for rootless Podman builds on Resolute', () => {
    const installPackages = bootstrap.match(
      /install_host_packages\(\) \{[\s\S]*?\n\}/u,
    )?.[0]
    const script = `
      set -euo pipefail
      DOTENV_LINTER_INSTALLER="$(mktemp)"
      trap 'rm -f "$DOTENV_LINTER_INSTALLER"' EXIT
      configure_repositories() { :; }
      apt-get() {
        if [ "$1" = install ]; then printf '%s\\n' "$@"; fi
      }
      ${selector}
      ${installPackages}
      select_host_platform ubuntu 26.04 '26.04.1 LTS' resolute amd64
      install_host_packages
    `
    const result = spawnSync('bash', ['-c', script], { encoding: 'utf8' })
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout.split('\n')).toContain('passt')
  })

  it('preserves Noble package selection for supported existing hosts', () => {
    const result = selectPlatform([
      'ubuntu',
      '24.04',
      '24.04.4 LTS (Noble Numbat)',
      'noble',
      'amd64',
    ])
    expect(result.status).toBe(0)
    expect(result.stdout).toBe('noble 8\n')
  })

  it.each([
    ['ubuntu', '26.04', '26.04 LTS', 'resolute', 'amd64'],
    ['ubuntu', '26.04', '26.04.0 LTS', 'resolute', 'amd64'],
    ['ubuntu', '26.04', '26.04.1 LTS', 'noble', 'amd64'],
    ['ubuntu', '26.04', '', 'resolute', 'amd64'],
    ['ubuntu', '26.10', '26.10', 'stately', 'amd64'],
    ['debian', '26.04', '26.04.1 LTS', 'resolute', 'amd64'],
    ['ubuntu', '26.04', '26.04.1 LTS', 'resolute', 'arm64'],
  ])('rejects unsupported guest identity %j %j %j %j %j', (...args) => {
    const result = selectPlatform(args)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Unsupported Azure development host')
  })
})

const sandbox = bootstrap
  .match(/configure_codex_sandbox\(\) \{[\s\S]*?\n\}/u)?.[0]
  .replaceAll('/etc/apparmor.d/', 'etc/apparmor.d/')
  .replaceAll('/usr/share/apparmor/', 'usr/share/apparmor/')
  .replaceAll('/usr/bin/bwrap', 'usr/bin/bwrap')

function configureSandbox(layout: string, probeStatus = 0) {
  const script = `
    set -euo pipefail
    root="$(mktemp -d)"
    trap 'rm -rf "$root"' EXIT
    cd "$root"
    mkdir -p etc/apparmor.d usr/share/apparmor/extra-profiles usr/bin
    touch usr/bin/bwrap
    chmod +x usr/bin/bwrap
    case "$1" in
      installed|both) echo installed > etc/apparmor.d/bwrap-userns-restrict ;;
    esac
    case "$1" in
      extra|both) echo extra > usr/share/apparmor/extra-profiles/bwrap-userns-restrict ;;
    esac
    VSCODE_USER=vscode
    log() { echo "$*" >&2; }
    apparmor_parser() {
      [[ "$1" == -r && "$2" == etc/apparmor.d/bwrap-userns-restrict ]]
      cat "$2"
    }
    runuser() { echo "$*"; return "$probe_status"; }
    probe_status="$2"
    ${sandbox}
    configure_codex_sandbox
  `
  return spawnSync(
    'bash',
    ['-c', script, 'sandbox', layout, String(probeStatus)],
    {
      encoding: 'utf8',
    },
  )
}

describe('Azure bootstrap Bubblewrap AppArmor profile', () => {
  it.each([
    ['installed', 'installed'],
    ['both', 'installed'],
    ['extra', 'extra'],
  ])(
    'loads the correct profile for the %s layout before probing',
    (layout, profile) => {
      const result = configureSandbox(layout)
      expect(result.status).toBe(0)
      expect(result.stdout).toContain(`${profile}\n-u vscode -- usr/bin/bwrap`)
      expect(result.stdout).toContain(
        '--unshare-user --unshare-pid --unshare-net',
      )
    },
  )

  it('stops before probing when neither profile exists', () => {
    const result = configureSandbox('missing')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Bubblewrap AppArmor profile is missing')
    expect(result.stdout).toBe('')
  })

  it('rejects a failed namespace probe with an installed profile', () => {
    const result = configureSandbox('installed', 1)
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('Bubblewrap cannot create')
  })
})
