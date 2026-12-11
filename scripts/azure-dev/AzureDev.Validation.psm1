Set-StrictMode -Version Latest

$script:AzureDevTerminalFontFamily = 'MesloLGS Nerd Font Mono'
$script:AzureDevTerminalFontFile = 'MesloLGSNerdFontMono-Regular.ttf'

function Test-AzureDevTerminalFontInstalled {
  [CmdletBinding()]
  param()

  $fontPaths = if ($IsMacOS) {
    @(
      (Join-Path $HOME "Library/Fonts/$script:AzureDevTerminalFontFile"),
      "/Library/Fonts/$script:AzureDevTerminalFontFile",
      "/System/Library/Fonts/$script:AzureDevTerminalFontFile"
    )
  } elseif ($IsWindows) {
    @(
      (Join-Path $env:LOCALAPPDATA "Microsoft/Windows/Fonts/$script:AzureDevTerminalFontFile"),
      (Join-Path $env:WINDIR "Fonts/$script:AzureDevTerminalFontFile")
    )
  } else {
    @(
      (Join-Path $HOME ".local/share/fonts/$script:AzureDevTerminalFontFile"),
      (Join-Path $HOME ".fonts/$script:AzureDevTerminalFontFile"),
      "/usr/local/share/fonts/$script:AzureDevTerminalFontFile",
      "/usr/share/fonts/$script:AzureDevTerminalFontFile"
    )
  }

  if (@($fontPaths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf }).Count -gt 0) {
    return $true
  }

  if ($IsWindows) {
    foreach ($registryPath in @(
      'HKCU:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts',
      'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts'
    )) {
      if (-not (Test-Path -LiteralPath $registryPath)) {
        continue
      }
      $fontProperties = (Get-ItemProperty -LiteralPath $registryPath).PSObject.Properties
      if (@($fontProperties | Where-Object {
        $_.Name -like "*$script:AzureDevTerminalFontFamily*"
      }).Count -gt 0) {
        return $true
      }
    }
  }

  if ($IsLinux) {
    $fontConfig = Get-Command 'fc-list' -ErrorAction SilentlyContinue
    if ($null -ne $fontConfig) {
      $fontFamilies = & $fontConfig.Source ':' 'family' 2>$null
      if (
        $LASTEXITCODE -eq 0 -and
        ($fontFamilies -join "`n").Contains($script:AzureDevTerminalFontFamily)
      ) {
        return $true
      }
    }
  }

  return $false
}

function Assert-AzureDevTerminalFontInstalled {
  [CmdletBinding()]
  param()

  $vscodeInstructions = (
    "You must configure VS Code terminal.integrated.fontFamily as " +
    "'$script:AzureDevTerminalFontFamily'."
  )

  if (Test-AzureDevTerminalFontInstalled) {
    Write-Host (
      "Workstation font '$script:AzureDevTerminalFontFamily' found. " +
      $vscodeInstructions
    )
    return
  }

  $installInstructions = if ($IsMacOS) {
    'On macOS, run: brew install --cask font-meslo-lg-nerd-font.'
  } elseif ($IsWindows) {
    'On Windows, download Meslo from Nerd Fonts and install the MesloLGS Nerd Font Mono faces.'
  } elseif ($IsLinux) {
    'On Linux, install the MesloLGS Nerd Font Mono faces and refresh fontconfig with fc-cache -f.'
  } else {
    'Download Meslo from Nerd Fonts and install the MesloLGS Nerd Font Mono faces.'
  }

  throw (
    "Required workstation font '$script:AzureDevTerminalFontFamily' was not found. " +
    'Powerlevel10k is rendered by the local terminal, not by the Azure VM. ' +
    "$installInstructions $vscodeInstructions Then run setup again."
  )
}

function Invoke-AzureDevSmokeValidation {
  [CmdletBinding(SupportsShouldProcess = $true)]
  param(
    [Parameter(Mandatory = $true)]
    [pscustomobject]$Context,

    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[0-9]+\.[0-9]+\.[0-9]+$')]
    [string]$ExpectedCodexVersion
  )

  Assert-AzureDevSshHostTrust -Context $Context

  $remoteScript = @'
set -Eeuo pipefail
trap 'exit_code=$?; printf "Smoke validation command failed at line %s (exit %s): %s\n" "${LINENO}" "${exit_code}" "${BASH_COMMAND}" >&2; exit "${exit_code}"' ERR
expected_git_user_name="$1"
expected_git_user_email="$2"
expected_git_ssh_signing_public_key="$3"
expected_codex_version="$4"
managed_codex_launcher=/home/vscode/.local/bin/codex
managed_codex_bin=/home/vscode/.local/bin
managed_codex_release_root=/home/vscode/.codex/packages/standalone/releases
managed_codex_path=/home/vscode/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
legacy_codex_launcher=/usr/local/bin/codex
export HOME=/home/vscode
export XDG_CONFIG_HOME="${HOME}/.config"
export XDG_DATA_HOME="${HOME}/.local/share"
export TMPDIR=/var/tmp/krav-vscode
export TMP=/var/tmp/krav-vscode
export TEMP=/var/tmp/krav-vscode
export npm_config_cache=/mnt/krav-azure-dev-data/cache/npm/vscode
export XDG_RUNTIME_DIR="/run/user/$(id -u)"
export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
export CONTAINERS_CONF="${HOME}/.config/containers/containers.conf"
export CONTAINERS_STORAGE_CONF="${HOME}/.config/containers/storage.conf"

managed_units=(
  krav-codex-app-server.service
  krav-db.service
  krav-idp.service
  krav-otel-collector.service
  krav-otel-grafana.service
  krav-kong.service
  krav-hsa-directory-mock.service
  krav-hsa-person-lookup-adapter.service
)
managed_containers=(
  db
  idp
  krav-otel-collector
  krav-otel-grafana
  kong
  hsa-directory-mock
  hsa-person-lookup-adapter
)

dump_smoke_diagnostics() {
  printf '\nAzure VM smoke validation diagnostics\n'
  printf '\nListening TCP sockets:\n'
  ss -ltn || true
  printf '\nUser systemd environment:\n'
  systemctl --user show-environment || true
  printf '\nCodex app-server daemon:\n'
  "${managed_codex_launcher}" app-server daemon version || true
  printf '\nFailed user services:\n'
  systemctl --user --failed --no-pager || true

  local unit
  for unit in "${managed_units[@]}"; do
    printf '\nService status for %s:\n' "${unit}"
    systemctl --user status "${unit}" --no-pager || true
    printf '\nService journal for %s:\n' "${unit}"
    journalctl --user -u "${unit}" -n 80 --no-pager || true
  done

  printf '\nPodman containers:\n'
  podman ps -a || true
  printf '\nPodman store:\n'
  podman info --format 'GraphRoot={{.Store.GraphRoot}} RunRoot={{.Store.RunRoot}}' || true
  printf '\nPodman networks:\n'
  podman network ls || true
  printf '\nPodman volumes:\n'
  podman volume ls || true

  local container
  for container in "${managed_containers[@]}"; do
    printf '\nContainer logs for %s:\n' "${container}"
    podman logs --tail 100 "${container}" || true
  done
}

require_loopback_port() {
  local name="$1"
  local port="$2"
  local attempt

  for attempt in $(seq 1 24); do
    if ss -ltn | grep -q "127.0.0.1:${port}"; then
      return
    fi
    sleep 5
  done

  printf 'Missing loopback listener for %s on 127.0.0.1:%s\n' "${name}" "${port}"
  dump_smoke_diagnostics
  exit 1
}

deduplicate_path() {
  local original_path="$1"
  local entry
  local normalized_path=''
  local path_entries=()

  case "${original_path}" in
    :*|*::*|*:)
      return 1
      ;;
  esac
  IFS=: read -r -a path_entries <<< "${original_path}"
  for entry in "${path_entries[@]}"; do
    case ":${normalized_path}:" in
      *":${entry}:"*) continue ;;
    esac
    normalized_path="${normalized_path:+${normalized_path}:}${entry}"
  done
  printf '%s\n' "${normalized_path}"
}

wait_for_sql_server_login() {
  local attempt
  local wait_output

  wait_output="$(mktemp)"
  for attempt in $(seq 1 8); do
    printf 'Waiting for SQL Server login readiness, attempt %s/8...\n' "${attempt}"
    if node scripts/db-sqlserver-admin.mjs wait >"${wait_output}" 2>&1; then
      cat "${wait_output}"
      rm -f "${wait_output}"
      return
    fi

    if [ "${attempt}" -lt 8 ]; then
      sleep 10
    fi
  done

  printf 'SQL Server did not become login-ready before database setup.\n'
  printf '\nLast db:wait output:\n'
  cat "${wait_output}" || true
  rm -f "${wait_output}"
  dump_smoke_diagnostics
  exit 1
}

run_workspace_command_or_diagnose() {
  local description="$1"
  shift

  if "$@"; then
    return
  fi

  printf '%s failed.\n' "${description}"
  dump_smoke_diagnostics
  exit 1
}

python3 - <<'PY'
from pathlib import Path
import os
import tomllib

config = tomllib.loads(
    Path('/home/vscode/.codex/config.toml').read_text(encoding='utf-8')
)
assert config['approval_policy'] == 'never'
assert config['default_permissions'] == 'kravhantering-development'
assert config['projects']['/workspace']['trust_level'] == 'trusted'
profile = config['permissions']['kravhantering-development']
assert profile['extends'] == ':workspace'
assert profile['filesystem']['~/.codex/skills'] == 'write'
assert profile['filesystem']['/mnt/krav-azure-dev-data/.worktrees'] == 'write'
assert profile['filesystem'][':workspace_roots'] == {
    '.codex': 'write',
    '.git': 'write',
}
assert profile['network']['enabled'] is True
assert profile['network']['allow_local_binding'] is True
assert profile['network']['domains'] == {
    'localhost': 'allow',
    '127.0.0.1': 'allow',
    '::1': 'allow',
}
podman_socket = f'/run/user/{os.getuid()}/podman/podman.sock'
assert profile['network']['unix_sockets'] == {podman_socket: 'allow'}
assert config['shell_environment_policy']['set']['CONTAINER_HOST'] == f'unix://{podman_socket}'
PY

sudo -n test -f /etc/apparmor.d/bwrap-userns-restrict
/usr/bin/bwrap \
  --ro-bind / / \
  --dev /dev \
  --proc /proc \
  --unshare-user \
  --unshare-pid \
  --unshare-net \
  -- /bin/true

user_directories=(
  "${HOME}"
  "${HOME}/.cache"
  "${HOME}/.codex"
  "${HOME}/.vscode-server"
  "${XDG_CONFIG_HOME}"
  "${XDG_DATA_HOME}"
  "${HOME}/.local/state"
  "${TMPDIR}"
  "${npm_config_cache}"
)
for user_directory in "${user_directories[@]}"; do
  if ! write_probe="$(mktemp "${user_directory}/.krav-write-probe.XXXXXX")"; then
    printf 'User directory is not writable: %s\n' "${user_directory}"
    dump_smoke_diagnostics
    exit 1
  fi
  rm -f "${write_probe}"
done

test -d /workspace
test "$(stat -c '%U' /workspace)" = "vscode"
test -d /workspace/.git
if ! {
  sudo -n test -f /etc/ssh/sshd_config.d/00-kravhantering-root-login.conf &&
    sudo -n test -f /etc/ssh/sshd_config.d/01-kravhantering-environment.conf &&
    root_login_policy="$(
      sudo -n /usr/sbin/sshd -T \
        -C user=root,host=localhost,addr=127.0.0.1 \
        | awk '$1 == "permitrootlogin" { print $2 }'
    )" &&
    test "${root_login_policy}" = "no" &&
    sudo -n /usr/sbin/sshd -T \
      -C user=vscode,host=localhost,addr=127.0.0.1 \
      | grep -E '^acceptenv (.* )?GH_TOKEN( |$)' >/dev/null &&
    sudo -n /usr/sbin/sshd -T \
      -C user=vscode,host=localhost,addr=127.0.0.1 \
      | grep -E '^acceptenv (.* )?COPILOT_GITHUB_TOKEN( |$)' >/dev/null
}; then
  printf 'SSH root-login or environment validation failed.\n'
  dump_smoke_diagnostics
  exit 1
fi
effective_ssh_path() {
  sudo -n /usr/sbin/sshd -T \
    -C "user=$1,host=localhost,addr=127.0.0.1" |
    awk '$1 == "setenv" { for (i = 2; i <= NF; i++) if ($i ~ /^PATH=/) { sub(/^PATH=/, "", $i); print $i } }'
}
test "$(effective_ssh_path vscode)" = "${managed_codex_path}"
for privileged_account in root nobody; do
  if [[ ":$(effective_ssh_path "${privileged_account}"):" == *":${managed_codex_bin}:"* ]]; then
    printf 'SSH command path for %s exposes the vscode-managed directory.\n' "${privileged_account}"
    exit 1
  fi
done
findmnt /mnt/krav-azure-dev-data >/dev/null
findmnt /workspace >/dev/null
findmnt /var/lib/krav-azure-dev >/dev/null
findmnt /home/vscode/.local/share/containers/storage >/dev/null
findmnt /home/vscode/.vscode-server >/dev/null
findmnt /home/vscode/.codex >/dev/null
findmnt /home/vscode/.cache >/dev/null
findmnt /var/tmp/krav-vscode >/dev/null
findmnt /var/lib/docker >/dev/null
findmnt /var/lib/containerd >/dev/null
data_device_real="$(readlink -f /dev/disk/azure/scsi1/lun0)"
data_mount_source="$(findmnt -n -o SOURCE /mnt/krav-azure-dev-data)"
data_mount_real="$(readlink -f "${data_mount_source}")"
test "${data_mount_real}" = "${data_device_real}"
data_device_number="$(stat -c '%d' /mnt/krav-azure-dev-data)"
worktree-storage validate
codex sandbox -P kravhantering-development -C /workspace -- python3 - <<'PY'
from pathlib import Path
from tempfile import TemporaryDirectory

with TemporaryDirectory(dir='/mnt/krav-azure-dev-data/.worktrees') as directory:
    probe = Path(directory) / 'write-probe'
    probe.write_text('Codex worktree storage probe\n', encoding='utf-8')
    assert probe.read_text(encoding='utf-8') == 'Codex worktree storage probe\n'
PY
test "$(stat -c '%d' /workspace)" = "${data_device_number}"
test "$(stat -c '%d' /var/lib/krav-azure-dev)" = "${data_device_number}"
test "$(stat -c '%d' /home/vscode/.local/share/containers/storage)" = "${data_device_number}"
test "$(stat -c '%d' /home/vscode/.vscode-server)" = "${data_device_number}"
test "$(stat -c '%d' /home/vscode/.codex)" = "${data_device_number}"
test "$(stat -c '%d' /home/vscode/.cache)" = "${data_device_number}"
test "$(stat -c '%d' /var/tmp/krav-vscode)" = "${data_device_number}"
test "$(stat -c '%d' /var/lib/docker)" = "${data_device_number}"
test "$(stat -c '%d' /var/lib/containerd)" = "${data_device_number}"
test "$(stat -c '%d' /mnt/krav-azure-dev-data/cache/npm/vscode)" = "${data_device_number}"
grep -Fq 'graphroot = "/home/vscode/.local/share/containers/storage"' /home/vscode/.config/containers/storage.conf
grep -Fq 'rootless_storage_path = "/home/vscode/.local/share/containers/storage"' /home/vscode/.config/containers/storage.conf
test "$(podman info --format '{{.Store.GraphRoot}}')" = "/home/vscode/.local/share/containers/storage"
podman network exists krav-support
test "$(command -v podman)" = /home/vscode/.local/bin/podman
systemctl --user is-enabled --quiet podman.socket
systemctl --user is-active --quiet podman.socket
codex sandbox -P kravhantering-development -C /workspace -- \
  env CONTAINER_HOST="unix://${XDG_RUNTIME_DIR}/podman/podman.sock" \
  bash -euo pipefail -c '
    test "$(podman info --format "{{.Store.GraphRoot}}")" = "/home/vscode/.local/share/containers/storage"
    podman ps --format "{{.Names}}"
    podman run --rm --pull=never --network none --read-only \
      --cap-drop=all --security-opt=no-new-privileges --entrypoint node \
      localhost/kravhantering/hsa-directory-mock:local \
      -e "console.log(\"Codex Podman container probe passed\")"
  '
node --version 2>/dev/null | grep -Eq '^v26\.'
npm --version >/dev/null 2>&1
test "$(npm config get cache)" = "/mnt/krav-azure-dev-data/cache/npm/vscode"
storage-report --help >/dev/null
zsh -ic 'test "$TMPDIR" = /var/tmp/krav-vscode && test "$npm_config_cache" = /mnt/krav-azure-dev-data/cache/npm/vscode'
bash /workspace/scripts/azure-dev/templates/bootstrap-host.sh --validate-host
(cd /workspace && dotnet tool run dotnet-gitversion /version)
git --version >/dev/null 2>&1
test "$(git config --global --get user.name)" = "${expected_git_user_name}"
test "$(git config --global --get user.email)" = "${expected_git_user_email}"
if [ -n "${expected_git_ssh_signing_public_key}" ]; then
  test "$(git config --global --get gpg.format)" = "ssh"
  test "$(git config --global --get commit.gpgsign)" = "true"
  test "$(git config --global --get user.signingkey)" = \
    "key::${expected_git_ssh_signing_public_key}"
  if git config --global --get gpg.ssh.program >/dev/null; then
    printf 'Remote gpg.ssh.program must use the Linux default.\n'
    exit 1
  fi
  if [ -z "${SSH_AUTH_SOCK:-}" ] || [ ! -S "${SSH_AUTH_SOCK}" ]; then
    printf 'SSH agent forwarding is unavailable for Git commit signing.\n'
    exit 1
  fi
  expected_signing_key_identity="$(
    printf '%s\n' "${expected_git_ssh_signing_public_key}" |
      awk '{ print $1 " " $2 }'
  )"
  forwarded_signing_keys="$(ssh-add -L 2>/dev/null || true)"
  if ! printf '%s\n' "${forwarded_signing_keys}" |
    awk 'NF >= 2 { print $1 " " $2 }' |
    grep -Fqx -- "${expected_signing_key_identity}"; then
    printf 'The configured Git signing key is not available from the forwarded SSH agent.\n'
    exit 1
  fi

  signing_probe_dir="$(mktemp -d)"
  git init -q "${signing_probe_dir}"
  signing_probe_tree="$(git -C "${signing_probe_dir}" mktree </dev/null)"
  if ! signing_probe_commit="$(
    printf 'Azure SSH signing probe\n' |
      git -C "${signing_probe_dir}" commit-tree -S "${signing_probe_tree}"
  )"; then
    rm -rf "${signing_probe_dir}"
    printf 'Git could not create a commit with the forwarded SSH signing key.\n'
    exit 1
  fi
  if ! git -C "${signing_probe_dir}" cat-file commit "${signing_probe_commit}" |
    grep -Fq 'gpgsig -----BEGIN SSH SIGNATURE-----'; then
    rm -rf "${signing_probe_dir}"
    printf 'Git signing probe did not contain an SSH signature.\n'
    exit 1
  fi
  rm -rf "${signing_probe_dir}"
fi
gh --version >/dev/null 2>&1
btop --version >/dev/null 2>&1
test "$(deduplicate_path "${PATH}")" = "${managed_codex_path}"
test ! -e "${legacy_codex_launcher}" && test ! -L "${legacy_codex_launcher}" || {
  printf 'A legacy Codex launcher exists at %s; replacement-only setup is required.\n' "${legacy_codex_launcher}"
  exit 1
}
test -L "${managed_codex_launcher}"
managed_codex_target="$(readlink -f -- "${managed_codex_launcher}")"
case "${managed_codex_target}" in
  "${managed_codex_release_root}"/*) ;;
  *)
    printf 'Managed Codex launcher resolves outside the private standalone release root.\n'
    exit 1
    ;;
esac
test -f "${managed_codex_target}"
test "$(stat -c '%U:%G' "${managed_codex_target}")" = 'vscode:vscode'
test "$(stat -c '%a' /home/vscode/.local)" = '700'
test "$(stat -c '%U:%G' /home/vscode/.local)" = 'vscode:vscode'
test "$(stat -c '%a' "${managed_codex_bin}")" = '700'
test "$(stat -c '%U:%G' "${managed_codex_bin}")" = 'vscode:vscode'
test "$(stat -c '%a' /home/vscode/.codex)" = '700'
test "$(stat -c '%U:%G' /home/vscode/.codex)" = 'vscode:vscode'
test "$(stat -c '%a' /home/vscode/.codex/config.toml)" = '600'
test "$(stat -c '%U:%G' /home/vscode/.codex/config.toml)" = 'vscode:vscode'
test -x "${managed_codex_target}"
test "$("${managed_codex_target}" --version)" = "codex-cli ${expected_codex_version}"
test "$(bash --login -c 'command -v codex')" = "${managed_codex_launcher}"
test "$(bash --login -c 'type -t codex')" = 'file'
test "$(zsh -ic 'whence -p codex')" = "${managed_codex_launcher}"
zsh -ic '(( ! $+aliases[codex] && ! $+functions[codex] ))'
systemctl --user is-enabled --quiet krav-codex-app-server.service
systemctl --user is-active --quiet krav-codex-app-server.service
if ! codex_daemon_version="$(
  "${managed_codex_launcher}" app-server daemon version
)" || ! printf '%s\n' "${codex_daemon_version}" | jq -e \
  --arg expectedVersion "${expected_codex_version}" \
  --arg expectedSocket '/home/vscode/.codex/app-server-control/app-server-control.sock' \
  '(.status == "running") and
    .backend == "pid" and
    .managedCodexVersion == $expectedVersion and
    .cliVersion == $expectedVersion and
    .appServerVersion == $expectedVersion and
    .socketPath == $expectedSocket' >/dev/null; then
  printf 'Shared Codex app-server daemon is not ready.\n'
  dump_smoke_diagnostics
  exit 1
fi
for isolated_account in root nobody; do
  isolated_home="$(getent passwd "${isolated_account}" | cut -d: -f6)"
  sudo -n -u "${isolated_account}" env HOME="${isolated_home}" \
    bash --login -c \
    'case ":${PATH}:" in *:/home/vscode/.local/bin:*) exit 1 ;; esac'
done
copilot --version >/dev/null 2>&1
docker --version >/dev/null 2>&1
docker compose version >/dev/null 2>&1
docker buildx version >/dev/null 2>&1
podman --version >/dev/null 2>&1
podman-compose --version >/dev/null 2>&1
python3 --version >/dev/null 2>&1
dotenv-linter --version >/dev/null 2>&1
lychee --version >/dev/null 2>&1
test -x /workspace/node_modules/.bin/playwright
/workspace/node_modules/.bin/playwright --version >/dev/null 2>&1
loginctl show-user vscode -p Linger | grep -q 'Linger=yes'
check_user_service() {
  local unit="$1"
  local container="${2:-}"
  if systemctl --user is-active --quiet "${unit}"; then
    return
  fi

  printf 'User service is not active: %s\n' "${unit}"
  if [ -n "${container}" ]; then
    printf '\nContainer logs for %s:\n' "${container}"
    podman logs --tail 120 "${container}" || true
  fi
  dump_smoke_diagnostics
  exit 1
}
check_user_service krav-db.service db
check_user_service krav-idp.service idp
check_user_service krav-kong.service kong
check_user_service krav-hsa-directory-mock.service hsa-directory-mock
check_user_service krav-hsa-person-lookup-adapter.service hsa-person-lookup-adapter
require_loopback_port 'SQL Server' 1433
require_loopback_port 'Keycloak' 8080
for service in grafana loki tempo prometheus collector; do
  check_user_service "krav-otel-${service}.service" "krav-otel-${service}"
done
require_loopback_port 'Grafana' 3300
require_loopback_port 'OTLP gRPC' 14317
require_loopback_port 'OTLP HTTP' 14318
curl --fail --silent --show-error --output /dev/null --retry 30 --retry-connrefused \
  http://127.0.0.1:3300/api/health
# Exercise the service name and query endpoint used by the dashboards.
for attempt in $(seq 1 30); do
  if timeout 5 podman exec krav-otel-prometheus /bin/promtool query instant \
    http://prometheus:9090 'vector(1)' >/dev/null; then
    break
  fi
  if [ "${attempt}" -eq 30 ]; then
    printf 'Cannot query Prometheus by its telemetry network name.\n' >&2
    exit 1
  fi
  sleep 2
done
require_loopback_port 'Kong HSA proxy' 18443
if ! grep -Fq 'HSA_PERSON_LOOKUP_URL=https://127.0.0.1:18443/hsa/person-records/lookup' /workspace/.env.development.local; then
  printf 'Missing managed HSA_PERSON_LOOKUP_URL in /workspace/.env.development.local\n'
  dump_smoke_diagnostics
  exit 1
fi
hsa_response="$(mktemp)"
hsa_headers="$(mktemp)"
hsa_exit=1
hsa_status=000
hsa_succeeded=false
for attempt in $(seq 1 24); do
  : > "${hsa_response}"
  : > "${hsa_headers}"
  if hsa_status="$(curl -s --resolve kong:18443:127.0.0.1 \
    --cacert /workspace/.hsa-mtls/app/kong-server-ca.crt \
    --cert /workspace/.hsa-mtls/app/app-client.crt \
    --key /workspace/.hsa-mtls/app/app-client.key \
    -o "${hsa_response}" -D "${hsa_headers}" -w '%{http_code}' -X POST https://kong:18443/hsa/person-records/lookup \
    -H 'content-type: application/json' \
    -H "X-Kravhantering-HSA-Correlation-ID: $(cat /proc/sys/kernel/random/uuid)" \
    --data '{"hsaId":"SE5560000001-manualarea1"}')"; then
    hsa_exit=0
  else
    hsa_exit=$?
  fi
  if [ "${hsa_exit}" -eq 0 ] && [ "${hsa_status}" = "200" ]; then
    hsa_succeeded=true
    break
  fi
  if [ "${attempt}" -lt 24 ]; then
    sleep 5
  fi
done
if [ "${hsa_succeeded}" != "true" ]; then
  printf 'HSA smoke request failed. curl exit: %s HTTP status: %s\n' "${hsa_exit}" "${hsa_status:-unknown}"
  printf '\nResponse headers:\n'
  cat "${hsa_headers}" || true
  printf '\nResponse body:\n'
  cat "${hsa_response}" || true
  printf '\nKong health:\n'
  podman exec kong kong health || true
  printf '\nKong root HTTPS probe:\n'
  curl -sv --resolve kong:18443:127.0.0.1 \
    --cacert /workspace/.hsa-mtls/app/kong-server-ca.crt \
    --cert /workspace/.hsa-mtls/app/app-client.crt \
    --key /workspace/.hsa-mtls/app/app-client.key \
    https://kong:18443/ >/dev/null || true
  dump_smoke_diagnostics
  rm -f "${hsa_response}" "${hsa_headers}"
  exit 1
fi
rm -f "${hsa_response}" "${hsa_headers}"
cd /workspace
wait_for_sql_server_login
run_workspace_command_or_diagnose 'SQL Server database setup' npm run db:setup
run_workspace_command_or_diagnose 'SQL Server health check' npm run db:health
run_workspace_command_or_diagnose 'SQL Server runtime permission status' npm run db:permission-status
run_workspace_command_or_diagnose 'Playwright dry-run install check' ./node_modules/.bin/playwright install --dry-run chromium
'@

  $remoteScriptLiteral = ConvertTo-AzureDevShellLiteral -Value $remoteScript
  $gitUserNameLiteral = ConvertTo-AzureDevShellLiteral `
    -Value $Context.Config.GitUserName
  $gitUserEmailLiteral = ConvertTo-AzureDevShellLiteral `
    -Value $Context.Config.GitUserEmail
  $gitSshSigningPublicKeyLiteral = if (
    [string]::IsNullOrWhiteSpace($Context.Config.GitSshSigningPublicKey)
  ) {
    "''"
  } else {
    ConvertTo-AzureDevShellLiteral `
      -Value $Context.Config.GitSshSigningPublicKey
  }
  $command = (
    "bash -lc $remoteScriptLiteral -- " +
    "$gitUserNameLiteral $gitUserEmailLiteral " +
    "$gitSshSigningPublicKeyLiteral $ExpectedCodexVersion"
  )

  if ($PSCmdlet.ShouldProcess($Context.Config.SshHostAlias, 'Run smoke validation')) {
    $arguments = [System.Object[]]@(
      '-o',
      'BatchMode=yes',
      '-o',
      'ClearAllForwardings=yes'
    )
    $arguments += $Context.Config.SshHostKeyArguments
    $arguments += [System.Object[]]@(
      $Context.Config.SshHostAlias,
      $command
    )
    $result = Invoke-AzureDevNativeCommand `
      -FilePath 'ssh' `
      -Arguments $arguments
    if ($result.ExitCode -ne 0) {
      throw "Azure VM smoke validation failed.`n$($result.Text.Trim())"
    }
  }
}

function Invoke-AzureDevBootstrapAndSmokeValidation {
  [CmdletBinding(SupportsShouldProcess = $true)]
  [OutputType([string])]
  param(
    [Parameter(Mandatory = $true)]
    [pscustomobject]$Context
  )

  if (
    $PSCmdlet.ShouldProcess(
      $Context.Config.SshHostAlias,
      'Bootstrap and smoke validate Azure development host'
    )
  ) {
    $codexTargetVersion = Invoke-AzureDevBootstrap -Context $Context
    if ($Context.SkipSmokeValidation) {
      return 'skipped'
    }

    Invoke-AzureDevSmokeValidation `
      -Context $Context `
      -ExpectedCodexVersion $codexTargetVersion
    return 'passed'
  }
}

function Get-AzureDevValidationStatus {
  [CmdletBinding()]
  param(
    [AllowNull()]
    [object]$State
  )

  if ($null -eq $State -or $null -eq $State.lastValidationStatus) {
    return 'not-run'
  }
  return $State.lastValidationStatus
}

Export-ModuleMember -Function `
  Assert-AzureDevTerminalFontInstalled, `
  Get-AzureDevValidationStatus, `
  Invoke-AzureDevBootstrapAndSmokeValidation, `
  Invoke-AzureDevSmokeValidation, `
  Test-AzureDevTerminalFontInstalled
