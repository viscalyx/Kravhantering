#!/usr/bin/env bash

set -euo pipefail

SERVICE_USER="${PRODUCTION_SMOKE_SERVICE_USER:-kravhantering}"
SERVICE_HOME="/home/$SERVICE_USER"
INSTALL_ROOT="${PRODUCTION_SMOKE_INSTALL_ROOT:-/opt/kravhantering}"
CONFIG_ROOT="${PRODUCTION_SMOKE_CONFIG_ROOT:-/etc/kravhantering}"
EVIDENCE_DIR="${PRODUCTION_SMOKE_EVIDENCE_DIR:-$PWD/tmp/production-smoke-evidence}"
TOPOLOGY=single-node
SMOKE_SCOPE="${PRODUCTION_SMOKE_SCOPE:-release}"
[[ "$SMOKE_SCOPE" == core || "$SMOKE_SCOPE" == release ]] || { echo "Unknown smoke scope: $SMOKE_SCOPE" >&2; exit 1; }
CONFIG_TEMP_DIR=''
RECOVERY_TEMP_DIR=''
HSA_STALE_TEMP_DIR=''

cleanup_config_temp() {
  if [[ -n "$CONFIG_TEMP_DIR" && -d "$CONFIG_TEMP_DIR" ]]; then
    rm -rf -- "$CONFIG_TEMP_DIR"
  fi
  if id "$SERVICE_USER" >/dev/null 2>&1; then
    as_service podman rm --force kravhantering-ci-keycloak-recovery \
      kravhantering-ci-sqlserver-recovery >/dev/null 2>&1 || true
    as_service podman volume rm kravhantering-ci-keycloak-recovery \
      kravhantering-ci-sqlserver-recovery >/dev/null 2>&1 || true
  fi
  if [[ -n "$RECOVERY_TEMP_DIR" && -d "$RECOVERY_TEMP_DIR" ]]; then
    sudo rm -rf -- "$RECOVERY_TEMP_DIR"
  fi
  if [[ -n "$HSA_STALE_TEMP_DIR" ]]; then
    as_service rm -rf -- "$HSA_STALE_TEMP_DIR" >/dev/null 2>&1 || true
  fi
}

cleanup_hsa_app_pki() {
  sudo rm -rf -- "$CONFIG_ROOT/secrets/hsa-mtls"
}

fail() {
  printf 'production-smoke: %s\n' "$*" >&2
  exit 1
}

required_env() {
  local name
  for name in "$@"; do
    [[ -n "${!name-}" ]] || fail "missing environment value: $name"
  done
}

service_uid() {
  id -u "$SERVICE_USER"
}

as_service() {
  local uid
  uid="$(service_uid)"
  # Enter the private home after switching users, preserving its permissions.
  sudo -u "$SERVICE_USER" env \
    -u CONTAINERS_CONF \
    -u CONTAINERS_REGISTRIES_CONF \
    -u CONTAINERS_STORAGE_CONF \
    -u REGISTRY_AUTH_FILE \
    HOME="$SERVICE_HOME" \
    XDG_CACHE_HOME="$SERVICE_HOME/.cache" \
    XDG_CONFIG_HOME="$SERVICE_HOME/.config" \
    XDG_DATA_HOME="$SERVICE_HOME/.local/share" \
    XDG_RUNTIME_DIR="/run/user/$uid" \
    DBUS_SESSION_BUS_ADDRESS="unix:path=/run/user/$uid/bus" \
    bash -ec 'cd -- "$1"; shift; exec "$@"' \
    as-service "$SERVICE_HOME" "$@"
}

service_systemctl() {
  as_service systemctl --user "$@"
}

configure_ci_quadlet_search_path() {
  local uid
  local user_search_path
  local quadlet_dir="$SERVICE_HOME/.config/containers/systemd"
  uid="$(service_uid)"
  user_search_path="/etc/containers/systemd/users/$uid"
  sudo install -d -m 0755 /etc/containers/systemd/users
  if [[ -L "$user_search_path" ]]; then
    [[ "$(readlink "$user_search_path")" == "$quadlet_dir" ]] || \
      fail "unexpected Quadlet user search path: $user_search_path"
    return
  fi
  [[ ! -e "$user_search_path" ]] || \
    fail "Quadlet user search path already exists: $user_search_path"
  sudo ln -s "$quadlet_dir" "$user_search_path"
}

configure_service_systemd_environment() {
  local uid
  uid="$(service_uid)"
  service_systemctl set-environment \
    "HOME=$SERVICE_HOME" \
    "XDG_CACHE_HOME=$SERVICE_HOME/.cache" \
    "XDG_CONFIG_HOME=$SERVICE_HOME/.config" \
    "XDG_DATA_HOME=$SERVICE_HOME/.local/share" \
    "XDG_RUNTIME_DIR=/run/user/$uid"
}

assert_generated_quadlet_service() {
  local service="$1"
  local manager_environment
  if service_systemctl cat "$service" >/dev/null 2>&1; then
    return
  fi
  manager_environment="$(
    service_systemctl show-environment |
      grep -E '^(HOME|XDG_CONFIG_HOME)=' |
      paste -sd ' ' -
  )"
  fail "systemd did not generate $service (manager environment: $manager_environment)"
}

prepare_service_user() {
  local uid
  local minimum_free_kib=$(( 5 * 1024 * 1024 ))
  local available_kib graph_root storage_path
  if ! id "$SERVICE_USER" >/dev/null 2>&1; then
    sudo useradd --create-home --shell /bin/bash "$SERVICE_USER"
  fi
  grep -Eq "^${SERVICE_USER}:[0-9]+:[0-9]+$" /etc/subuid || \
    fail "service user has no subordinate UID range: $SERVICE_USER"
  grep -Eq "^${SERVICE_USER}:[0-9]+:[0-9]+$" /etc/subgid || \
    fail "service user has no subordinate GID range: $SERVICE_USER"
  configure_ci_quadlet_search_path
  uid="$(service_uid)"
  sudo loginctl enable-linger "$SERVICE_USER"
  sudo systemctl start "user@${uid}.service"
  configure_service_systemd_environment
  graph_root="$(as_service podman info --format '{{.Store.GraphRoot}}')"
  as_service install -d -m 0700 "$graph_root"
  sudo install -d -m 0755 "$INSTALL_ROOT"
  for storage_path in "$PWD" "$INSTALL_ROOT" "$graph_root"; do
    available_kib="$(
      sudo df --output=avail -k "$storage_path" 2>/dev/null |
        tail -n 1 |
        tr -d ' '
    )" || \
      fail 'less than 5 GiB is available for the production smoke installation'
    if [[ ! "$available_kib" =~ ^[0-9]+$ ]] ||
      (( available_kib < minimum_free_kib )); then
      fail 'less than 5 GiB is available for the production smoke installation'
    fi
  done
  sudo install -d -m 0755 /etc/systemd/journald.conf.d
  printf '%s\n' \
    '[Journal]' \
    'SystemMaxUse=1G' \
    'SystemKeepFree=1G' |
    sudo tee /etc/systemd/journald.conf.d/kravhantering-ci.conf >/dev/null
  sudo systemctl restart systemd-journald
  as_service podman info --format '{{.Host.CgroupsVersion}} {{.Store.GraphDriverName}}' |
    grep -Eq '^v2 overlay$' || \
    fail 'production smoke requires cgroup v2 and rootless overlay storage'
}

install_archive() {
  local archive="$1" bundle_name release_root
  [[ -s "$archive" ]] || fail "deployment archive is missing: $archive"
  bundle_name="$(tar -tzf "$archive" | sed -n '1s#/.*##p')"
  [[ "$bundle_name" == kravhantering-production-deploy-* ]] || \
    fail "unexpected deployment archive root: $bundle_name"
  release_root="$INSTALL_ROOT/releases/$bundle_name"
  sudo install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0755 \
    "$INSTALL_ROOT/releases"
  sudo tar -xzf "$archive" -C "$INSTALL_ROOT/releases"
  sudo chown -R "$SERVICE_USER:$SERVICE_USER" "$release_root"
  sudo ln -sfn "$release_root" "$INSTALL_ROOT/current"
}

configure_smoke_app_env() {
  local app_env="$1" client_secret="$2" cookie_password="$3"
  sed -i \
    -e 's#/realms/kravhantering-test#/realms/kravhantering-production#' \
    -e 's#^HSA_PERSON_LOOKUP_URL=.*#HSA_PERSON_LOOKUP_URL=https://kong:8443/hsa/person-records/lookup#' \
    -e 's#^DB_TRUST_SERVER_CERTIFICATE=.*#DB_TRUST_SERVER_CERTIFICATE=false#' \
    -e "s#^AUTH_OIDC_CLIENT_SECRET=.*#AUTH_OIDC_CLIENT_SECRET=$client_secret#" \
    -e "s#^AUTH_SESSION_COOKIE_PASSWORD=.*#AUTH_SESSION_COOKIE_PASSWORD=$cookie_password#" \
    "$app_env"
  sed -i \
    -e '/^KRAVHANTERING_DEPLOYMENT_ENVIRONMENT=/d' \
    -e '/^HSA_PERSON_LOOKUP_CA_PATH=/d' \
    -e '/^HSA_PERSON_LOOKUP_CLIENT_CERT_PATH=/d' \
    -e '/^HSA_PERSON_LOOKUP_CLIENT_KEY_PATH=/d' \
    -e '/^HSA_PERSON_LOOKUP_TLS_SERVER_NAME=/d' \
    "$app_env"
  # This disposable deployment explicitly permits convenience bundled Keycloak.
  printf '%s\n' 'KRAVHANTERING_DEPLOYMENT_ENVIRONMENT=prodlike' >>"$app_env"
  if [[ "$SMOKE_SCOPE" == core ]]; then
    sed -i '/^HSA_PERSON_LOOKUP_URL=/d' "$app_env"
    return
  fi
  printf '%s\n' \
    'HSA_PERSON_LOOKUP_CA_PATH=/run/secrets/kravhantering/hsa-mtls/kong-server-ca.crt' \
    'HSA_PERSON_LOOKUP_CLIENT_CERT_PATH=/run/secrets/kravhantering/hsa-mtls/app-client.crt' \
    'HSA_PERSON_LOOKUP_CLIENT_KEY_PATH=/run/secrets/kravhantering/hsa-mtls/app-client.key' \
    'HSA_PERSON_LOOKUP_TLS_SERVER_NAME=kong' \
    >>"$app_env"
}

install_runtime_config_directories() {
  sudo install -d -o root -g "$SERVICE_USER" -m 0750 \
    "$CONFIG_ROOT" "$CONFIG_ROOT/keycloak" "$CONFIG_ROOT/sqlserver-tls" \
    "$CONFIG_ROOT/tls" "$CONFIG_ROOT/keycloak-management-tls" \
    "$CONFIG_ROOT/secrets"
  sudo install -d -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0700 \
    "$CONFIG_ROOT/secrets/hsa-mtls"
}

render_smoke_resource_limits() {
  # Leave headroom below the production 75% host-memory ceiling on CI runners.
  printf '%s\n' \
    'APP_RUNTIME_MEMORY_LIMIT_MIB=4096' \
    'APP_RUNTIME_CPU_QUOTA_PERCENT=300' \
    'APP_RUNTIME_PIDS_LIMIT=512' \
    'APP_RUNTIME_EXPORT_STORAGE=tmpfs' \
    'APP_RUNTIME_EXPORT_TMPFS_MIB=1024' \
    'NGINX_MEMORY_LIMIT_MIB=256' \
    'NGINX_CPU_QUOTA_PERCENT=100' \
    'NGINX_PIDS_LIMIT=128' \
    'NGINX_CACHE_TMPFS_MIB=64' \
    'SQLSERVER_MEMORY_LIMIT_MIB=4096' \
    'SQLSERVER_CPU_QUOTA_PERCENT=200' \
    'SQLSERVER_PIDS_LIMIT=1024' \
    'SQLSERVER_TMPFS_MIB=512' \
    'KEYCLOAK_MEMORY_LIMIT_MIB=3072' \
    'KEYCLOAK_CPU_QUOTA_PERCENT=100' \
    'KEYCLOAK_PIDS_LIMIT=512' \
    'KEYCLOAK_QUARKUS_TMPFS_MIB=64' \
    'KEYCLOAK_TMPFS_MIB=512'
}

render_runtime_configuration() {
  local app_client_secret cookie_password keycloak_admin_password
  local mcp_client_secret
  local env_root="${PRODUCTION_SMOKE_ENV_ROOT:-.}"
  app_client_secret="$(openssl rand -hex 32)"
  cookie_password="$(openssl rand -hex 32)"
  keycloak_admin_password="$(openssl rand -hex 32)"
  mcp_client_secret="$(openssl rand -hex 32)"
  CONFIG_TEMP_DIR="$(mktemp -d)"
  cp "$env_root/containers/app/.env.app.local" "$CONFIG_TEMP_DIR/app.env"
  configure_smoke_app_env \
    "$CONFIG_TEMP_DIR/app.env" "$app_client_secret" "$cookie_password"
  cp "$env_root/containers/db-job/.env.db-job.local" "$CONFIG_TEMP_DIR/db-job.env"
  sed -i \
    -e 's#^DB_TRUST_SERVER_CERTIFICATE=.*#DB_TRUST_SERVER_CERTIFICATE=false#' \
    "$CONFIG_TEMP_DIR/db-job.env"
  printf '%s\n' \
    'NODE_EXTRA_CA_CERTS=/run/kravhantering/sqlserver-ca.crt' \
    >>"$CONFIG_TEMP_DIR/db-job.env"
  cp "$env_root/containers/keycloak/.env.keycloak.local" "$CONFIG_TEMP_DIR/keycloak.env"
  sed -i \
    -e 's#^KEYCLOAK_ADMIN=.*#KEYCLOAK_ADMIN=kravhantering-smoke-admin#' \
    -e "s#^KEYCLOAK_ADMIN_PASSWORD=.*#KEYCLOAK_ADMIN_PASSWORD=$keycloak_admin_password#" \
    "$CONFIG_TEMP_DIR/keycloak.env"
  cp "$env_root/containers/sqlserver/.env.sqlserver.local" "$CONFIG_TEMP_DIR/sqlserver.env"

  cp "$INSTALL_ROOT/current/keycloak/realm-kravhantering-production.template.json" \
    "$CONFIG_TEMP_DIR/realm.json"
  sed -i \
    -e 's#kravhantering.example.internal#kravhantering.test#g' \
    "$CONFIG_TEMP_DIR/realm.json"
  APP_CLIENT_SECRET="$app_client_secret" \
    MCP_CLIENT_SECRET="$mcp_client_secret" \
    node - "$CONFIG_TEMP_DIR/realm.json" <<'NODE'
const fs = require('node:fs')

const realmPath = process.argv[2]
const realm = JSON.parse(fs.readFileSync(realmPath, 'utf8'))
const secrets = new Map([
  ['kravhantering-app', process.env.APP_CLIENT_SECRET],
  ['kravhantering-mcp', process.env.MCP_CLIENT_SECRET],
])
for (const client of realm.clients ?? []) {
  if (secrets.has(client.clientId)) {
    client.secret = secrets.get(client.clientId)
  }
}
fs.writeFileSync(realmPath, `${JSON.stringify(realm, null, 2)}\n`)
NODE
  node "$INSTALL_ROOT/current/scripts/keycloak-demo-users.mjs" merge-file \
    --users "$INSTALL_ROOT/current/keycloak/demo-users.not-for-production.json" \
    --realm-file "$CONFIG_TEMP_DIR/realm.json" \
    --output "$CONFIG_TEMP_DIR/realm-with-demo-users.json"

  required_env APP_RUNTIME_IMAGE_REF DB_JOB_IMAGE_REF KEYCLOAK_IMAGE_REF \
    NGINX_IMAGE_REF SQLSERVER_IMAGE_REF
  {
    printf 'APP_RUNTIME_IMAGE_REF=%s\n' "$APP_RUNTIME_IMAGE_REF"
    printf 'DB_JOB_IMAGE_REF=%s\n' "$DB_JOB_IMAGE_REF"
    printf 'KEYCLOAK_IMAGE_REF=%s\n' "$KEYCLOAK_IMAGE_REF"
    printf 'IDENTITY_PROVIDER_MODE=bundled\n'
    printf 'NGINX_IMAGE_REF=%s\n' "$NGINX_IMAGE_REF"
    printf 'SQLSERVER_IMAGE_REF=%s\n' "$SQLSERVER_IMAGE_REF"
    printf 'PUBLIC_HOSTNAME=kravhantering.test\n'
    printf 'NGINX_HTTPS_BIND=443:443\n'
    printf 'NGINX_HTTP_BIND=127.0.0.1:8080\n'
    printf 'NGINX_READINESS_PROBE_CONFIG_FILE=%s/nginx-readiness-probes.conf\n' \
      "$CONFIG_ROOT"
    printf 'NGINX_RESOLVER=%s\n' "${NGINX_RESOLVER:-10.89.0.1}"
    printf 'NGINX_IDENTITY_RESOLVER=%s\n' \
      "${NGINX_IDENTITY_RESOLVER:-10.89.1.1}"
    render_smoke_resource_limits
  } >"$CONFIG_TEMP_DIR/release.env"
  printf '%s\n' \
    '# Disposable production-smoke probe networks.' \
    'allow 10.0.0.0/8;' \
    'allow 172.16.0.0/12;' \
    'allow 192.168.0.0/16;' \
    'allow ::1/128;' \
    >"$CONFIG_TEMP_DIR/nginx-readiness-probes.conf"

  install_runtime_config_directories
  for file in app.env db-job.env keycloak.env release.env sqlserver.env; do
    sudo install -o root -g "$SERVICE_USER" -m 0640 \
      "$CONFIG_TEMP_DIR/$file" "$CONFIG_ROOT/$file"
  done
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    "$CONFIG_TEMP_DIR/nginx-readiness-probes.conf" \
    "$CONFIG_ROOT/nginx-readiness-probes.conf"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    "$CONFIG_TEMP_DIR/realm-with-demo-users.json" \
    "$CONFIG_ROOT/keycloak/realm-kravhantering-production.json"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    tmp/container-tls/kravhantering.test.crt "$CONFIG_ROOT/tls/fullchain.pem"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    tmp/container-tls/kravhantering.test.key "$CONFIG_ROOT/tls/privkey.pem"
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    tmp/container-tls/ca.crt "$CONFIG_ROOT/tls/ca.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    tmp/container-tls/sqlserver.crt \
    "$CONFIG_ROOT/sqlserver-tls/server.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    tmp/container-tls/sqlserver.key \
    "$CONFIG_ROOT/sqlserver-tls/server.key"
  rm -rf -- "$CONFIG_TEMP_DIR"
  CONFIG_TEMP_DIR=''
}

load_project_image() {
  local reference="$1" archive="${2-}"
  if [[ -n "$archive" ]]; then
    [[ -s "$archive" ]] || fail "OCI archive is missing: $archive"
    as_service podman load <"$archive"
  else
    docker image inspect "$reference" >/dev/null
    docker save "$reference" | as_service podman load
  fi
  as_service podman image exists "$reference" || \
    fail "loaded image does not provide expected reference: $reference"
}

verify_project_image_id() {
  local reference="$1" expected="$2" actual
  actual="$(as_service podman image inspect "$reference" --format '{{.Id}}')"
  [[ "${actual#sha256:}" == "${expected#sha256:}" ]] || \
    fail "loaded image ID for $reference does not match the candidate"
}

locked_vendor_image_ref() {
  local name="$1" lock_file="$2" reference
  reference="$(jq -er --arg name "$name" '
    [.services[] | select(.name == $name)]
    | select(length == 1) | .[0]
    | select(.manifestDigest | test("^sha256:[0-9a-f]{64}$"))
    | "\(.image):\(.tag)@\(.manifestDigest)"
  ' "$lock_file")" || fail "could not resolve the locked $name manifest in $lock_file"
  if [[ "$reference" == localhost/kravhantering/* ]]; then
    reference="${reference%@*}"
  fi
  printf '%s\n' "$reference"
}

pull_locked_vendor_image() {
  local reference="$1"
  as_service podman pull --platform linux/amd64 "$reference" || \
    fail "could not pull locked linux/amd64 image $reference"
}

prepare_vendor_image() {
  local name="$1" lock="$2" reference="$3"
  if [[ "$reference" == localhost/kravhantering/* ]]; then
    as_service "$INSTALL_ROOT/current/bin/kravhantering-prepare-vendor.sh" "$name" --load "$reference"
    verify_project_image_id "$reference" "$(jq -er --arg name "$name" \
      '.services[] | select(.name == $name) | .imageId' "$lock")"
  else
    pull_locked_vendor_image "$reference"
  fi
}

prepare_images() {
  local stack_lock="$INSTALL_ROOT/current/container-stack.lock.json"
  local hsa_integration_lock="$INSTALL_ROOT/current/container-hsa-integration-support.lock.json"
  local kong_image_id
  NGINX_IMAGE_REF="$(locked_vendor_image_ref nginx "$stack_lock")"
  SQLSERVER_IMAGE_REF="$(locked_vendor_image_ref sqlserver "$stack_lock")"
  KEYCLOAK_IMAGE_REF="$(locked_vendor_image_ref keycloak "$stack_lock")"
  load_project_image "$APP_RUNTIME_IMAGE_REF" "${APP_RUNTIME_OCI_ARCHIVE-}"
  load_project_image "$DB_JOB_IMAGE_REF" "${DB_JOB_OCI_ARCHIVE-}"
  prepare_vendor_image nginx "$stack_lock" "$NGINX_IMAGE_REF"
  pull_locked_vendor_image "$SQLSERVER_IMAGE_REF"
  pull_locked_vendor_image "$KEYCLOAK_IMAGE_REF"
  verify_project_image_id "$APP_RUNTIME_IMAGE_REF" "$APP_RUNTIME_IMAGE_ID"
  verify_project_image_id "$DB_JOB_IMAGE_REF" "$DB_JOB_IMAGE_ID"
  if [[ "$SMOKE_SCOPE" == release ]]; then
    KONG_IMAGE_REF="$(locked_vendor_image_ref kong "$hsa_integration_lock")"
    load_project_image "$DEMO_SEED_IMAGE_REF" "${DEMO_SEED_OCI_ARCHIVE-}"
    load_project_image "$HSA_DIRECTORY_MOCK_IMAGE_REF" \
      "${HSA_DIRECTORY_MOCK_OCI_ARCHIVE-}"
    load_project_image "$HSA_MTLS_PROVISIONER_IMAGE_REF" \
      "${HSA_MTLS_PROVISIONER_OCI_ARCHIVE-}"
    load_project_image "$HSA_PERSON_LOOKUP_ADAPTER_IMAGE_REF" \
      "${HSA_PERSON_LOOKUP_ADAPTER_OCI_ARCHIVE-}"
    prepare_vendor_image kong "$hsa_integration_lock" "$KONG_IMAGE_REF"
    verify_project_image_id "$DEMO_SEED_IMAGE_REF" "$DEMO_SEED_IMAGE_ID"
    verify_project_image_id \
      "$HSA_DIRECTORY_MOCK_IMAGE_REF" "$HSA_DIRECTORY_MOCK_IMAGE_ID"
    verify_project_image_id \
      "$HSA_MTLS_PROVISIONER_IMAGE_REF" "$HSA_MTLS_PROVISIONER_IMAGE_ID"
    verify_project_image_id \
      "$HSA_PERSON_LOOKUP_ADAPTER_IMAGE_REF" \
      "$HSA_PERSON_LOOKUP_ADAPTER_IMAGE_ID"
    kong_image_id="$(jq -er \
      '.services[] | select(.name == "kong") | .imageId' \
      "$hsa_integration_lock")" || \
      fail 'HSA integration support lock has no Kong image ID'
    verify_project_image_id "$KONG_IMAGE_REF" "$kong_image_id"
  fi
}

render_ci_overlay() {
  [[ "$SMOKE_SCOPE" == release ]] || return 0
  local quadlet_dir systemd_dir template output
  quadlet_dir="$SERVICE_HOME/.config/containers/systemd"
  systemd_dir="$SERVICE_HOME/.config/systemd/user"
  as_service mkdir -p "$quadlet_dir" "$systemd_dir"
  for template in .github/production-smoke/quadlet/*.template; do
    output="$(basename "${template%.template}")"
    if [[ "$output" == *.target ]]; then
      output="$systemd_dir/$output"
    else
      output="$quadlet_dir/$output"
    fi
    sed \
      -e "s#@@BUNDLE_ROOT@@#$INSTALL_ROOT/current#g" \
      -e "s#@@CONFIG_ROOT@@#$CONFIG_ROOT#g" \
      -e "s#@@HSA_DIRECTORY_MOCK_IMAGE_REF@@#$HSA_DIRECTORY_MOCK_IMAGE_REF#g" \
      -e "s#@@HSA_MTLS_PROVISIONER_IMAGE_REF@@#$HSA_MTLS_PROVISIONER_IMAGE_REF#g" \
      -e "s#@@HSA_PERSON_LOOKUP_ADAPTER_IMAGE_REF@@#$HSA_PERSON_LOOKUP_ADAPTER_IMAGE_REF#g" \
      -e "s#@@KONG_IMAGE_REF@@#$KONG_IMAGE_REF#g" \
      "$template" | as_service tee "$output" >/dev/null
  done
}

run_hsa_mtls_provisioner() {
  as_service podman run --rm --pull=never --user 0:0 \
    --network none \
    --tmpfs /run/kravhantering/hsa-mtls-issuer:rw,size=64m,mode=0700,nosuid,nodev,noexec \
    --volume kravhantering-ci-hsa-mtls-state:/var/lib/kravhantering/hsa-mtls:Z \
    --volume "$CONFIG_ROOT/secrets/hsa-mtls:/run/kravhantering/hsa-mtls-runtime/app:Z" \
    --volume kravhantering-ci-hsa-mtls-kong:/run/kravhantering/hsa-mtls-runtime/kong:Z \
    --volume kravhantering-ci-hsa-mtls-adapter:/run/kravhantering/hsa-mtls-runtime/adapter:Z \
    --volume kravhantering-ci-hsa-mtls-mock:/run/kravhantering/hsa-mtls-runtime/mock:Z \
    "$HSA_MTLS_PROVISIONER_IMAGE_REF" "$@"
}

stop_hsa_mtls_endpoints() {
  service_systemctl stop kravhantering-app-runtime.service
  service_systemctl stop kravhantering-ci-kong.service
  service_systemctl stop kravhantering-ci-hsa-person-lookup-adapter.service
  service_systemctl stop kravhantering-ci-hsa-directory-mock.service
}

start_hsa_mtls_endpoints() {
  service_systemctl start kravhantering-ci-hsa-directory-mock.service
  service_systemctl start kravhantering-ci-hsa-person-lookup-adapter.service
  service_systemctl start kravhantering-ci-kong.service
  service_systemctl start kravhantering-app-runtime.service
  service_systemctl start kravhantering-single-node.target
}

restart_hsa_mtls_endpoints() {
  stop_hsa_mtls_endpoints
  start_hsa_mtls_endpoints
}

verify_hsa_correlated_lookup() {
  local correlation_id journal_since runtime_log
  if [[ "${HSA_MTLS_FORCE_VERIFY_FAILURE:-0}" == 1 ]]; then
    return 1
  fi
  journal_since="$(date -u --iso-8601=seconds)"
  CI=true npm run test:release-smoke -- \
    --grep 'verifies HSA person lookup through Kong and the HSA mock'
  runtime_log="$(mktemp -d)"
  as_service journalctl --user --since "$journal_since" --output cat \
    -u kravhantering-app-runtime.service >"$runtime_log/app.log"
  as_service podman logs --since "$journal_since" \
    kravhantering-ci-kong >"$runtime_log/kong.log" 2>&1
  as_service podman logs --since "$journal_since" \
    kravhantering-ci-hsa-person-lookup-adapter >"$runtime_log/adapter.log" 2>&1
  as_service podman logs --since "$journal_since" \
    kravhantering-ci-hsa-directory-mock >"$runtime_log/mock.log" 2>&1
  correlation_id="$(
    grep -F '"event":"hsa_app_lookup_started"' "$runtime_log/app.log" |
      grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}' |
      tail -1
  )"
  [[ -n "$correlation_id" ]] || fail 'App emitted no HSA correlation evidence'
  [[ "$(grep -Fc "\"correlation_id\":\"$correlation_id\",\"event\":\"hsa_app_lookup_started\"" "$runtime_log/app.log")" == 1 ]] || \
    fail 'App HSA correlation evidence was not unique'
  grep -F "$correlation_id" "$runtime_log/kong.log" >/dev/null || \
    fail 'Kong correlation evidence is missing'
  [[ "$(grep -F "$correlation_id" "$runtime_log/adapter.log" | grep -Fc '"event":"hsa_adapter_lookup_forwarded"')" == 1 ]] || \
    fail 'Adapter HSA correlation evidence was not unique'
  [[ "$(grep -F "$correlation_id" "$runtime_log/mock.log" | grep -Fc '"event":"hsa_mock_lookup_handled"')" == 1 ]] || \
    fail 'HSA mock did not handle the correlated lookup exactly once'
  grep -F "$correlation_id" "$runtime_log/mock.log" | grep -F '"handling_count":1' >/dev/null || \
    fail 'HSA mock exactly-once evidence is missing'
  printf '%s\n' \
    "correlation-id=$correlation_id" \
    'app-correlation=passed' \
    'kong-correlation=passed' \
    'adapter-correlation=passed' \
    'mock-exactly-once=passed' \
    >>"$EVIDENCE_DIR/hsa-mtls-correlation.txt"
  rm -rf -- "$runtime_log"
}

verify_hsa_runtime_isolation() {
  local actual container destination expected filename
  while read -r container destination; do
    as_service podman inspect "$container" | jq -e --arg destination "$destination" '
      any(.[0].Mounts[]; .Destination == $destination and .RW == false) and
      all(.[0].Mounts[]; (.Destination | contains("hsa-mtls-issuer") | not) and (.Destination | contains("/var/lib/kravhantering/hsa-mtls") | not))
    ' >/dev/null || fail "$container did not mount only selected HSA material read-only"
    if as_service podman exec "$container" sh -c \
      "find '$destination' -type f \( -name '*ca*.key' -o -name '*ca-key*' \) -print -quit" | \
      grep -q .; then
      fail "$container exposes HSA CA signing material"
    fi
  done <<'CONTAINERS'
kravhantering-app-runtime /run/secrets/kravhantering
kravhantering-ci-kong /run/kravhantering/hsa-mtls
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls
kravhantering-ci-hsa-directory-mock /run/kravhantering/hsa-mtls
CONTAINERS
  while read -r container destination expected filename; do
    actual="$(as_service podman exec "$container" stat -c '%a:%u:%g' "$destination/$filename")"
    [[ "$actual" == "$expected" ]] || \
      fail "$container has invalid HSA material ownership or mode for $filename: $actual"
  done <<'FILES'
kravhantering-app-runtime /run/secrets/kravhantering/hsa-mtls 444:1000:1000 app-client.crt
kravhantering-app-runtime /run/secrets/kravhantering/hsa-mtls 400:1000:1000 app-client.key
kravhantering-app-runtime /run/secrets/kravhantering/hsa-mtls 444:1000:1000 kong-server-ca.crt
kravhantering-ci-kong /run/kravhantering/hsa-mtls 444:1001:1001 kong-server.crt
kravhantering-ci-kong /run/kravhantering/hsa-mtls 400:1001:1001 kong-server.key
kravhantering-ci-kong /run/kravhantering/hsa-mtls 444:1001:1001 app-client-ca.crt
kravhantering-ci-kong /run/kravhantering/hsa-mtls 444:1001:1001 kong-client.crt
kravhantering-ci-kong /run/kravhantering/hsa-mtls 400:1001:1001 kong-client.key
kravhantering-ci-kong /run/kravhantering/hsa-mtls 444:1001:1001 adapter-server-ca.crt
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 444:1000:1000 adapter-server.crt
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 400:1000:1000 adapter-server.key
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 444:1000:1000 kong-client-ca.crt
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 444:1000:1000 adapter-client.crt
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 400:1000:1000 adapter-client.key
kravhantering-ci-hsa-person-lookup-adapter /run/kravhantering/hsa-mtls 444:1000:1000 hsa-server-ca.crt
kravhantering-ci-hsa-directory-mock /run/kravhantering/hsa-mtls 444:1000:1000 mock-server.crt
kravhantering-ci-hsa-directory-mock /run/kravhantering/hsa-mtls 400:1000:1000 mock-server.key
kravhantering-ci-hsa-directory-mock /run/kravhantering/hsa-mtls 444:1000:1000 adapter-client-ca.crt
FILES
  as_service podman exec kravhantering-ci-hsa-person-lookup-adapter sh -ec \
    "grep -Eq ' 00000000:20FB ' /proc/net/tcp; grep -Eq ' 0100007F:1F91 ' /proc/net/tcp"
  as_service podman exec kravhantering-ci-hsa-directory-mock sh -ec \
    "grep -Eq ' 00000000:20FB ' /proc/net/tcp; grep -Eq ' 0100007F:1F91 ' /proc/net/tcp"
  as_service podman exec kravhantering-ci-kong sh -ec \
    "grep -Eq ' 00000000:20FB ' /proc/net/tcp; grep -Eq ' 0100007F:1F41 ' /proc/net/tcp"
  as_service podman exec kravhantering-ci-hsa-person-lookup-adapter node \
    --input-type=module -e \
    "const r=await fetch('http://127.0.0.1:8081/health');if(!r.ok)process.exit(1)"
  as_service podman exec kravhantering-ci-hsa-directory-mock node \
    --input-type=module -e \
    "const r=await fetch('http://127.0.0.1:8081/health');if(!r.ok)process.exit(1)"
  as_service podman exec kravhantering-app-runtime node --input-type=module -e '
    for (const url of [
      "http://hsa-person-lookup-adapter:8081/health",
      "http://hsa-directory-mock:8081/health",
      "http://kong:8001/status",
    ]) {
      try {
        await fetch(url)
        process.exit(1)
      } catch {}
    }
  '
  printf '%s\n' 'role-specific-read-only-bundles=passed' \
    'runtime-ca-signing-keys-absent=passed' \
    'runtime-file-modes-and-ownership=passed' \
    'https-business-listeners=passed' \
    'loopback-health-listeners=passed' \
    'kong-admin-loopback-only=passed' \
    >"$EVIDENCE_DIR/hsa-mtls-runtime-isolation.txt"
}

capture_hsa_stale_probe() {
  local domain="$1" target="$2" source_container source_ca source_cert source_key
  case "$domain" in
    app-to-kong)
      source_container=kravhantering-app-runtime
      source_ca=/run/secrets/kravhantering/hsa-mtls/kong-server-ca.crt
      source_cert=/run/secrets/kravhantering/hsa-mtls/app-client.crt
      source_key=/run/secrets/kravhantering/hsa-mtls/app-client.key
      ;;
    kong-to-adapter)
      source_container=kravhantering-ci-kong
      source_ca=/run/kravhantering/hsa-mtls/adapter-server-ca.crt
      source_cert=/run/kravhantering/hsa-mtls/kong-client.crt
      source_key=/run/kravhantering/hsa-mtls/kong-client.key
      ;;
    adapter-to-hsa)
      source_container=kravhantering-ci-hsa-person-lookup-adapter
      source_ca=/run/kravhantering/hsa-mtls/hsa-server-ca.crt
      source_cert=/run/kravhantering/hsa-mtls/adapter-client.crt
      source_key=/run/kravhantering/hsa-mtls/adapter-client.key
      ;;
  esac
  as_service podman cp "$source_container:$source_ca" "$target/ca.crt"
  as_service podman cp "$source_container:$source_cert" "$target/client.crt"
  as_service podman cp "$source_container:$source_key" "$target/client.key"
}

verify_hsa_stale_rejection() {
  local domain="$1" source="$2" host network path servername
  case "$domain" in
    app-to-kong)
      host=kong; servername=kong; path=/hsa/person-records/lookup ;;
    kong-to-adapter)
      host=hsa-person-lookup-adapter
      servername=hsa-person-lookup-adapter
      path=/hsa/person-records/lookup
      ;;
    adapter-to-hsa)
      host=hsa-directory-mock
      servername=hsa-directory-mock
      path=/svr-hsaws2/hsaws
      ;;
  esac
  network="$(as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
    print-network --topology single-node --purpose egress)"
  as_service podman run --rm --pull=never --network "$network" \
    --user 0 \
    --volume "$source:/runtime/stale:ro,Z" \
    -e STALE_HOST="$host" -e STALE_SERVER_NAME="$servername" \
    -e STALE_PATH="$path" "$APP_RUNTIME_IMAGE_REF" node --input-type=module -e '
      const fs = await import("node:fs")
      const https = await import("node:https")
      const request = https.request({
        ca: fs.readFileSync("/runtime/stale/ca.crt"),
        cert: fs.readFileSync("/runtime/stale/client.crt"),
        host: process.env.STALE_HOST,
        key: fs.readFileSync("/runtime/stale/client.key"),
        method: "POST",
        minVersion: "TLSv1.2",
        path: process.env.STALE_PATH,
        port: 8443,
        rejectUnauthorized: true,
        servername: process.env.STALE_SERVER_NAME,
      })
      request.on("response", () => process.exit(1))
      request.on("error", error => {
        const certificateRejections = new Set([
          "CERT_HAS_EXPIRED",
          "CERT_NOT_YET_VALID",
          "DEPTH_ZERO_SELF_SIGNED_CERT",
          "SELF_SIGNED_CERT_IN_CHAIN",
          "UNABLE_TO_GET_ISSUER_CERT",
          "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
          "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
        ])
        const code = String(error.code || "")
        const protocolRejection =
          code.startsWith("ERR_SSL_") ||
          (code === "EPROTO" && /SSL routines|TLS|alert/i.test(error.message))
        process.exit(certificateRejections.has(code) || protocolRejection ? 0 : 1)
      })
      request.end("{}")
    '
}

verify_hsa_rotation_metadata() {
  local domain="$1" before="$2" after="$3" part
  for part in ca client server; do
    [[ "$(jq -r --arg domain "$domain" --arg part "$part" '.result.current.trustDomains[$domain][$part].digestSha256' <<<"$before")" != \
       "$(jq -r --arg domain "$domain" --arg part "$part" '.result.current.trustDomains[$domain][$part].digestSha256' <<<"$after")" ]] || \
      fail "$domain rotation did not change $part certificate"
    [[ "$(jq -r --arg domain "$domain" --arg part "$part" '.result.current.trustDomains[$domain][$part].subjectRfc2253' <<<"$before")" == \
       "$(jq -r --arg domain "$domain" --arg part "$part" '.result.current.trustDomains[$domain][$part].subjectRfc2253' <<<"$after")" ]] || \
      fail "$domain rotation changed the stable $part subject"
  done
}

inspect_hsa_finalization_previous() {
  local expected_generation_id="$1" domain="$2"
  local finalization_inspection finalization_previous selected_generation_id selection
  finalization_inspection="$(run_hsa_mtls_provisioner inspect)" || \
    fail "$domain HSA mTLS finalization state could not be inspected"
  selection="$(
    jq -cer '
      .result.selection |
      if type == "object" and
        has("current") and
        ((.current | type) == "string" and (.current | length) > 0) and
        has("previous") and
        (.previous == null or
          ((.previous | type) == "string" and (.previous | length) > 0))
      then .
      else error("invalid HSA mTLS selection")
      end
    ' <<<"$finalization_inspection"
  )" || fail "$domain HSA mTLS finalization returned invalid selection"
  selected_generation_id="$(jq -r '.current' <<<"$selection")" || \
    fail "$domain HSA mTLS finalization returned invalid current selection"
  finalization_previous="$(
    jq -r 'if .previous == null then "" else .previous end' <<<"$selection"
  )" || \
    fail "$domain HSA mTLS finalization returned invalid prior selection"
  [[ "$selected_generation_id" == "$expected_generation_id" ]] || \
    fail "$domain HSA mTLS finalization selected a generation other than the authenticated generation"
  printf '%s\n' "$finalization_previous"
}

finalize_hsa_authenticated_generation() {
  local expected_generation_id="$1" domain="$2" finalization_previous
  # Finalize may complete state changes before its command outcome is observed.
  run_hsa_mtls_provisioner finalize "$expected_generation_id" >/dev/null || true
  if ! finalization_previous="$(
    inspect_hsa_finalization_previous "$expected_generation_id" "$domain"
  )"; then
    fail "$domain HSA mTLS finalization state could not be reconciled"
  fi
  if [[ -z "$finalization_previous" ]]; then
    return
  fi

  run_hsa_mtls_provisioner finalize "$expected_generation_id" >/dev/null || true
  if ! finalization_previous="$(
    inspect_hsa_finalization_previous "$expected_generation_id" "$domain"
  )"; then
    fail "$domain HSA mTLS finalization retry state could not be reconciled"
  fi
  [[ -z "$finalization_previous" ]] || \
    fail "$domain HSA mTLS prior cleanup remains pending after finalization retry"
}

verify_hsa_mtls_rotation_and_rollback() {
  local after after_inspect before before_inspect domain restored stale_dir
  : >"$EVIDENCE_DIR/hsa-mtls-rotation.txt"
  for domain in app-to-kong kong-to-adapter adapter-to-hsa; do
    before_inspect="$(run_hsa_mtls_provisioner inspect)"
    before="$(jq -er '.result.selection.current' <<<"$before_inspect")"
    stale_dir="$(as_service mktemp -d)"
    HSA_STALE_TEMP_DIR="$stale_dir"
    capture_hsa_stale_probe "$domain" "$stale_dir"
    stop_hsa_mtls_endpoints
    run_hsa_mtls_provisioner rotate "$domain" >/dev/null
    run_hsa_mtls_provisioner deploy >/dev/null
    start_hsa_mtls_endpoints
    wait_for_url https://kravhantering.test/api/ready \
      "application readiness after $domain HSA mTLS rotation"
    verify_hsa_correlated_lookup || \
      fail "$domain HSA mTLS authenticated verification failed"
    after_inspect="$(run_hsa_mtls_provisioner inspect)"
    after="$(jq -er '.result.selection.current' <<<"$after_inspect")"
    [[ "$after" != "$before" ]] || \
      fail "$domain HSA mTLS rotation did not select a new generation"
    verify_hsa_rotation_metadata "$domain" "$before_inspect" "$after_inspect"
    verify_hsa_stale_rejection "$domain" "$stale_dir" || \
      fail "$domain accepted stale pre-rotation material"
    as_service rm -rf -- "$stale_dir"
    HSA_STALE_TEMP_DIR=''
    finalize_hsa_authenticated_generation "$after" "$domain"

    stop_hsa_mtls_endpoints
    run_hsa_mtls_provisioner rotate "$domain" >/dev/null
    run_hsa_mtls_provisioner deploy >/dev/null
    start_hsa_mtls_endpoints
    if HSA_MTLS_FORCE_VERIFY_FAILURE=1 verify_hsa_correlated_lookup; then
      fail "$domain HSA mTLS injected verification failure unexpectedly passed"
    fi
    stop_hsa_mtls_endpoints
    run_hsa_mtls_provisioner rollback >/dev/null
    run_hsa_mtls_provisioner deploy >/dev/null
    start_hsa_mtls_endpoints
    wait_for_url https://kravhantering.test/api/ready \
      "application readiness after $domain HSA mTLS rollback"
    restored="$(run_hsa_mtls_provisioner inspect | jq -er '.result.selection.current')"
    [[ "$restored" == "$after" ]] || \
      fail "$domain HSA mTLS rollback did not restore the verified generation"
    verify_hsa_correlated_lookup || \
      fail "$domain HSA mTLS rollback verification failed"
    printf '%s\n' \
      "domain=$domain" \
      "before-generation=$before" \
      "rotated-generation=$after" \
      "restored-generation=$restored" \
      'client-stop-server-start-order=passed' \
      'authenticated-lookup-after-rotation=passed' \
      'ca-and-both-leaves-changed=passed' \
      'stable-peer-identities-preserved=passed' \
      'stale-material-rejected=passed' \
      'successful-finalization=passed' \
      'injected-failure-rollback=passed' \
      'authenticated-lookup-after-rollback=passed' \
      >>"$EVIDENCE_DIR/hsa-mtls-rotation.txt"
  done
}

database_job() {
  local command="$1" network
  shift
  if [[ "$command" == wait ]]; then
    # Quadlet reports the process started before SQL Server accepts connections.
    wait_for_sqlserver_container kravhantering-sqlserver
  fi
  network="$(as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
    print-network --topology single-node --purpose database)"
  as_service podman run --rm --pull=never --network "$network" \
    --env-file "$CONFIG_ROOT/db-job.env" \
    --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro" \
    "$DB_JOB_IMAGE_REF" "$command" "$@"
}

verify_sqlserver_identity_rejection() {
  local actual_address database_network resolved_address
  database_network="$(as_service \
    "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" print-network \
    --topology single-node --purpose database)"

  actual_address="$(as_service podman inspect kravhantering-sqlserver | \
    jq -er --arg network "$database_network" \
      '.[0].NetworkSettings.Networks[$network].IPAddress')"
  resolved_address="$(as_service podman run --rm --pull=never \
    --network "$database_network" --entrypoint node "$DB_JOB_IMAGE_REF" \
    -e 'require("node:dns").lookup("kravhantering-sqlserver", (error, address) => { if (error) throw error; process.stdout.write(address) })')"
  [[ "$resolved_address" == "$actual_address" ]] || \
    fail 'wrong-identity probe does not resolve to the live SQL Server'

  expect_database_tls_failure \
    'certificate-chain rejection' \
    'certificate chain|self[- ]signed|unable to verify|local issuer|untrusted' \
    --env NODE_EXTRA_CA_CERTS=
  expect_database_tls_failure \
    'certificate identity rejection' \
    'Hostname/IP does not match|does not match certificate|altnames|certificate.*(name|identity)' \
    --env DB_HOST=kravhantering-sqlserver \
    --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro"
}

expect_database_tls_failure() {
  local description="$1" pattern="$2" database_network output_file
  shift 2
  database_network="$(as_service \
    "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" print-network \
    --topology single-node --purpose database)"
  output_file="$(mktemp)"
  if as_service podman run --rm --pull=never --network "$database_network" \
    --env-file "$CONFIG_ROOT/db-job.env" "$@" \
    "$DB_JOB_IMAGE_REF" health >"$output_file" 2>&1; then
    sudo rm -f -- "$output_file"
    fail "$description unexpectedly succeeded"
  fi
  if ! grep -Eiq "$pattern" "$output_file"; then
    sudo cat "$output_file" >&2
    sudo rm -f -- "$output_file"
    fail "$description did not report a TLS certificate error"
  fi
  sudo install -m 0644 "$output_file" \
    "$EVIDENCE_DIR/${description// /-}.txt"
  sudo rm -f -- "$output_file"
}

rotate_sqlserver_certificate() {
  local before_serial rotation_dir after_serial
  before_serial="$(sudo openssl x509 \
    -in "$CONFIG_ROOT/sqlserver-tls/server.crt" -noout -serial)"
  rotation_dir="$(mktemp -d)"
  node scripts/containers/generate-tls.mjs \
    --hostname sqlserver \
    --output-dir "$rotation_dir" \
    --ca-cert tmp/container-tls/ca.crt \
    --ca-key tmp/container-tls/ca.key \
    --file-stem server
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    "$rotation_dir/server.crt" "$CONFIG_ROOT/sqlserver-tls/server.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    "$rotation_dir/server.key" "$CONFIG_ROOT/sqlserver-tls/server.key"
  rm -rf -- "$rotation_dir"
  service_systemctl restart kravhantering-sqlserver.service
  database_job wait
  after_serial="$(sudo openssl x509 \
    -in "$CONFIG_ROOT/sqlserver-tls/server.crt" -noout -serial)"
  [[ "$before_serial" != "$after_serial" ]] || \
    fail 'SQL Server certificate rotation did not change the certificate serial'
  printf '%s\n' \
    "before-$before_serial" \
    "after-$after_serial" \
    >"$EVIDENCE_DIR/sqlserver-certificate-rotation.txt"
}

verify_sqlserver_certificate_recovery() {
  local rollback_dir
  rollback_dir="$(mktemp -d)"
  sudo install -m 0644 "$CONFIG_ROOT/sqlserver-tls/server.crt" \
    "$rollback_dir/server.crt"
  sudo install -m 0640 "$CONFIG_ROOT/sqlserver-tls/server.key" \
    "$rollback_dir/server.key"

  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    tmp/container-tls/kravhantering.test.crt \
    "$CONFIG_ROOT/sqlserver-tls/server.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    tmp/container-tls/kravhantering.test.key \
    "$CONFIG_ROOT/sqlserver-tls/server.key"
  service_systemctl restart kravhantering-sqlserver.service
  wait_for_sqlserver_container kravhantering-sqlserver
  expect_database_tls_failure \
    'certificate recovery identity rejection' \
    'Hostname/IP does not match|does not match certificate|altnames|certificate.*(name|identity)' \
    --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro"

  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    "$rollback_dir/server.crt" "$CONFIG_ROOT/sqlserver-tls/server.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    "$rollback_dir/server.key" "$CONFIG_ROOT/sqlserver-tls/server.key"
  sudo rm -rf -- "$rollback_dir"
  service_systemctl restart kravhantering-sqlserver.service
  database_job wait
  printf '%s\n' 'sqlserver-certificate-recovery=passed' \
    >"$EVIDENCE_DIR/sqlserver-certificate-recovery.txt"
}

verify_sqlserver_identity_upgrade() {
  sudo sed -i \
    's#^DB_TRUST_SERVER_CERTIFICATE=false#DB_TRUST_SERVER_CERTIFICATE=true#' \
    "$CONFIG_ROOT/app.env" "$CONFIG_ROOT/db-job.env"
  sudo sed -i '/^NODE_EXTRA_CA_CERTS=\/run\/kravhantering\/sqlserver-ca.crt$/d' \
    "$CONFIG_ROOT/db-job.env"
  service_systemctl restart kravhantering-app-runtime.service
  database_job wait
  wait_for_url https://kravhantering.test/api/ready \
    'app-runtime restart with transitional SQL Server certificate trust'

  as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
    install --topology "$TOPOLOGY"
  service_systemctl daemon-reload
  service_systemctl restart kravhantering-single-node.target
  wait_for_url https://kravhantering.test/api/ready \
    'full-stack restart after reinstalling transitional SQL Server trust configuration'

  sudo sed -i \
    's#^DB_TRUST_SERVER_CERTIFICATE=true#DB_TRUST_SERVER_CERTIFICATE=false#' \
    "$CONFIG_ROOT/app.env" "$CONFIG_ROOT/db-job.env"
  printf '%s\n' \
    'NODE_EXTRA_CA_CERTS=/run/kravhantering/sqlserver-ca.crt' | \
    sudo tee -a "$CONFIG_ROOT/db-job.env" >/dev/null
  service_systemctl restart kravhantering-app-runtime.service
  database_job wait
  wait_for_url https://kravhantering.test/api/ready \
    'app-runtime restart with verified SQL Server TLS restored'
  if sudo grep -Rq '^DB_TRUST_SERVER_CERTIFICATE=true$' \
    "$CONFIG_ROOT/app.env" "$CONFIG_ROOT/db-job.env"; then
    fail 'legacy SQL Server certificate trust override survived the upgrade'
  fi
  printf '%s\n' \
    'sqlserver-legacy-to-verified-tls-upgrade=passed' \
    >"$EVIDENCE_DIR/sqlserver-identity-upgrade.txt"
}

enable_hardened_keycloak_profile() {
  local client_ext client_serial management_tls_dir
  local management_work_dir
  management_tls_dir="$CONFIG_ROOT/keycloak-management-tls"
  management_work_dir="$(mktemp -d)"
  client_ext="$management_work_dir/client.ext"
  client_serial="$management_work_dir/client-ca.srl"

  node scripts/containers/generate-tls.mjs \
    --hostname keycloak-management.test \
    --output-dir "$management_work_dir" \
    --ca-cert tmp/container-tls/ca.crt \
    --ca-key tmp/container-tls/ca.key \
    --file-stem management
  openssl req -newkey rsa:2048 -nodes \
    -subj '/CN=production-smoke-keycloak-operator' \
    -keyout "$management_work_dir/client.key" \
    -out "$management_work_dir/client.csr"
  printf '%s\n' \
    'keyUsage=critical,digitalSignature,keyEncipherment' \
    'extendedKeyUsage=clientAuth' >"$client_ext"
  openssl x509 -req \
    -in "$management_work_dir/client.csr" \
    -CA tmp/container-tls/ca.crt \
    -CAkey tmp/container-tls/ca.key \
    -CAserial "$client_serial" \
    -CAcreateserial \
    -out "$management_work_dir/client.crt" \
    -days 7 -sha256 -extfile "$client_ext"

  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    tmp/container-tls/ca.crt "$management_tls_dir/client-ca.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    "$management_work_dir/management.crt" \
    "$management_tls_dir/fullchain.pem"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    "$management_work_dir/management.key" \
    "$management_tls_dir/privkey.pem"
  sudo install -o root -g "$SERVICE_USER" -m 0644 \
    "$management_work_dir/client.crt" \
    "$management_tls_dir/client.crt"
  sudo install -o root -g "$SERVICE_USER" -m 0640 \
    "$management_work_dir/client.key" \
    "$management_tls_dir/client.key"
  rm -rf -- "$management_work_dir"

  sudo sed -i \
    -e 's#^IDENTITY_PROVIDER_MODE=.*#IDENTITY_PROVIDER_MODE=hardened-bundled#' \
    -e '/^KEYCLOAK_MANAGEMENT_HTTPS_BIND=/d' \
    "$CONFIG_ROOT/release.env"
  printf '%s\n' \
    'KEYCLOAK_MANAGEMENT_HTTPS_BIND=127.0.0.1:9443:9443' | \
    sudo tee -a "$CONFIG_ROOT/release.env" >/dev/null
  sudo sed -i '/^KC_HOSTNAME_ADMIN=/d' "$CONFIG_ROOT/keycloak.env"
  printf '%s\n' \
    'KC_HOSTNAME_ADMIN=https://keycloak-management.test:9443/auth' | \
    sudo tee -a "$CONFIG_ROOT/keycloak.env" >/dev/null

  as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
    install --topology "$TOPOLOGY"
  service_systemctl daemon-reload
  service_systemctl restart kravhantering-single-node.target
  wait_for_url \
    https://kravhantering.test/auth/realms/kravhantering-production/.well-known/openid-configuration \
    'Keycloak discovery after enabling the hardened bundled profile'
}

verify_hardened_keycloak_ingress() {
  local access_token admin_password admin_user code journal_cursor journal_output
  local marker marker_count management_url path token_response
  local -a denied_paths=(
    /auth
    /auth/admin/
    /auth/admin/realms
    /auth/realms/master/protocol/openid-connect/token
    /auth/realms/kravhantering-production/clients-registrations/default
  )
  management_url='https://keycloak-management.test:9443'
  marker="hardened-keycloak-$RANDOM-$$"
  journal_cursor="$(
    as_service journalctl --user -u kravhantering-nginx.service \
      -n 0 --show-cursor 2>/dev/null |
      sed -n 's/^-- cursor: //p'
  )"

  for path in "${denied_paths[@]}"; do
    code="$(curl --silent --show-error --output /dev/null \
      --write-out '%{http_code}' --cacert tmp/container-tls/ca.crt \
      --user-agent "$marker" "https://kravhantering.test$path")"
    [[ "$code" == 404 ]] || \
      fail "hardened user-facing Keycloak path was not denied: $path ($code)"
  done

  journal_output=''
  for _ in {1..10}; do
    if [[ -n "$journal_cursor" ]]; then
      journal_output="$(
        as_service journalctl --user -u kravhantering-nginx.service \
          --after-cursor "$journal_cursor" \
          --output=cat --no-pager 2>/dev/null || true
      )"
    else
      journal_output="$(
        as_service journalctl --user -u kravhantering-nginx.service \
          --since=-1min --output=cat --no-pager 2>/dev/null || true
      )"
    fi
    marker_count="$(grep -Fc "$marker" <<<"$journal_output" || true)"
    if [[ "$marker_count" == "${#denied_paths[@]}" ]]; then
      break
    fi
    sleep 1
  done
  marker_count="$(grep -Fc "$marker" <<<"$journal_output" || true)"
  [[ "$marker_count" == "${#denied_paths[@]}" ]] || \
    fail 'hardened public denial requests are missing from nginx evidence'
  if grep -F "$marker" <<<"$journal_output" | \
    grep -Fv 'upstream="-"' >/dev/null; then
    fail 'a denied user-facing Keycloak request selected an upstream'
  fi

  if sudo curl --fail --silent --show-error \
    --resolve keycloak-management.test:9443:127.0.0.1 \
    --cacert tmp/container-tls/ca.crt \
    "$management_url/auth/admin/" >/dev/null 2>&1; then
    fail 'Keycloak management ingress accepted a client without mTLS'
  fi

  admin_user="$(sudo sed -n 's/^KEYCLOAK_ADMIN=//p' \
    "$CONFIG_ROOT/keycloak.env")"
  admin_password="$(sudo sed -n 's/^KEYCLOAK_ADMIN_PASSWORD=//p' \
    "$CONFIG_ROOT/keycloak.env")"
  [[ -n "$admin_user" && -n "$admin_password" ]] || \
    fail 'Keycloak smoke administrator credentials are unavailable'
  token_response="$(sudo curl --fail --silent --show-error \
    --resolve keycloak-management.test:9443:127.0.0.1 \
    --cacert tmp/container-tls/ca.crt \
    --cert "$CONFIG_ROOT/keycloak-management-tls/client.crt" \
    --key "$CONFIG_ROOT/keycloak-management-tls/client.key" \
    --data-urlencode grant_type=password \
    --data-urlencode client_id=admin-cli \
    --data-urlencode "username=$admin_user" \
    --data-urlencode "password=$admin_password" \
    "$management_url/auth/realms/master/protocol/openid-connect/token")"
  access_token="$(jq -er '.access_token' <<<"$token_response")" || \
    fail 'authorized management client could not obtain an admin token'

  sudo curl --fail --silent --show-error --location \
    --resolve keycloak-management.test:9443:127.0.0.1 \
    --cacert tmp/container-tls/ca.crt \
    --cert "$CONFIG_ROOT/keycloak-management-tls/client.crt" \
    --key "$CONFIG_ROOT/keycloak-management-tls/client.key" \
    "$management_url/auth/admin/master/console/" >/dev/null || \
    fail 'authorized management client could not reach the admin console'
  sudo curl --fail --silent --show-error \
    --resolve keycloak-management.test:9443:127.0.0.1 \
    --cacert tmp/container-tls/ca.crt \
    --cert "$CONFIG_ROOT/keycloak-management-tls/client.crt" \
    --key "$CONFIG_ROOT/keycloak-management-tls/client.key" \
    --header "Authorization: Bearer $access_token" \
    "$management_url/auth/admin/realms" >/dev/null || \
    fail 'authorized management client could not use the Admin REST API'

  printf '%s\n' \
    'user-facing-admin-denial-before-upstream=passed' \
    'user-facing-master-realm-denial-before-upstream=passed' \
    'user-facing-client-registration-denial-before-upstream=passed' \
    'management-mtls-fail-closed=passed' \
    'management-console-access=passed' \
    'management-admin-api-access=passed' \
    >"$EVIDENCE_DIR/keycloak-hardened-ingress.txt"
}

verify_keycloak_browser_login() {
  local profile="$1"
  bash .devcontainer/trust-container-ca.sh
  CI=true npm run test:release-smoke -- \
    --grep 'proves HTTPS, auth, SQL Server reads and writes'
  printf '%s-browser-login=passed\n' "$profile" \
    >"$EVIDENCE_DIR/keycloak-${profile}-login.txt"
}

stack_services_are_progressing() {
  local service state
  for service in kravhantering-app-runtime.service \
    kravhantering-keycloak.service kravhantering-nginx.service \
    kravhantering-sqlserver.service; do
    state="$(service_systemctl is-active "$service" 2>/dev/null || true)"
    case "$state" in
      active | activating | reloading) ;;
      *) return 1 ;;
    esac
  done
}

configure_nginx_resolvers() {
  local helper="$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh"
  local edge_resolver identity_resolver
  service_systemctl start \
    kravhantering-single-node-edge-network.service
  edge_resolver="$(as_service "$helper" print-resolver \
    --topology single-node --purpose edge)"
  identity_resolver="$(as_service "$helper" print-resolver \
    --topology single-node --purpose identity)"
  sudo sed -i \
    -e "s#^NGINX_RESOLVER=.*#NGINX_RESOLVER=${edge_resolver}#" \
    -e "s#^NGINX_IDENTITY_RESOLVER=.*#NGINX_IDENTITY_RESOLVER=${identity_resolver}#" \
    "$CONFIG_ROOT/release.env"
  as_service "$helper" install --topology "$TOPOLOGY"
  service_systemctl daemon-reload
}

wait_for_url() {
  local url="$1" reason="$2" attempts=0 target_state http_code curl_status
  local probe_result started_at elapsed
  started_at="$SECONDS"
  printf '%s\n' \
    "Lifecycle transition: $reason. Waiting for $url; failed curl probes (connection errors or HTTP 502/503) are expected until startup completes."
  while true; do
    if http_code="$(curl --fail --silent --output /dev/null \
      --write-out '%{http_code}' --connect-timeout 2 --max-time 5 \
      --cacert tmp/container-tls/ca.crt "$url" 2>/dev/null)"; then
      break
    else
      curl_status="$?"
    fi
    target_state="$(service_systemctl is-active \
      kravhantering-single-node.target 2>/dev/null || true)"
    case "$target_state" in
      active | activating | reloading) ;;
      inactive)
        stack_services_are_progressing ||
          report_target_failure \
            "single-node target entered $target_state while waiting for $url"
        ;;
      *)
        report_target_failure \
          "single-node target entered $target_state while waiting for $url"
        ;;
    esac
    attempts="$(( attempts + 1 ))"
    elapsed="$(( SECONDS - started_at ))"
    if [[ "$http_code" =~ ^[1-5][0-9][0-9]$ ]]; then
      probe_result="HTTP $http_code"
    else
      case "$curl_status" in
        7) probe_result='connection unavailable' ;;
        28) probe_result='connection timed out' ;;
        *) probe_result="curl exit $curl_status" ;;
      esac
    fi
    if (( attempts == 1 || attempts % 10 == 0 )); then
      printf '%s\n' \
        "Still waiting for $reason (${elapsed}s elapsed; last probe: $probe_result; attempt $attempts/90)."
    fi
    (( attempts < 90 )) || \
      fail "timed out waiting for $reason at $url after ${elapsed}s (last probe: $probe_result)"
    sleep 2
  done
  elapsed="$(( SECONDS - started_at ))"
  printf '%s\n' "Ready: $reason ($url; HTTP $http_code after ${elapsed}s)."
  [[ "$(service_systemctl is-active \
    kravhantering-single-node.target 2>/dev/null || true)" == active ]] ||
    report_target_failure \
      "single-node target was not active after $url became ready"
}

describe_wget_probe_failure() {
  local output="$1" status="$2"
  if [[ "$output" == *"can't connect"* || \
    "$output" == *'Connection refused'* ]]; then
    printf '%s\n' 'connection unavailable'
  elif [[ "$output" =~ HTTP/[0-9.]+[[:space:]]+([0-9]{3}) ]]; then
    printf 'HTTP %s\n' "${BASH_REMATCH[1]}"
  else
    printf 'wget exit %s\n' "$status"
  fi
}

collect_keycloak_recovery_failure_evidence() {
  as_service podman inspect kravhantering-ci-keycloak-recovery 2>/dev/null |
    jq '.[0] | del(.Config.Env)' \
      >"$EVIDENCE_DIR/keycloak-recovery-inspect.redacted.json" || true
  {
    as_service cat "$CONFIG_ROOT/keycloak.env" 2>/dev/null || true
    printf '\0'
    as_service podman logs --tail 120 \
      kravhantering-ci-keycloak-recovery 2>&1 || true
  } | redact_configured_secrets \
    >"$EVIDENCE_DIR/keycloak-recovery-log.redacted.txt" || true
}

wait_for_keycloak_recovery() {
  local url="$1" reason="$2" max_attempts="${3:-60}"
  local attempts=0 elapsed probe_error probe_result probe_status
  local started_at="$SECONDS"
  local error_file="$EVIDENCE_DIR/keycloak-recovery-probe-error.txt"
  local output_file="$EVIDENCE_DIR/keycloak-recovery-openid.json"
  printf '%s\n' \
    "Lifecycle transition: $reason. Waiting for $url; failed wget probes (connection errors or HTTP 503) are expected until startup completes."
  while true; do
    if as_service podman exec kravhantering-nginx wget -qO - "$url" \
      >"$output_file" 2>"$error_file"; then
      break
    else
      probe_status="$?"
    fi
    probe_error="$(<"$error_file")"
    probe_result="$(describe_wget_probe_failure \
      "$probe_error" "$probe_status")"
    attempts="$(( attempts + 1 ))"
    elapsed="$(( SECONDS - started_at ))"
    if (( attempts == 1 || attempts % 10 == 0 )); then
      printf '%s\n' \
        "Still waiting for $reason (${elapsed}s elapsed; last probe: $probe_result; attempt $attempts/$max_attempts)."
    fi
    if (( attempts >= max_attempts )); then
      collect_keycloak_recovery_failure_evidence
      fail "timed out waiting for $reason at $url after ${elapsed}s (last probe: $probe_result)"
    fi
    sleep 2
  done
  rm -f -- "$error_file"
  elapsed="$(( SECONDS - started_at ))"
  printf '%s\n' "Ready: $reason ($url; HTTP 200 after ${elapsed}s)."
}

report_target_failure() {
  local message="$1" unit
  service_systemctl list-units 'kravhantering-*' --state=failed --no-pager \
    >&2 || true
  for unit in kravhantering-app-runtime.service \
    kravhantering-keycloak.service kravhantering-nginx.service \
    kravhantering-sqlserver.service; do
    if ! service_systemctl is-active --quiet "$unit"; then
      service_systemctl status "$unit" --no-pager >&2 || true
    fi
  done
  fail "$message"
}

verify_service_cgroup() {
  local service="$1" expected_memory="$2" expected_tasks="$3"
  local expected_cpu="$4" control_group cgroup_root
  control_group="$(service_systemctl show "$service" \
    --property=ControlGroup --value)"
  cgroup_root="/sys/fs/cgroup${control_group}"
  [[ "$(<"$cgroup_root/memory.max")" == "$expected_memory" ]]
  [[ "$(<"$cgroup_root/pids.max")" == "$expected_tasks" ]]
  [[ "$(<"$cgroup_root/cpu.max")" == "$expected_cpu" ]]
}

container_networks() {
  local name="$1"
  as_service podman inspect "$name" \
    --format '{{range $network, $_ := .NetworkSettings.Networks}}{{println $network}}{{end}}' |
    sed '/^$/d' |
    sort
}

verify_network_contract() {
  local helper="$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh"
  local purpose network expected_internal actual_internal host_gateway_ip
  local public_hostname_ips
  for purpose in edge identity database egress; do
    network="$(as_service "$helper" print-network \
      --topology single-node --purpose "$purpose")"
    expected_internal=true
    [[ "$purpose" == egress ]] && expected_internal=false
    actual_internal="$(as_service podman network inspect "$network" \
      --format '{{.Internal}}')"
    [[ "$actual_internal" == "$expected_internal" ]]
  done

  [[ "$(container_networks kravhantering-nginx)" == \
    $'kravhantering-single-node_edge\nkravhantering-single-node_identity' ]]
  [[ "$(container_networks kravhantering-app-runtime)" == \
    $'kravhantering-single-node_database\nkravhantering-single-node_edge\nkravhantering-single-node_egress' ]]
  [[ "$(container_networks kravhantering-keycloak)" == \
    'kravhantering-single-node_identity' ]]
  [[ "$(container_networks kravhantering-sqlserver)" == \
    'kravhantering-single-node_database' ]]

  [[ "$SMOKE_SCOPE" == release ]] || return 0
  if as_service podman exec kravhantering-nginx getent hosts sqlserver; then
    fail 'nginx unexpectedly resolves the database peer'
  fi
  if as_service podman exec kravhantering-app-runtime getent hosts keycloak; then
    fail 'app-runtime unexpectedly resolves the direct identity peer'
  fi
  host_gateway_ip="$(as_service podman exec kravhantering-app-runtime \
    getent ahostsv4 host.containers.internal | awk 'NR == 1 { print $1 }')"
  public_hostname_ips="$(as_service podman exec kravhantering-app-runtime \
    getent ahostsv4 kravhantering.test | awk '{ print $1 }' | sort -u)"
  [[ -n "$host_gateway_ip" ]] && \
    grep -Fqx "$host_gateway_ip" <<<"$public_hostname_ips" || \
    fail 'the public OIDC hostname does not resolve through the host-published nginx route'
  if as_service podman exec kravhantering-nginx \
    wget -T 2 -qO /dev/null http://1.1.1.1 >/dev/null 2>&1; then
    fail 'nginx unexpectedly reached an external address from internal networks'
  fi
  printf '%s\n' \
    'Network isolation check passed: nginx cannot reach external address 1.1.1.1.'
}

verify_writable_mounts() {
  as_service podman inspect kravhantering-app-runtime |
    jq -e '([(
        .[0].Mounts[]? | select(.RW) | .Destination
      ), (.[0].HostConfig.Tmpfs // {} | keys[])] | sort) ==
      ["/run/kravhantering/export", "/tmp"]' >/dev/null ||
    fail 'app-runtime writable mount allow-list did not match the contract'
  as_service podman inspect kravhantering-nginx |
    jq -e '([(
        .[0].Mounts[]? | select(.RW) | .Destination
      ), (.[0].HostConfig.Tmpfs // {} | keys[])] | sort) ==
      ["/etc/nginx/conf.d", "/run", "/var/cache/nginx"]' >/dev/null ||
    fail 'nginx writable mount allow-list did not match the contract'
  as_service podman inspect kravhantering-keycloak |
    jq -e '([(
        .[0].Mounts[]? | select(.RW) | .Destination
      ), (.[0].HostConfig.Tmpfs // {} | keys[])] | sort) ==
      ["/opt/keycloak/data", "/opt/keycloak/lib/quarkus", "/tmp"]' \
      >/dev/null ||
    fail 'Keycloak writable mount allow-list did not match the contract'
  as_service podman inspect kravhantering-sqlserver |
    jq -e '([(
        .[0].Mounts[]? | select(.RW) | .Destination
      ), (.[0].HostConfig.Tmpfs // {} | keys[])] | sort) ==
      ["/.system", "/tmp", "/var/opt/mssql"]' >/dev/null ||
    fail 'SQL Server writable mount allow-list did not match the contract'
}

verify_containment() {
  local bounding_caps containment_contract effective_caps
  local expected_effective_cap name
  for containment_contract in \
    kravhantering-app-runtime:none \
    kravhantering-keycloak:none \
    kravhantering-nginx:none \
    kravhantering-sqlserver:NET_BIND_SERVICE; do
    name="${containment_contract%%:*}"
    expected_effective_cap="${containment_contract#*:}"
    as_service podman inspect "$name" |
      jq -e '.[0].HostConfig.ReadonlyRootfs == true and
        any(.[0].HostConfig.SecurityOpt[]; startswith("no-new-privileges")) and
        .[0].HostConfig.PidsLimit > 0 and
        .[0].HostConfig.LogConfig.Type == "journald"' >/dev/null ||
      fail "$name inspect did not prove its containment contract"
    effective_caps="$(as_service podman top "$name" capeff | tail -n +2)"
    if [[ -z "$effective_caps" ]] ||
      grep -Fvxq "$expected_effective_cap" <<<"$effective_caps"; then
      fail "$name effective capabilities did not match $expected_effective_cap: $effective_caps"
    fi
    bounding_caps="$(as_service podman top "$name" capbnd | tail -n +2)"
    if [[ -z "$bounding_caps" ]] ||
      grep -Fvxq "$expected_effective_cap" <<<"$bounding_caps"; then
      fail "$name capability bounding set did not match $expected_effective_cap: $bounding_caps"
    fi
  done
  verify_writable_mounts
  as_service podman inspect kravhantering-nginx |
    jq -e '.[0].NetworkSettings.Ports as $ports |
      ([$ports | to_entries[] | select(.value != null) | .key]) ==
        ["8443/tcp"] and
      all($ports["8443/tcp"][]; .HostPort == "443")' >/dev/null ||
    fail 'nginx published-port allow-list did not match the contract'
  for name in kravhantering-app-runtime kravhantering-keycloak \
    kravhantering-sqlserver; do
    as_service podman inspect "$name" |
      jq -e 'all(
        (.[0].NetworkSettings.Ports // {}) | to_entries[];
        .value == null
      )' >/dev/null ||
      fail "$name unexpectedly published a host port"
  done
  if [[ "$SMOKE_SCOPE" == release ]]; then
    as_service podman exec kravhantering-app-runtime \
      sh -c 'touch /tmp/allowed && rm /tmp/allowed'
    if as_service podman exec kravhantering-app-runtime \
      sh -c 'touch /app/containment-must-fail' >/dev/null 2>&1; then
      fail 'application read-only root probe unexpectedly succeeded'
    fi
    printf '%s\n' \
      'Filesystem containment check passed: app-runtime application directory is read-only.'
    for name in kravhantering-keycloak kravhantering-sqlserver; do
      as_service podman exec "$name" sh -c \
        'touch /tmp/containment-allowed && rm /tmp/containment-allowed'
      if as_service podman exec "$name" sh -c \
        'touch /containment-must-fail' >/dev/null 2>&1; then
        fail "$name read-only root probe unexpectedly succeeded"
      fi
      printf '%s\n' \
        "Filesystem containment check passed: $name root filesystem is read-only."
    done
  fi
  verify_network_contract
  assert_service_property kravhantering-app-runtime.service MemoryMax 4294967296
  assert_service_property kravhantering-app-runtime.service TasksMax 544
  assert_service_property kravhantering-nginx.service MemoryMax 268435456
  assert_service_property kravhantering-nginx.service TasksMax 160
  assert_service_property kravhantering-keycloak.service MemoryMax 3221225472
  assert_service_property kravhantering-keycloak.service TasksMax 544
  assert_service_property kravhantering-sqlserver.service MemoryMax 4294967296
  assert_service_property kravhantering-sqlserver.service TasksMax 1056
  verify_service_cgroup kravhantering-app-runtime.service \
    4294967296 544 '300000 100000'
  verify_service_cgroup kravhantering-nginx.service \
    268435456 160 '100000 100000'
  verify_service_cgroup kravhantering-keycloak.service \
    3221225472 544 '100000 100000'
  verify_service_cgroup kravhantering-sqlserver.service \
    4294967296 1056 '200000 100000'
  [[ "$SMOKE_SCOPE" == release ]] || return 0
  as_service podman exec kravhantering-app-runtime sh -ec '
    i=1
    while [ "$i" -le 5 ]; do
      dd if=/dev/zero of="/run/kravhantering/export/csv-$i" bs=1M count=100 status=none &
      i=$((i + 1))
    done
    i=1
    while [ "$i" -le 3 ]; do
      dd if=/dev/zero of="/run/kravhantering/export/pdf-$i" bs=1M count=50 status=none &
      i=$((i + 1))
    done
    wait
    rm -f /run/kravhantering/export/csv-* /run/kravhantering/export/pdf-*
  '
}

sqlserver_query() {
  local container="$1" query="$2"
  as_service podman exec "$container" sh -c \
    '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -b -Q "$1"' \
    sh "$query"
}

wait_for_sqlserver_container() {
  local container="$1" attempts=0 container_state
  until sqlserver_query "$container" 'SELECT 1' >/dev/null 2>&1; do
    attempts="$(( attempts + 1 ))"
    if (( attempts >= 60 )); then
      container_state="$(as_service podman container inspect \
        --format '{{.State.Status}} (exit {{.State.ExitCode}})' \
        "$container" 2>/dev/null || printf 'unavailable')"
      as_service podman logs "$container" >&2 || true
      fail "timed out waiting for $container; state: $container_state"
    fi
    sleep 2
  done
}

verify_sqlserver_backup_recovery() {
  local backup_file database_name database_network result
  database_name="$(as_service sed -n 's/^DB_NAME=//p' \
    "$CONFIG_ROOT/db-job.env")"
  [[ "$database_name" =~ ^[A-Za-z0-9_]+$ ]] || \
    fail 'production smoke database name is unsafe for backup recovery'
  backup_file="${database_name}-containment-smoke.bak"
  RECOVERY_TEMP_DIR="$(mktemp -d)"
  sudo chown "$SERVICE_USER:$SERVICE_USER" "$RECOVERY_TEMP_DIR"

  as_service podman exec kravhantering-sqlserver \
    mkdir -p /var/opt/mssql/backups
  sqlserver_query kravhantering-sqlserver \
    "BACKUP DATABASE [$database_name] TO DISK = N'/var/opt/mssql/backups/$backup_file' WITH INIT, COPY_ONLY"
  as_service podman cp \
    "kravhantering-sqlserver:/var/opt/mssql/backups/$backup_file" \
    "$RECOVERY_TEMP_DIR/$backup_file"
  as_service podman volume create kravhantering-ci-sqlserver-recovery \
    >/dev/null
  database_network="$(as_service \
    "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" print-network \
    --topology single-node --purpose database)"
  as_service podman run --detach \
    --name kravhantering-ci-sqlserver-recovery \
    --network "$database_network" \
    --network-alias sqlserver-recovery \
    --env-file "$CONFIG_ROOT/sqlserver.env" \
    --cap-drop all \
    --cap-add NET_BIND_SERVICE \
    --security-opt no-new-privileges \
    --read-only \
    --pids-limit 1024 \
    --memory 4096m \
    --cpus 2 \
    --restart on-failure:1 \
    --log-driver journald \
    --group-add keep-groups \
    --volume kravhantering-ci-sqlserver-recovery:/var/opt/mssql:U \
    --volume "$INSTALL_ROOT/current/sqlserver/mssql.conf:/var/opt/mssql/mssql.conf:ro" \
    --volume "$CONFIG_ROOT/sqlserver-tls:/etc/kravhantering/sqlserver-tls:ro" \
    --tmpfs /tmp:rw,size=512m,mode=1777,nosuid,nodev,noexec \
    "$SQLSERVER_IMAGE_REF" >/dev/null
  wait_for_sqlserver_container kravhantering-ci-sqlserver-recovery
  as_service podman exec kravhantering-ci-sqlserver-recovery \
    mkdir -p /var/opt/mssql/backups
  as_service podman cp "$RECOVERY_TEMP_DIR/$backup_file" \
    "kravhantering-ci-sqlserver-recovery:/var/opt/mssql/backups/$backup_file"
  sqlserver_query kravhantering-ci-sqlserver-recovery \
    "RESTORE DATABASE [$database_name] FROM DISK = N'/var/opt/mssql/backups/$backup_file' WITH RECOVERY"
  result="$(sqlserver_query kravhantering-ci-sqlserver-recovery \
    "SET NOCOUNT ON; SELECT state_desc FROM sys.databases WHERE name = N'$database_name'; USE [$database_name]; SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES")"
  grep -Fq ONLINE <<<"$result" || \
    fail 'isolated SQL Server recovery database is not online'
  printf '%s\n' "$result" >"$EVIDENCE_DIR/sqlserver-recovery.txt"
}

verify_keycloak_backup_recovery() {
  local admin_password admin_response admin_token admin_user
  local identity_network token_response
  RECOVERY_TEMP_DIR="${RECOVERY_TEMP_DIR:-$(mktemp -d)}"
  sudo chown "$SERVICE_USER:$SERVICE_USER" "$RECOVERY_TEMP_DIR"
  service_systemctl stop kravhantering-single-node.target
  as_service podman volume export --output \
    "$RECOVERY_TEMP_DIR/keycloak-data.tar" kravhantering-keycloak-data
  service_systemctl start kravhantering-single-node.target
  wait_for_url \
    https://kravhantering.test/auth/realms/kravhantering-production/.well-known/openid-configuration \
    'Keycloak discovery after the primary-stack backup snapshot'

  as_service podman volume create kravhantering-ci-keycloak-recovery >/dev/null
  as_service podman volume import kravhantering-ci-keycloak-recovery \
    "$RECOVERY_TEMP_DIR/keycloak-data.tar"
  identity_network="$(as_service \
    "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" print-network \
    --topology single-node --purpose identity)"
  as_service podman run --detach \
    --name kravhantering-ci-keycloak-recovery \
    --network "$identity_network" \
    --network-alias keycloak-recovery \
    --env-file "$CONFIG_ROOT/keycloak.env" \
    --env KC_CACHE=local \
    --cap-drop all \
    --security-opt no-new-privileges \
    --read-only \
    --pids-limit 512 \
    --memory 3072m \
    --cpus 1 \
    --log-driver journald \
    --volume kravhantering-ci-keycloak-recovery:/opt/keycloak/data:U \
    --tmpfs /opt/keycloak/lib/quarkus:rw,size=64m,mode=0755,U,nosuid,nodev,noexec \
    --tmpfs /tmp:rw,size=512m,mode=1777,nosuid,nodev,noexec \
    "$KEYCLOAK_IMAGE_REF" start >/dev/null
  wait_for_keycloak_recovery \
    http://keycloak-recovery:8080/realms/kravhantering-production/.well-known/openid-configuration \
    'isolated Keycloak backup recovery discovery'
  jq -e '.issuer | endswith("/auth/realms/kravhantering-production")' \
    "$EVIDENCE_DIR/keycloak-recovery-openid.json" >/dev/null || \
    fail 'isolated Keycloak recovery did not expose the saved realm'

  admin_user="$(as_service sed -n 's/^KEYCLOAK_ADMIN=//p' \
    "$CONFIG_ROOT/keycloak.env")"
  admin_password="$(as_service sed -n 's/^KEYCLOAK_ADMIN_PASSWORD=//p' \
    "$CONFIG_ROOT/keycloak.env")"
  [[ -n "$admin_user" && -n "$admin_password" ]] || \
    fail 'Keycloak recovery admin credentials are unavailable'
  admin_user="$(jq -rn --arg value "$admin_user" '$value | @uri')"
  admin_password="$(jq -rn --arg value "$admin_password" '$value | @uri')"
  token_response="$(as_service podman exec kravhantering-nginx wget -qO - \
    --header 'Content-Type: application/x-www-form-urlencoded' \
    --post-data \
    "client_id=admin-cli&username=${admin_user}&password=${admin_password}&grant_type=password" \
    http://keycloak-recovery:8080/realms/master/protocol/openid-connect/token)"
  admin_token="$(jq -er '.access_token' <<<"$token_response")" || \
    fail 'recovered Keycloak administrator authentication failed'
  admin_response="$(as_service podman exec kravhantering-nginx wget -qO - \
    --header "Authorization: Bearer $admin_token" \
    http://keycloak-recovery:8080/admin/realms/kravhantering-production)"
  jq -e '.realm == "kravhantering-production" and .enabled == true' \
    <<<"$admin_response" >/dev/null || \
    fail 'recovered Keycloak administrator could not read the saved realm'
  printf '%s\n' \
    'administrator-authentication=passed' \
    'realm-administration-read=passed' \
    >"$EVIDENCE_DIR/keycloak-recovery-admin.txt"
}

verify_backup_recovery() {
  verify_sqlserver_backup_recovery
  verify_keycloak_backup_recovery
  printf '%s\n' \
    'sqlserver-isolated-backup-recovery=passed' \
    'keycloak-isolated-backup-recovery=passed' \
    >"$EVIDENCE_DIR/backup-recovery.txt"
  cleanup_config_temp
  RECOVERY_TEMP_DIR=''
}

assert_service_property() {
  local service="$1" property="$2" expected="$3" observed
  observed="$(service_systemctl show "$service" \
    --property="$property" --value)"
  [[ "$observed" == "$expected" ]] || \
    fail "$service $property expected $expected (observed: $observed)"
}

configure_cleanup_login() {
  local password
  password="Smoke1!$(openssl rand -hex 32)"
  printf '%s\n' "CREATE LOGIN [kravhantering_cleanup] WITH PASSWORD = '$password';" GO |
    as_service podman exec -i kravhantering-sqlserver sh -c \
      '/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P "$MSSQL_SA_PASSWORD" -C -b' >/dev/null
  sudo install -o root -g "$SERVICE_USER" -m 0640 /dev/null "$CONFIG_ROOT/cleanup.env"
  {
    sudo awk '/^DB_(ENCRYPT|HOST|NAME|PORT|TRUST_SERVER_CERTIFICATE)=/' "$CONFIG_ROOT/app.env"
    printf '%s\n' 'DB_USER=kravhantering_cleanup' "DB_PASSWORD=$password"
  } | sudo tee "$CONFIG_ROOT/cleanup.env" >/dev/null
}

grant_cleanup_permissions() {
  local database="$1" grants
  [[ "$database" =~ ^[a-zA-Z0-9_]+$ ]] || fail 'invalid cleanup database name'
  grants="$(cat "$INSTALL_ROOT/current/sqlserver/cleanup-permissions.sql")" || return
  sqlserver_query kravhantering-sqlserver "USE [$database];
    IF DATABASE_PRINCIPAL_ID(N'kravhantering_cleanup') IS NULL
      CREATE USER [kravhantering_cleanup] FOR LOGIN [kravhantering_cleanup] WITH DEFAULT_SCHEMA = [dbo];
    $grants" >/dev/null
}

cleanup_fixture_sql() {
  local database="$1" fixture="$2"
  [[ "$database" =~ ^cleanup_compat_[a-z0-9_]+$ ]] || fail 'invalid compatibility database'
  sqlserver_query kravhantering-sqlserver "USE [$database]; $(cat "scripts/containers/fixtures/cleanup-$fixture.sql")" >/dev/null
}

stage_cleanup_rollback_source() {
  local archive source_bundle staged
  archive="$(jq -er '.archive' "$EVIDENCE_DIR/cleanup-source-selection.json")" || return
  source_bundle="$(jq -er '.bundle' "$EVIDENCE_DIR/cleanup-source-selection.json")" || return
  staged="$(as_service mktemp -d "$SERVICE_HOME/cleanup-source-verification/release.XXXXXXXX")" || return
  # The service account cannot rely on traversing the runner's workspace.
  # Keep the authenticated bytes intact for the retained manager's digest checks.
  sudo cp -R -- "$source_bundle" "$staged/bundle" || return
  sudo cp -- "$archive" "$staged/source.tar.gz" || return
  sudo chown -R "$SERVICE_USER:$SERVICE_USER" "$staged" || return
  printf '%s\n' "$staged"
}

verify_cleanup_rollback_schedule() {
  local manager="$SERVICE_HOME/.local/share/kravhantering/cleanup/current/manager.sh"
  local source_file="$EVIDENCE_DIR/cleanup-source.json"
  local release archive source_bundle source_app_ref source_app_id staged_source
  local original_app="$SERVICE_HOME/cleanup-source-verification/original-app.env"
  local original_cleanup="$SERVICE_HOME/cleanup-source-verification/original-cleanup.env"
  sudo cp "$CONFIG_ROOT/app.env" "$original_app"
  sudo cp "$CONFIG_ROOT/cleanup.env" "$original_cleanup"
  release="$(jq -er '.release' "$source_file")"
  [[ "$release" =~ ^[a-zA-Z0-9][a-zA-Z0-9.+-]+$ ]] || fail 'invalid source release'
  staged_source="$(stage_cleanup_rollback_source)"
  archive="$staged_source/source.tar.gz"
  source_bundle="$staged_source/bundle"
  as_service "$manager" verify-transition --source-bundle "$source_bundle" --source-archive "$archive"
  as_service "$manager" pause
  service_systemctl stop kravhantering-nginx.service kravhantering-app-runtime.service
  # Activate the authenticated source units and its exact application image.
  # The disposable source database represents the restored schema.
  source_app_ref="$(as_service jq -er '.images.appRuntime' "$source_bundle/DEPLOYMENT-MANIFEST.json")"
  as_service podman pull "$source_app_ref" >/dev/null
  source_app_id="$(as_service podman image inspect "$source_app_ref" --format '{{.Id}}')"
  [[ "sha256:${source_app_id#sha256:}" == "$(as_service jq -er '.imageIds.appRuntime' "$source_bundle/DEPLOYMENT-MANIFEST.json")" ]] || fail 'rollback application image identity mismatch'
  local source_release_env="$SERVICE_HOME/cleanup-source-verification/release.env"
  sudo awk -v image="$source_app_ref" '{ if ($0 ~ /^APP_RUNTIME_IMAGE_REF=/) print "APP_RUNTIME_IMAGE_REF=" image; else print }' \
    "$CONFIG_ROOT/release.env" | as_service tee "$source_release_env" >/dev/null
  sudo awk -v database="cleanup_compat_source" '{ if ($0 ~ /^DB_NAME=/) print "DB_NAME=" database; else print }' \
    "$original_app" | sudo tee "$CONFIG_ROOT/app.env" >/dev/null
  sudo cp "$SERVICE_HOME/cleanup-source-verification/runtime.env" "$CONFIG_ROOT/cleanup.env"
  sudo chown root:"$SERVICE_USER" "$CONFIG_ROOT/cleanup.env"
  sudo chmod 0640 "$CONFIG_ROOT/cleanup.env"
  as_service env KRAVHANTERING_RELEASE_ENV_FILE="$source_release_env" \
    "$source_bundle/bin/kravhantering-quadlet.sh" install --topology single-node
  render_ci_overlay
  service_systemctl daemon-reload
  service_systemctl start kravhantering-app-runtime.service
  # Older source units may include a legacy timer. Only the retained host timer
  # may perform the assertion below.
  as_service "$manager" pause
  # Stopping app services can stop the topology and its SQL dependency too.
  database_job wait
  as_service "$manager" resume
  if service_systemctl is-active --quiet kravhantering-transient-cleanup.timer; then
    fail 'legacy cleanup timer active after rollback'
  fi
  # Expire after resume so its mandatory manual verification cannot satisfy the test.
  sqlserver_query kravhantering-sqlserver "USE [cleanup_compat_source];
    UPDATE requirement_import_validation_sessions
      SET created_at = DATEADD(hour, -2, SYSUTCDATETIME()),
          expires_at = DATEADD(hour, -1, SYSUTCDATETIME());
    IF @@ROWCOUNT <> 1 THROW 51000, 'scheduled fixture missing', 1;" >/dev/null
  local deadline=$((SECONDS + 420))
  until sqlserver_query kravhantering-sqlserver "USE [cleanup_compat_source];
    IF EXISTS (SELECT 1 FROM requirement_import_validation_sessions) THROW 51000, 'scheduled cleanup pending', 1;" >/dev/null 2>&1; do
    (( SECONDS < deadline )) || fail 'retained timer did not clean the rollback database'
    sleep 5
  done
  assert_service_property kravhantering-host-cleanup.service Result success
  printf 'source=%s timer-deletion-without-requests=passed\n' "$release" >> "$EVIDENCE_DIR/cleanup-rollback-schedule.txt"
  as_service "$manager" pause
  service_systemctl stop kravhantering-app-runtime.service
  sudo cp "$original_app" "$CONFIG_ROOT/app.env"
  sudo cp "$original_cleanup" "$CONFIG_ROOT/cleanup.env"
  as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" install --topology single-node
  render_ci_overlay
  service_systemctl daemon-reload
  service_systemctl start kravhantering-app-runtime.service
  database_job wait
  as_service "$manager" resume
  service_systemctl start kravhantering-single-node.target
  sudo rm -f "$original_app" "$original_cleanup"
}

up() {
  local archive="$1"
  required_env APP_RUNTIME_IMAGE_ID DB_JOB_IMAGE_ID
  if [[ "$SMOKE_SCOPE" == release ]]; then
    required_env DEMO_SEED_IMAGE_REF HSA_DIRECTORY_MOCK_IMAGE_REF \
      HSA_MTLS_PROVISIONER_IMAGE_REF HSA_PERSON_LOOKUP_ADAPTER_IMAGE_REF \
      APP_RUNTIME_IMAGE_ID DB_JOB_IMAGE_ID DEMO_SEED_IMAGE_ID \
      HSA_DIRECTORY_MOCK_IMAGE_ID HSA_MTLS_PROVISIONER_IMAGE_ID \
      HSA_PERSON_LOOKUP_ADAPTER_IMAGE_ID
  fi
  prepare_service_user
  install_archive "$archive"
  if [[ "$SMOKE_SCOPE" == release ]]; then
    local target_release
    target_release="$(jq -er '.version' "$INSTALL_ROOT/current/DEPLOYMENT-MANIFEST.json")"
    local source_args=("${GITHUB_REPOSITORY:-viscalyx/Kravhantering}" "v$target_release" "$EVIDENCE_DIR")
    [[ -z "${CLEANUP_SOURCE_RELEASE:-}" ]] || source_args+=("$CLEANUP_SOURCE_RELEASE")
    node scripts/release/prepare-cleanup-source.mjs "${source_args[@]}"
  fi
  prepare_images
  render_runtime_configuration
  as_service "$INSTALL_ROOT/current/bin/kravhantering-images.sh" \
    --topology single-node \
    --lock-file "$INSTALL_ROOT/current/container-stack.lock.json" \
    --env-file "$CONFIG_ROOT/release.env" \
    verify
  as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
    install --topology "$TOPOLOGY"
  render_ci_overlay
  service_systemctl daemon-reload
  assert_generated_quadlet_service kravhantering-sqlserver.service
  mkdir -p "$EVIDENCE_DIR"
  service_systemctl start kravhantering-sqlserver.service
  service_systemctl start kravhantering-keycloak.service
  configure_nginx_resolvers
  database_job wait
  if [[ "$SMOKE_SCOPE" == release ]]; then verify_sqlserver_identity_rejection; fi
  database_job bootstrap
  database_job migration-status >"$EVIDENCE_DIR/migration-before.json"
  database_job migrate >"$EVIDENCE_DIR/migration.json"
  database_job migration-status >"$EVIDENCE_DIR/migration-after.json"
  database_job permission-status >"$EVIDENCE_DIR/permissions.json"
  database_job seed:required
  database_job seed:optional --json \
    >"$EVIDENCE_DIR/seed-optional.json" \
    2>"$EVIDENCE_DIR/seed-optional-stderr.txt" || {
      local status=$?
      printf 'production-smoke: optional initialization failed (exit %s); see %s/seed-optional.json and %s/seed-optional-stderr.txt\n' \
        "$status" "$EVIDENCE_DIR" "$EVIDENCE_DIR" >&2
      return "$status"
    }
  if [[ "$SMOKE_SCOPE" == core ]]; then
    local fixture_database
    fixture_database="$(sudo sed -n 's/^DB_NAME=//p' "$CONFIG_ROOT/app.env")"
    [[ "$fixture_database" =~ ^[a-zA-Z0-9_]+$ ]] || fail 'invalid fixture database name'
    sqlserver_query kravhantering-sqlserver "USE [$fixture_database];
      INSERT INTO requirement_responsibility_people
        (hsa_id, given_name, surname, created_at, updated_at)
        VALUES ('SE5560000001-areaowner1', 'Olle', 'AreaOwner', SYSUTCDATETIME(), SYSUTCDATETIME());
      INSERT INTO requirement_areas
        (prefix, name, owner_hsa_id, created_at, updated_at)
        VALUES ('AUTHZ', 'Assembly author fixture', 'SE5560000001-areaowner1', SYSUTCDATETIME(), SYSUTCDATETIME());"
  fi
  if [[ "$SMOKE_SCOPE" == release ]]; then
    local database_network
    database_network="$(as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
      print-network --topology single-node --purpose database)"
    as_service podman run --rm --pull=never --network "$database_network" \
      --env-file "$CONFIG_ROOT/db-job.env" \
      --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro" \
      "$DEMO_SEED_IMAGE_REF"
    service_systemctl start kravhantering-ci-hsa.target
  fi
  service_systemctl enable kravhantering-single-node.target
  service_systemctl start kravhantering-single-node.target || \
    report_target_failure 'single-node target failed to start'
  # Rollback stops the topology; allow first-boot database initialization to finish.
  wait_for_url https://kravhantering.test/api/health \
    'initial application process health'
  wait_for_url https://kravhantering.test/api/ready \
    'initial full-stack readiness'
  if [[ "$SMOKE_SCOPE" == core ]]; then
    verify_containment
    return
  fi
  local cleanup_database
  cleanup_database="$(sudo sed -n 's/^DB_NAME=//p' "$CONFIG_ROOT/app.env")"
  configure_cleanup_login
  grant_cleanup_permissions "$cleanup_database"
  # Validate the exact cleanup image before installing its independent host service.
  printf 'TRANSIENT_CLEANUP_IMAGE_REF=%s\n' "$DB_JOB_IMAGE_REF" | sudo tee "$CONFIG_ROOT/cleanup-release.env" >/dev/null
  sudo chown root:"$SERVICE_USER" "$CONFIG_ROOT/cleanup-release.env"
  sudo chmod 0640 "$CONFIG_ROOT/cleanup-release.env"
  local cleanup_evidence="$SERVICE_HOME/cleanup-schema-evidence.json"
  local cleanup_image_id target_command target_env="$SERVICE_HOME/cleanup-target.env"
  cleanup_image_id="$(jq -er '.services[] | select(.name == "db-job") | .imageId' "$INSTALL_ROOT/current/container-stack.lock.json")"
  for target_command in bootstrap migrate; do
    as_service podman run --rm --pull=never --network "$database_network" \
      --env-file "$CONFIG_ROOT/db-job.env" --env DB_NAME=cleanup_compat_target \
      --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro" \
      "$cleanup_image_id" "$target_command" >/dev/null
  done
  sudo awk '{ if ($0 ~ /^DB_NAME=/) print "DB_NAME=cleanup_compat_target"; else print }' \
      "$CONFIG_ROOT/cleanup.env" | as_service tee "$target_env" >/dev/null
  as_service chmod 0600 "$target_env"
  grant_cleanup_permissions cleanup_compat_target
  cleanup_fixture_sql cleanup_compat_target seed
  as_service "$INSTALL_ROOT/current/bin/kravhantering-cleanup-evidence.sh" \
      "$INSTALL_ROOT/current" "$CONFIG_ROOT/cleanup-release.env" \
      "$target_env" single-node "$cleanup_evidence"
  cleanup_fixture_sql cleanup_compat_target verify
  sudo cat "$cleanup_evidence" | jq -s '.' > "$EVIDENCE_DIR/cleanup-schema-evidence.json"
  mkdir -p "$EVIDENCE_DIR/cleanup-release"
  cp "$INSTALL_ROOT/current/DEPLOYMENT-MANIFEST.json" "$INSTALL_ROOT/current/container-stack.lock.json" "$EVIDENCE_DIR/cleanup-release/"
  local source_database source_env source_evidence source_bundle source_job_ref source_job_id source_command
  local source_work="$SERVICE_HOME/cleanup-source-verification"
  as_service mkdir -p "$source_work"
  as_service chmod 0700 "$source_work"
  source_database="cleanup_compat_source"
  source_bundle="$(jq -er '.bundle' "$EVIDENCE_DIR/cleanup-source-selection.json")"
  source_job_ref="$(jq -er '.images.dbJob' "$source_bundle/DEPLOYMENT-MANIFEST.json")"
  source_job_id="$(jq -er '.imageIds.dbJob' "$source_bundle/DEPLOYMENT-MANIFEST.json")"
  as_service podman pull "$source_job_ref" >/dev/null
  local observed_source_id
  observed_source_id="$(as_service podman image inspect "$source_job_ref" --format '{{.Id}}')"
  [[ "sha256:${observed_source_id#sha256:}" == "$source_job_id" ]] || fail 'source database-job image identity mismatch'
  for source_command in bootstrap migrate; do
    as_service podman run --rm --pull=never --network "$database_network" \
      --env-file "$CONFIG_ROOT/db-job.env" --env DB_NAME="$source_database" \
      --volume "$CONFIG_ROOT/tls/ca.crt:/run/kravhantering/sqlserver-ca.crt:ro" \
      "$source_job_id" "$source_command" >/dev/null
  done
  source_env="$source_work/runtime.env"
  source_evidence="$source_work/evidence.json"
  sudo awk -v database="$source_database" '{ if ($0 ~ /^DB_NAME=/) print "DB_NAME=" database; else print }' \
    "$CONFIG_ROOT/cleanup.env" | as_service tee "$source_env" >/dev/null
  as_service chmod 0600 "$source_env"
  grant_cleanup_permissions "$source_database"
  cleanup_fixture_sql "$source_database" seed
  as_service "$INSTALL_ROOT/current/bin/kravhantering-cleanup-evidence.sh" \
    "$INSTALL_ROOT/current" "$CONFIG_ROOT/cleanup-release.env" \
    "$source_env" single-node "$source_evidence"
  cleanup_fixture_sql "$source_database" verify
  sudo cat "$source_evidence" > "$EVIDENCE_DIR/cleanup-source-evidence.json"
  jq -s '.' "$EVIDENCE_DIR/cleanup-source.json" > "$EVIDENCE_DIR/cleanup-source-release-locks.json"
  jq -s '.[0] + .[1:] | group_by(.schemaVersion) | map(if (unique | length) != 1 then error("conflicting cleanup evidence") else .[0] end)' "$EVIDENCE_DIR/cleanup-schema-evidence.json" \
    "$EVIDENCE_DIR/cleanup-source-evidence.json" > "$EVIDENCE_DIR/cleanup-matrix-evidence.json"
  node scripts/release/cleanup-compatibility.mjs seal \
    "$EVIDENCE_DIR/cleanup-release" "$EVIDENCE_DIR/cleanup-matrix-evidence.json" \
    "$EVIDENCE_DIR/cleanup-source-release-locks.json"
  cp "$EVIDENCE_DIR/cleanup-release/cleanup-compatibility.json" "$EVIDENCE_DIR/cleanup-compatibility.json"
  sudo install -o "$SERVICE_USER" -g "$SERVICE_USER" -m 0644 \
    "$EVIDENCE_DIR/cleanup-compatibility.json" "$INSTALL_ROOT/current/cleanup-compatibility.json"
  as_service "$INSTALL_ROOT/current/bin/kravhantering-cleanup.sh" install --topology single-node
  as_service "$SERVICE_HOME/.local/share/kravhantering/cleanup/current/manager.sh" resume
  verify_cleanup_rollback_schedule
  wait_for_url https://kravhantering.test/api/health \
    'application process health after cleanup rollback'
  wait_for_url https://kravhantering.test/api/ready \
    'full-stack readiness after cleanup rollback'
  bash .devcontainer/trust-container-ca.sh
  verify_hsa_runtime_isolation
  verify_hsa_mtls_rotation_and_rollback
  verify_containment
  service_systemctl restart kravhantering-app-runtime.service
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after app-runtime restart'
  service_systemctl restart kravhantering-sqlserver.service
  database_job wait
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after SQL Server restart'
  service_systemctl restart kravhantering-single-node.target
  wait_for_url \
    https://kravhantering.test/auth/realms/kravhantering-production/.well-known/openid-configuration \
    'Keycloak discovery after full-stack restart'
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after full-stack restart'
  as_service "$SERVICE_HOME/.local/share/kravhantering/cleanup/current/manager.sh" pause
  verify_sqlserver_identity_upgrade
  service_systemctl stop kravhantering-single-node.target
  if service_systemctl is-active --quiet kravhantering-single-node.target; then
    fail 'single-node target remained active after stop'
  fi
  service_systemctl start kravhantering-single-node.target
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after target stop/start cycle'
  database_job migrate >"$EVIDENCE_DIR/migration-after-reinstall.json"
  database_job migration-status \
    >"$EVIDENCE_DIR/migration-status-after-reinstall.json"
  grant_cleanup_permissions "$cleanup_database"
  as_service "$SERVICE_HOME/.local/share/kravhantering/cleanup/current/manager.sh" resume
  rotate_sqlserver_certificate
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after SQL Server certificate rotation'
  verify_sqlserver_certificate_recovery
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after SQL Server certificate recovery'
  verify_backup_recovery
  verify_keycloak_browser_login bundled
  enable_hardened_keycloak_profile
  verify_hardened_keycloak_ingress
  verify_keycloak_browser_login hardened-bundled
  restart_hsa_mtls_endpoints
  wait_for_url https://kravhantering.test/api/ready \
    'application readiness after reconciling HSA support services'
  verify_hsa_correlated_lookup
  printf '%s\n' \
    'app-runtime-restart=passed' \
    'sqlserver-restart-and-persistence=passed' \
    'keycloak-restart-and-persistence=passed' \
    'containment-upgrade-reinstall=passed' \
    'sqlserver-certificate-negative-verification=passed' \
    'sqlserver-certificate-rotation=passed' \
    'sqlserver-certificate-recovery=passed' \
    'sqlserver-legacy-to-verified-tls-upgrade=passed' \
    'post-reinstall-migration=passed' \
    'target-stop-start=passed' \
    'transient-cleanup-schedule-and-manual-run=passed' \
    'keycloak-hardened-profile-transition=passed' \
    'hsa-support-services-reconciled=passed' \
    >"$EVIDENCE_DIR/lifecycle.txt"
}

evidence() {
  mkdir -p "$EVIDENCE_DIR"
  for file in DEPLOYMENT-MANIFEST.json container-stack.lock.json \
    release-metadata.json; do
    if [[ -f "$INSTALL_ROOT/current/$file" ]]; then
      cp "$INSTALL_ROOT/current/$file" "$EVIDENCE_DIR/$file"
    fi
  done
  service_systemctl status kravhantering-single-node.target --no-pager \
    >"$EVIDENCE_DIR/systemd-status.txt" 2>&1 || true
  service_systemctl status kravhantering-host-cleanup.timer --no-pager \
    >>"$EVIDENCE_DIR/systemd-status.txt" 2>&1 || true
  service_systemctl list-units 'kravhantering-*' --all --no-pager \
    >"$EVIDENCE_DIR/systemd-units.txt" 2>&1 || true
  as_service podman ps --all --format json \
    >"$EVIDENCE_DIR/podman-ps.json" 2>&1 || true
  as_service podman network ls --format json \
    >"$EVIDENCE_DIR/podman-networks.json" 2>&1 || true
  as_service podman volume ls --format json \
    >"$EVIDENCE_DIR/podman-volumes.json" 2>&1 || true
  local network purpose
  for purpose in edge identity database egress; do
    network="$(as_service "$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh" \
      print-network --topology single-node --purpose "$purpose" 2>/dev/null)" || \
      continue
    as_service podman network inspect "$network" \
      >"$EVIDENCE_DIR/network-${purpose}.json" 2>&1 || true
  done
  as_service find "$SERVICE_HOME/.config/containers/systemd" \
    -maxdepth 1 -type f -name 'kravhantering-*' -print -exec sed -n '1,240p' {} \; \
    >"$EVIDENCE_DIR/generated-quadlet-units.txt" 2>&1 || true
  as_service find "$SERVICE_HOME/.config/systemd/user" \
    -maxdepth 1 -type f -name 'kravhantering-*' -print -exec sed -n '1,240p' {} \; \
    >"$EVIDENCE_DIR/generated-systemd-units.txt" 2>&1 || true
  for name in kravhantering-app-runtime kravhantering-keycloak \
    kravhantering-nginx kravhantering-sqlserver; do
    as_service podman inspect "$name" 2>/dev/null |
      jq '.[0] | del(.Config.Env)' \
        >"$EVIDENCE_DIR/${name}-inspect.redacted.json" || true
  done
  service_systemctl show kravhantering-app-runtime.service \
    >"$EVIDENCE_DIR/app-runtime-systemd.txt" 2>&1 || true
  service_systemctl show kravhantering-nginx.service \
    >"$EVIDENCE_DIR/nginx-systemd.txt" 2>&1 || true
  service_systemctl show kravhantering-keycloak.service \
    >"$EVIDENCE_DIR/keycloak-systemd.txt" 2>&1 || true
  service_systemctl show kravhantering-sqlserver.service \
    >"$EVIDENCE_DIR/sqlserver-systemd.txt" 2>&1 || true
  collect_redacted_journal || true
}

redact_configured_secrets() {
  node --input-type=module -e '
      import { redactSensitiveText } from "./scripts/containers/collect-status.mjs"
      let value = ""
      for await (const chunk of process.stdin) value += chunk
      const separator = value.indexOf("\0")
      if (separator < 0) throw new Error("journal secret separator is missing")
      const config = value.slice(0, separator)
      let journal = redactSensitiveText(value.slice(separator + 1))
      for (const line of config.split("\n")) {
        const delimiter = line.indexOf("=")
        if (delimiter < 1) continue
        const key = line.slice(0, delimiter)
        const secret = line.slice(delimiter + 1)
        if (!/(PASSWORD|SECRET|TOKEN)/u.test(key) || secret.length === 0) continue
        journal = journal.split(secret).join("[redacted]")
      }
      process.stdout.write(journal)
    '
}

collect_redacted_journal() {
  {
    as_service cat "$CONFIG_ROOT/keycloak.env" "$CONFIG_ROOT/sqlserver.env"
    if as_service test -f "$CONFIG_ROOT/cleanup.env"; then
      as_service cat "$CONFIG_ROOT/cleanup.env"
    fi
    printf '\0'
    as_service journalctl --user -u 'kravhantering-*' --since=-30min \
      --all --no-pager 2>&1
  } | redact_configured_secrets >"$EVIDENCE_DIR/journal.redacted.txt"
}

verify_secret_safe_journal() {
  local env_file key line value
  collect_redacted_journal
  for env_file in "$CONFIG_ROOT/keycloak.env" "$CONFIG_ROOT/sqlserver.env" "$CONFIG_ROOT/cleanup.env"; do
    if [[ "$env_file" == "$CONFIG_ROOT/cleanup.env" ]] && ! as_service test -f "$env_file"; then
      continue
    fi
    while IFS= read -r line || [[ -n "$line" ]]; do
      [[ "$line" == *=* ]] || continue
      key="${line%%=*}"
      value="${line#*=}"
      [[ "$key" =~ (PASSWORD|SECRET|TOKEN) && -n "$value" ]] || continue
      if grep -Fq -- "$value" "$EVIDENCE_DIR/journal.redacted.txt"; then
        fail "redacted journal evidence exposes configured value: $key"
      fi
    done < <(as_service cat "$env_file")
  done
  printf '%s\n' \
    'sqlserver-configured-secrets-absent=passed' \
    'keycloak-configured-secrets-absent=passed' \
    >"$EVIDENCE_DIR/journal-secret-check.txt"
}

verify_normal_service_state() {
  local service="$1" control_group cgroup_root
  [[ "$(service_systemctl show "$service" \
    --property=NRestarts --value)" == 0 ]] || \
    fail "$service restarted during normal or maximum-concurrency smoke"
  control_group="$(service_systemctl show "$service" \
    --property=ControlGroup --value)"
  cgroup_root="/sys/fs/cgroup${control_group}"
  grep -Eq '^oom_kill 0$' "$cgroup_root/memory.events" || \
    fail "$service recorded a cgroup OOM kill during normal smoke"
  {
    printf '## %s memory.events\n' "$service"
    cat "$cgroup_root/memory.events"
    printf '## %s cpu.stat\n' "$service"
    cat "$cgroup_root/cpu.stat"
  } >>"$EVIDENCE_DIR/normal-load-cgroup-state.txt"
}

boundaries() {
  local app_runtime_image_id
  : >"$EVIDENCE_DIR/normal-load-cgroup-state.txt"
  verify_normal_service_state kravhantering-app-runtime.service
  verify_normal_service_state kravhantering-keycloak.service
  verify_normal_service_state kravhantering-nginx.service
  verify_normal_service_state kravhantering-sqlserver.service
  if as_service podman exec kravhantering-app-runtime sh -c \
    'dd if=/dev/zero of=/run/kravhantering/export/must-not-fit bs=1M count=1100 status=none'; then
    as_service podman exec kravhantering-app-runtime \
      rm -f /run/kravhantering/export/must-not-fit
    fail 'application export tmpfs accepted data beyond its configured limit'
  fi
  as_service podman exec kravhantering-app-runtime \
    rm -f /run/kravhantering/export/must-not-fit

  app_runtime_image_id="$(as_service podman container inspect \
    --format '{{.Image}}' kravhantering-app-runtime)" || \
    fail 'could not resolve the running application image ID'
  [[ -n "$app_runtime_image_id" ]] || \
    fail 'running application image ID is empty'
  as_service podman image exists "$app_runtime_image_id" || \
    fail 'running application image is not available in local storage'

  if as_service podman run --pull=never --rm --network none --memory 48m \
    --memory-swap 48m "$app_runtime_image_id" \
    node -e 'Buffer.alloc(256 * 1024 * 1024).fill(1)'; then
    fail 'disposable memory boundary did not terminate an over-limit process'
  fi
  if as_service podman run --pull=never --rm --network none --pids-limit 8 \
    "$app_runtime_image_id" node -e '
      const { spawn } = require("node:child_process")
      const children = []
      let denied = false
      for (let i = 0; i < 32; i += 1) {
        const child = spawn("sleep", ["5"])
        child.once("error", () => { denied = true })
        children.push(child)
      }
      setTimeout(() => {
        for (const child of children) child.kill()
        process.exit(denied ? 23 : 0)
      }, 500)
    '; then
    fail 'disposable PID boundary allowed every requested process'
  fi
  printf '%s\n' \
    'memory-limit-violation=passed' \
    'pid-limit-violation=passed' \
    'tmpfs-limit-violation=passed' \
    >"$EVIDENCE_DIR/resource-boundaries.txt"
}

verify() {
  bash .devcontainer/trust-container-ca.sh
  if [[ "$SMOKE_SCOPE" == core ]]; then
    CI=true npm run test:release-smoke -- --grep 'proves HTTPS, auth, SQL Server reads and writes, assets, and build metadata' --retries=0
    return
  fi
  CI=true npm run test:release-smoke
  boundaries
  verify_secret_safe_journal
  printf '%s\n' \
    'post-containment-upgrade-authentication=passed' \
    'post-containment-upgrade-database-read-write=passed' \
    >"$EVIDENCE_DIR/upgrade.txt"
}

down() {
  local helper="$INSTALL_ROOT/current/bin/kravhantering-quadlet.sh"
  local network purpose uid user_search_path volume volume_status
  if sudo test -L "$SERVICE_HOME/.local/share/kravhantering/cleanup/current"; then
    as_service "$SERVICE_HOME/.local/share/kravhantering/cleanup/current/manager.sh" uninstall
  fi

  cleanup_hsa_app_pki
  id "$SERVICE_USER" >/dev/null 2>&1 || return 0
  mkdir -p "$EVIDENCE_DIR"
  service_systemctl disable --now kravhantering-single-node.target || true
  service_systemctl stop kravhantering-ci-hsa.target || true
  if [[ -x "$helper" ]]; then
    if as_service "$helper" remove --topology "$TOPOLOGY" \
      >"$EVIDENCE_DIR/removal.txt" 2>&1; then
      printf '%s\n' 'quadlet-helper-removal=passed' >>"$EVIDENCE_DIR/removal.txt"
    else
      printf '%s\n' 'quadlet-helper-removal=failed' >>"$EVIDENCE_DIR/removal.txt"
    fi
  else
    printf '%s\n' 'quadlet-helper-removal=skipped-helper-missing' \
      >"$EVIDENCE_DIR/removal.txt"
  fi
  for volume in kravhantering-sqlserver-data kravhantering-keycloak-data; do
    volume_status=failed
    if as_service podman volume exists "$volume"; then
      volume_status=passed
    fi
    printf 'named-volume-%s-survived-helper-removal=%s\n' \
      "$volume" "$volume_status" >>"$EVIDENCE_DIR/removal.txt"
  done
  as_service find "$SERVICE_HOME/.config/containers/systemd" \
    -maxdepth 1 -type f -name 'kravhantering-ci-*' -delete || true
  as_service find "$SERVICE_HOME/.config/systemd/user" \
    -maxdepth 1 -type f -name 'kravhantering-ci-*' -delete || true
  uid="$(service_uid)"
  user_search_path="/etc/containers/systemd/users/$uid"
  if [[ -L "$user_search_path" ]] &&
    [[ "$(readlink "$user_search_path")" == \
      "$SERVICE_HOME/.config/containers/systemd" ]]; then
    sudo unlink "$user_search_path"
  fi
  service_systemctl daemon-reload || true
  as_service podman rm --all --force || true
  as_service podman volume rm kravhantering-ci-hsa-mtls-state \
    kravhantering-ci-hsa-mtls-kong kravhantering-ci-hsa-mtls-adapter \
    kravhantering-ci-hsa-mtls-mock \
    kravhantering-sqlserver-data kravhantering-keycloak-data || true
  for purpose in edge identity database egress; do
    network="$(as_service "$helper" \
      print-network --topology single-node --purpose "$purpose" 2>/dev/null)" || \
      continue
    as_service podman network rm "$network" || true
  done
}

main() {
  local command="${1-}"
  case "$command" in
    up)
      [[ "${2-}" == --archive && -n "${3-}" ]] || \
        fail 'usage: production-smoke.sh up --archive <path>'
      up "$3"
      ;;
    verify) verify ;;
    boundaries) boundaries ;;
    evidence) evidence ;;
    down) down ;;
    *) fail 'expected up, verify, boundaries, evidence, or down' ;;
  esac
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  trap cleanup_config_temp EXIT
  main "$@"
fi
