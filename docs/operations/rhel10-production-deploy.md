# RHEL 10 Production Deployment From Release Artifacts

<!-- cSpell:words coreutils datawriter firewalld fullchain nameserver privkey -->
<!-- cSpell:words ipv4 resolv -->

This guide describes how to install and operate Kravhantering on a clean
Red Hat Enterprise Linux 10 host from released artifacts only. The target host
does not need a repository clone, development dependencies, GitHub Actions
checkout, Playwright assets, or source-tree helper scripts.

This enterprise production topology is an app node that runs nginx and
`app-runtime` as rootless Podman Quadlet services. SQL Server and the IdP are
external services.

Apply the shared containment defaults, validated override ranges, network
ownership, and host preflight in
[Production Quadlet Containment](production-quadlet-containment.md).

For the self-contained single-node topology where SQL Server and Keycloak run
on the same RHEL host, use
[rhel10-production-single-node-self-contained-deploy.md](./rhel10-production-single-node-self-contained-deploy.md).
For upgrades and rollback, use
[rhel10-production-upgrade.md](./rhel10-production-upgrade.md).
To uninstall a first install of this topology, use
[rhel10-production-uninstall.md](./rhel10-production-uninstall.md).

>[!WARNING]
>The self-contained single-node topology keeps an easy bundled Keycloak
>profile for explicit demo/test use with `prodlike` or `staging` in `app.env`.
>Single-node preflight requires an explicit profile in `release.env` and
>`KRAVHANTERING_DEPLOYMENT_ENVIRONMENT` in `app.env`; it rejects `bundled`
>with `production` before writing units.
>Production single-node deployments must choose an external OIDC provider or
>explicitly select and verify the
>[production-hardened bundled Keycloak appendix](./rhel10-production-single-node-self-contained-deploy.md#appendix-c-production-hardened-bundled-keycloak).

<!-- Separate consecutive GitHub alerts for markdownlint MD028. -->

>[!IMPORTANT]
>For disconnected deployment, first follow
>[rhel10-production-disconnected.md](./rhel10-production-disconnected.md). The
>disconnected guide prepares the transferable bundle, imports the release
>directory and images on the disconnected app node, and tells you where to
>resume these regular deployment steps.

<!-- markdownlint-disable MD013 -->
![Kravhantering Infographic Production Access and Service Flow](../images/infographic-production-access-and-service-flow.png)
<!-- markdownlint-enable MD013 -->

Retain each migration attempt in its own evidence directory, including failed
attempts. Read the versioned [migration result contract](../../containers/db-job/README.md#migration-results)
and publish its stderr summary with a link to the retained JSON detail through
the company pipeline. Expected optional omissions keep success status but do
not retry automatically. A later no-op must not replace earlier evidence.
Permission failure can occur after migrations commit; use the reported phases
and the tested recovery boundary below, not an assumed deployment rollback.

## Release Inputs

The internal release repository must provide these files from the same release:

- `kravhantering-production-deploy-<version>.tar.gz`
- `kravhantering-production-deploy-<version>.tar.gz.sha256`
- `kravhantering-production-deploy-<version>.tar.gz.sigstore.json`
- `kravhantering-production-deploy-<version>.tar.gz.trusted-root.jsonl`
- `container-stack.lock.json`
- `public/build.json`
- `release-metadata.json`
- SBOM files for `app-runtime` and `db-job`

The site must provide approved runtime image refs for:

- `app-runtime`
- `db-job`
- nginx

Use tag-style `image:tag` values by default, pointing at public upstream
registries or an internal registry mirror. Each configured ref must resolve to
the locked `imageId` in `container-stack.lock.json` when inspected with Podman.
For third-party images, prefer release-specific internal mirror tags instead
of moving public tags such as `stable-alpine`. The helper also accepts
`image:tag@sha256:digest` when a site explicitly requires pull-time digest
pinning. The lock file, not the tag text, is the source of truth;
`bin/kravhantering-images.sh verify` fails if a ref now resolves to another
image ID.

## Configuration BoM

Before editing templates, record these site values. The table separates values
that must be planned from defaults or derived values that usually only need
verification.

<!-- markdownlint-disable MD013 -->
| Name | Applies to | Default / derived value | Plan or record when |
| --- | --- | --- | --- |
| `VERSION` | Release artifact names | No default | Always record the release version to install, for example `1.2.3`. |
| `APP_HOST` | App URLs, IdP redirect/logout settings, IdP web origins, TLS certificate SANs and smoke checks | No default | Always record the public DNS name without `https://`, for example `kravhantering.example.internal`. |
| `NEXT_PUBLIC_SITE_URL` | `NEXT_PUBLIC_SITE_URL` in `app.env` | `https://<APP_HOST>` | Verify after choosing `APP_HOST`; plan only if the public URL cannot use the normal scheme and host. |
| `KRAVHANTERING_EXPORT_TEMP_DIR` | Optional absolute spool root in `app.env` | Unset/blank (OS temporary directory) | Set only when generated CSV/PDF files need a dedicated filesystem. Use an existing private directory that grants only the non-root operating-system account running Node.js read/write/search access (for example, app-owned mode `0700`). Whether set or unset, verify the directory from inside `app-runtime` and size it for configured CSV/PDF concurrency times maximum file sizes plus headroom. When unset or blank, this verification of the container operating-system temporary directory is mandatory. |
| `HSA_PERSON_LOOKUP_URL` | `HSA_PERSON_LOOKUP_URL` in `app.env` | Unset | Leave unset to keep live lookup unavailable. Set only with the complete strict mTLS tuple for an approved external integration-platform REST facade. |
| `HSA_PERSON_LOOKUP_TIMEOUT_MS` | `HSA_PERSON_LOOKUP_TIMEOUT_MS` in `app.env` | `5000` | Plan only if the HSA integration path needs another timeout. |
| `HSA_PERSON_LOOKUP_CLIENT_CERT_PATH`, `HSA_PERSON_LOOKUP_CLIENT_KEY_PATH` | Mandatory client identity when lookup is enabled | Blank | Set both to absolute paths on deployment-owned read-only mounts. The certificate must be valid only for this client role. |
| `HSA_PERSON_LOOKUP_CA_PATH`, `HSA_PERSON_LOOKUP_TLS_SERVER_NAME` | Mandatory private trust root and exact server identity when lookup is enabled | Blank | Set both. The CA file must contain the single current private CA and the server name must match the approved DNS identity. |
| `HSA_PERSON_LOOKUP_OAUTH_TOKEN_URL`, `HSA_PERSON_LOOKUP_OAUTH_ISSUER_URL`, `HSA_PERSON_LOOKUP_OAUTH_CLIENT_ID`, `HSA_PERSON_LOOKUP_OAUTH_CLIENT_SECRET`, `HSA_PERSON_LOOKUP_OAUTH_SCOPE`, `HSA_PERSON_LOOKUP_OAUTH_AUDIENCE` | Optional OAuth2 client credentials values in `app.env` | Blank | Set client id, client secret and either token URL or issuer URL when the approved external integration platform requires OAuth2. Add scope or audience only when the token endpoint requires them. |
| `NGINX_RESOLVER` | `NGINX_RESOLVER` in `release.env` | `10.89.0.1` | Verify from the actual Quadlet network. It can change when the internal network is recreated or assigned another subnet. |
| `NGINX_READINESS_PROBE_CONFIG_FILE` | Every topology in `release.env` | `/etc/kravhantering/nginx-readiness-probes.conf` | Required before rendering. Record the exact IPv4 and IPv6 monitoring source CIDRs; see the [readiness probe boundary](./readiness-probe-boundary.md). |
| `NGINX_TRUSTED_PROXY_CONFIG_FILE` | `app-node-http` in `release.env` | `/etc/kravhantering/nginx-trusted-proxies.conf` | Required for load-balanced ingress. Record the exact load-balancer and proxy CIDRs before installing the topology. |
| `SQLSERVER_HOST` | `DB_HOST` in `app.env` and `db-job.env` | No default | Always obtain the external SQL Server host from the DBA. |
| `DB_PORT` | `DB_PORT` in `app.env` and `db-job.env` | `1433` | Plan only if the DBA provides another SQL Server port. |
| `DB_NAME` | `DB_NAME` in `app.env` and `db-job.env` | `kravhantering` | Plan only if the DBA provisions a different database name. |
| `APP_DB_USER` | `DB_USER` in `app.env` | `kravhantering_app` | Plan only if the DBA provisions a different app runtime login/user. |
| `APP_DB_PASSWORD` | `DB_PASSWORD` in `app.env` | No default | Always obtain or generate a unique app runtime SQL Server password. If the deployment operator generates it, use the SQL Server password fallback in [Generate Unique Secrets](#generate-unique-secrets). |
| `DB_JOB_USER` | `DB_USER` in `db-job.env` | `kravhantering_job` | Plan only if the DBA provisions a different migration/seed login/user. |
| `DB_JOB_PASSWORD` | `DB_PASSWORD` in `db-job.env` | No default | Always obtain or generate a unique db-job SQL Server password. Must differ from `APP_DB_PASSWORD`. If the deployment operator generates it, use the SQL Server password fallback in [Generate Unique Secrets](#generate-unique-secrets). |
| `DB_PASSWORD` | `app.env` and `db-job.env` | Maps to `APP_DB_PASSWORD` in `app.env` and `DB_JOB_PASSWORD` in `db-job.env` | No separate value to plan; verify each file receives the correct password. |
| `DB_ENCRYPT` | `DB_ENCRYPT` in `app.env` and `db-job.env` | `true` | Plan only if the DBA-approved production SQL Server contract explicitly differs. |
| `DB_TRUST_SERVER_CERTIFICATE` | `DB_TRUST_SERVER_CERTIFICATE` in `app.env` and `db-job.env` | `false` | Plan only if the site has an approved exception to trust the presented SQL Server certificate directly. |
| `DB_CONNECTION_TIMEOUT_MS` | `DB_CONNECTION_TIMEOUT_MS` in `db-job.env` | `15000` | Plan only if the external database or network path needs a different connection timeout. |
| `DB_REQUEST_TIMEOUT_MS` | `DB_REQUEST_TIMEOUT_MS` in `db-job.env` | `30000` | Plan only if migrations or required seed need a different SQL statement timeout. |
| `OIDC_ISSUER_URL` | `AUTH_OIDC_ISSUER_URL` in `app.env` | No default | Always obtain the external IdP issuer URL. |
| `OIDC_CLIENT_ID` | `AUTH_OIDC_CLIENT_ID` in `app.env` | `kravhantering-app` | Plan only if the IdP client id differs. |
| `OIDC_CLIENT_SECRET` | `AUTH_OIDC_CLIENT_SECRET` in `app.env` | No default | Always obtain or generate the external IdP confidential client secret. If the IdP does not generate one, use the opaque-secret fallback in [Generate Unique Secrets](#generate-unique-secrets). |
| `AUTH_OIDC_REDIRECT_URI` | `AUTH_OIDC_REDIRECT_URI` in `app.env` and IdP redirect settings | `https://<APP_HOST>/api/auth/callback` | Verify after choosing `APP_HOST`; plan only if the IdP registration must differ. |
| `AUTH_OIDC_POST_LOGOUT_REDIRECT_URI` | `AUTH_OIDC_POST_LOGOUT_REDIRECT_URI` in `app.env` and IdP logout settings | `https://<APP_HOST>/` | Verify after choosing `APP_HOST`; plan only if the IdP registration must differ. |
| `AUTH_OIDC_ROLES_CLAIM` | `AUTH_OIDC_ROLES_CLAIM` in `app.env` | `roles` | Plan only if the IdP emits application roles in another claim. |
| `AUTH_OIDC_SCOPES` | `AUTH_OIDC_SCOPES` in `app.env` | `openid profile email` | Plan only if the IdP needs additional scopes to release required claims. |
| `AUTH_OIDC_API_AUDIENCE` | `AUTH_OIDC_API_AUDIENCE` in `app.env` | `kravhantering-app` | Plan only if the IdP audience differs from the client id. |
| `AUTH_SESSION_COOKIE_NAME` | `AUTH_SESSION_COOKIE_NAME` in `app.env` | `__Host-kravhantering_session` | Plan only if this host serves another deployment on the same browser cookie scope. |
| `SESSION_COOKIE_PASSWORD` | `AUTH_SESSION_COOKIE_PASSWORD` in `app.env` | No default | Always generate with the opaque-secret fallback in [Generate Unique Secrets](#generate-unique-secrets). |
| `AUTH_SESSION_TTL_SECONDS` | `AUTH_SESSION_TTL_SECONDS` in `app.env` | `28800` | Plan only if another absolute browser-session lifetime is approved. |
| `MCP_CLIENT_ID` | `MCP_CLIENT_ID` in `app.env` | Empty | Set to the approved service-client id to enable MCP; leave empty to keep `/api/mcp` disabled. |
| `AUTH_MCP_REQUIRED_SCOPES` | `AUTH_MCP_REQUIRED_SCOPES` in `app.env` | No default | Required when MCP is enabled; use `kravhantering:mcp` unless the approved IdP contract differs. |
| `AUTH_MCP_ROLES_CLAIM` | `AUTH_MCP_ROLES_CLAIM` in `app.env` | `roles` | Plan only if the approved MCP role mapper emits another claim. |
| `AUTH_MCP_TOKEN_MAX_AGE_SECONDS` | `AUTH_MCP_TOKEN_MAX_AGE_SECONDS` in `app.env` | `300` | Integer from `60` through `900`; keep aligned with the service client's declared token lifetime. |
| `AI_REQUIREMENT_GENERATION_DISABLED` | Global AI release guard in `app.env` | `1` | Keep at `1` during install, restore, and verification. Set to `0` only after the environment's content-free AI deployment evidence passes the bundled gate. |
| `AI_STAGING_LIVE_PROBE_ENABLED` | Server-side staging live-probe opt-in in `app.env` | `0` | Keep at `0` in production. A staging operator may set `1` only for the bounded synthetic probe while the global AI guard remains active. |
| `KRAVHANTERING_DEPLOYMENT_ENVIRONMENT`, `KRAVHANTERING_DEPLOYMENT_ENVIRONMENT_ID` | Server-proven deployment identity in `app.env` | `production`, `production-primary` | Keep production identified as `production`; replace the opaque environment ID with the stable site value. A staging-live probe requires a distinct server value of `staging` and the exact expected ID. |
| `AI_PROVIDER_SECRET_KEYRING_FILE` | External root keyring mounted into `app-runtime` | `/run/secrets/kravhantering/ai-provider-secret-keyring.json` | Required before enabling connection-managed AI. Provision all referenced 256-bit key versions through the approved secret manager; see [AI Connections Operations](./ai-connections.md#external-root-keyring). |
| AI connection trust maps | `AI_CONNECTION_EGRESS_POLICIES_JSON`, `AI_CONNECTION_DATA_POLICIES_JSON`, and `AI_CONNECTION_TLS_POLICIES_JSON` in `app.env` | Empty maps | Replace with reviewed deployment-owned policy maps before verifying or activating an AI connection. Follow the [step-by-step policy guide](./ai-connection-deployment-policies.md) and keep network enforcement aligned with its egress map. |
<!-- markdownlint-enable MD013 -->

For the full HSA person lookup transport and authentication contract, see
[HSA person lookup integration](../integrations/hsa-person-lookup-integration.md).

### Generate Unique Secrets

Use the site's approved secret manager or password generator whenever possible.
Generate one value per secret and store each value in the deployment secret
store before editing `/etc/kravhantering`.

For OIDC client secrets, session-cookie passwords and optional MCP client
secrets, a good command-line fallback is:

```bash
openssl rand -base64 48
```

Run the command separately for each secret. Do not reuse one generated value
for unrelated settings.

For SQL Server login passwords, use the DBA-approved password generator and
the site's SQL Server password policy. If the operator must generate one on the
host, this fallback creates a 32-character password with uppercase, lowercase,
digit and symbol characters:

```bash
printf 'S1q!%s\n' "$(openssl rand -hex 14)"
```

Regenerate the SQL password if it contains the login name or does not satisfy
the site password policy.

## Prepare RHEL 10 Host

Install the host as a minimal RHEL 10 server. Recommended baseline:

- 4 vCPU and 8 GiB RAM for an app node
- separate XFS-backed storage for container data and backups
- registered RHEL repositories
- outbound access to the internal release repository and internal registry
- inbound access only from the load balancer, admin network and approved
  monitoring systems

Install runtime packages as an administrator:

```bash
sudo dnf install -y podman crun tar gzip coreutils jq
podman --version
podman info --format '{{.Host.CgroupsVersion}}'
podman info --format '{{.Host.OCIRuntime.Name}}'
```

The reported cgroup version must be `v2`, and every app host must report `crun`
as the OCI runtime. Rootless `app-runtime` uses supplementary-group
preservation to read the `0640` provider-secret keyring; TLS nodes also use it
for nginx access to the group-restricted TLS private key.

Create a dedicated rootless service user:

```bash
sudo useradd --create-home --shell /bin/bash kravhantering
sudo loginctl enable-linger kravhantering
```

Create immutable release and mutable configuration directories:

```bash
sudo install -d -o root -g root -m 0755 /opt/kravhantering/releases
sudo install -d -o root -g root -m 0755 /etc/kravhantering
sudo install -d -o root -g kravhantering -m 0750 /etc/kravhantering/tls
sudo install -d -o root -g kravhantering -m 0750 /etc/kravhantering/secrets
```

Release files live under `/opt/kravhantering/releases/<version>`.
Site-specific environment files and certificates live under `/etc/kravhantering`.

The bundled Quadlet units keep bind mounts read-only. Because the stack runs as
the rootless `kravhantering` user and the mounted files are root-owned under
`/opt` and `/etc`, apply SELinux labels as an administrator instead of relying
on Podman `:Z` relabeling at container start.

If this host terminates TLS directly on port 443, allow rootless Podman to bind
that port. Skip this step when the host only receives HTTP traffic from a
TLS-terminating load balancer:

```bash
printf '%s\n' 'net.ipv4.ip_unprivileged_port_start=443' \
  | sudo tee /etc/sysctl.d/90-kravhantering-rootless-ports.conf
sudo sysctl --system
```

When this host terminates TLS directly, also open HTTPS in the host firewall:

```bash
sudo firewall-cmd --add-service=https
sudo firewall-cmd --permanent --add-service=https
```

If the site requires a narrower allow-list, add a source-restricted rule
instead of the global HTTPS service. Replace `10.10.1.0/24` with the approved
load-balancer, admin or monitoring subnet:

```bash
HTTPS_SOURCE_CIDR=10.10.1.0/24
FIREWALL_HTTPS_RULE="rule family=\"ipv4\" source address=\"${HTTPS_SOURCE_CIDR}\""
FIREWALL_HTTPS_RULE="${FIREWALL_HTTPS_RULE} service name=\"https\" accept"

sudo firewall-cmd \
  --add-rich-rule="$FIREWALL_HTTPS_RULE"
sudo firewall-cmd \
  --permanent --add-rich-rule="$FIREWALL_HTTPS_RULE"
```

## Install a Release

Use one release-input path:

- Connected deployment downloads and extracts the release in this section.
- Disconnected deployment first prepares
  `/opt/kravhantering/releases/${VERSION}` with
  [First Install Import](./rhel10-production-disconnected.md#first-install-import),
  then resumes this section at [Activate the Release](#activate-the-release).

### Connected Release Input

Download the deployment bundle and checksum from the internal release
repository. Set `RELEASE_DOWNLOAD_URL` to the per-version directory that hosts
the approved release artifacts.

>[!NOTE]
>Sites should use the internal release repository by default. The official
>GitHub release is an explicit opt-in source when that is approved for the
>deployment. GitHub release tags use the `v${VERSION}` path segment.

```bash
VERSION=1.2.3 # Change to the version being deployed.

# Default: internal release repository.
RELEASE_DOWNLOAD_URL="https://release.example.internal/kravhantering/${VERSION}"

# Opt-in: official GitHub release.
# RELEASE_DOWNLOAD_URL="https://github.com/viscalyx/Kravhantering/releases/download/v${VERSION}"

mkdir -p "/tmp/kravhantering-${VERSION}"
cd "/tmp/kravhantering-${VERSION}"

curl -fLO "${RELEASE_DOWNLOAD_URL}/kravhantering-production-deploy-${VERSION}.tar.gz"
curl -fLO "${RELEASE_DOWNLOAD_URL}/kravhantering-production-deploy-${VERSION}.tar.gz.sha256"
curl -fLO "${RELEASE_DOWNLOAD_URL}/kravhantering-production-deploy-${VERSION}.tar.gz.sigstore.json"
curl -fLO "${RELEASE_DOWNLOAD_URL}/kravhantering-production-deploy-${VERSION}.tar.gz.trusted-root.jsonl"
sha256sum -c "kravhantering-production-deploy-${VERSION}.tar.gz.sha256"
```

Verify provenance now, before extraction, by following
[Verify The Deployment Archive](./release-artifact-and-image-verification.md#verify-the-deployment-archive).
Use the exact source commit, source ref, and release tag from the GitHub Release
notes or the approved internal release record. The check must succeed before
extraction; do not continue when it fails. The required SHA-256 check above
remains a separate transfer-integrity control.

Install and label the bundle:

```bash
sudo install -d -o root -g root -m 0755 \
  "/opt/kravhantering/releases/${VERSION}"
sudo tar -xzf "kravhantering-production-deploy-${VERSION}.tar.gz" \
  -C "/opt/kravhantering/releases/${VERSION}" \
  --strip-components=1
sudo chcon -R -t container_file_t \
  "/opt/kravhantering/releases/${VERSION}/nginx" \
  "/opt/kravhantering/releases/${VERSION}/api-docs"
```

### Activate the Release

Connected and disconnected deployments both activate the prepared release here:

```bash
sudo ln -sfn "/opt/kravhantering/releases/${VERSION}" \
  /opt/kravhantering/current
```

Review the release manifest before creating local configuration:

```bash
less /opt/kravhantering/current/DEPLOYMENT-MANIFEST.json
less /opt/kravhantering/current/container-stack.lock.json
```

Copy templates into `/etc/kravhantering` on first install:

```bash
sudo install -o root -g kravhantering -m 0640 \
  /opt/kravhantering/current/env/release.env.template \
  /etc/kravhantering/release.env
sudo install -o root -g kravhantering -m 0640 \
  /opt/kravhantering/current/env/app.env.template \
  /etc/kravhantering/app.env
sudo install -o root -g kravhantering -m 0640 \
  /opt/kravhantering/current/env/db-job.env.template \
  /etc/kravhantering/db-job.env
```

Edit the copied files with environment-specific values. Do not edit files
under `/opt/kravhantering/current`; they are release artifacts.

The production template leaves `AUTH_OIDC_CLIENT_SECRET` and
`AUTH_SESSION_COOKIE_PASSWORD` blank. Populate them through the site's
approved secret-injection workflow before running the Quadlet helper. Its
preflight rejects missing values and every shipped development or placeholder
credential before it writes service units.

## Image References

Set image references in `/etc/kravhantering/release.env` to the site's
approved runtime refs. Use tag-style `image:tag` values by default, and prefer
release-specific internal mirror tags for third-party images.

Choose exactly one image-reference method:

- For disconnected deployment, derive refs from the transferred
  `offline-manifest.json`.
- For connected staging only, derive public upstream refs from the release lock.
- For an internal registry mirror that preserves repository paths, rewrite only
  the registry host while keeping the locked tags.
- For an internal mirror with a custom repository layout, set the three
  `*_IMAGE_REF` values manually to site-approved tag refs.

### Disconnected Imported Refs

Use this method only after
[First Install Import](./rhel10-production-disconnected.md#first-install-import)
loads and verifies the disconnected image bundle:

```bash
TOPOLOGY=app-node
OFFLINE_ROOT="/tmp/kravhantering-offline-${VERSION}-${TOPOLOGY}"
TARGET_IMAGE_REGISTRY="${TARGET_IMAGE_REGISTRY:-}"
MANIFEST="$OFFLINE_ROOT/offline-manifest.json"

update_ref() {
  sudo sed -i "s#^${1}=.*#${1}=${2}#" /etc/kravhantering/release.env
}
source_ref() {
  jq -r --arg name "$1" '.imageRefs[$name]' "$MANIFEST"
}
target_ref() {
  local ref path tag
  ref="$(source_ref "$1")"
  if [ -z "$TARGET_IMAGE_REGISTRY" ]; then
    printf '%s\n' "$ref"
    return
  fi
  tag="${ref##*:}"
  path="${ref%:*}"
  printf '%s/%s:%s\n' "$TARGET_IMAGE_REGISTRY" "${path#*/}" "$tag"
}

update_ref APP_RUNTIME_IMAGE_REF "$(target_ref app-runtime)"
update_ref DB_JOB_IMAGE_REF "$(target_ref db-job)"
update_ref NGINX_IMAGE_REF "$(target_ref nginx)"
```

### Connected Staging Public Upstream Refs

For connected staging only, derive public upstream refs from the release lock:

```bash
update_ref() {
  sudo sed -i "s#^${1}=.*#${1}=${2}#" /etc/kravhantering/release.env
}

LOCK_FILE=/opt/kravhantering/current/container-stack.lock.json
service_image() {
  jq -r --arg name "$1" \
    '.services[] | select(.name == $name) | .image' "$LOCK_FILE"
}
service_tag() {
  jq -r --arg name "$1" \
    '.services[] | select(.name == $name) | .tag' "$LOCK_FILE"
}
service_ref() {
  printf '%s:%s\n' "$(service_image "$1")" "$(service_tag "$1")"
}

update_ref APP_RUNTIME_IMAGE_REF \
  "$(service_ref app-runtime)"
update_ref DB_JOB_IMAGE_REF \
  "$(service_ref db-job)"
update_ref NGINX_IMAGE_REF \
  "$(service_ref nginx)"
```

### Internal Mirror With Preserved Repository Paths

If the site pulls from an internal registry mirror that preserves repository
paths, rewrite only the registry host while keeping the locked tags:

```bash
TARGET_IMAGE_REGISTRY=registry.example.internal
update_ref() {
  sudo sed -i "s#^${1}=.*#${1}=${2}#" /etc/kravhantering/release.env
}
LOCK_FILE=/opt/kravhantering/current/container-stack.lock.json
service_image() {
  jq -r --arg name "$1" \
    '.services[] | select(.name == $name) | .image' "$LOCK_FILE"
}
service_tag() {
  jq -r --arg name "$1" \
    '.services[] | select(.name == $name) | .tag' "$LOCK_FILE"
}
mirror_ref() {
  local image
  image="$(service_image "$1")"
  printf '%s/%s:%s\n' \
    "$TARGET_IMAGE_REGISTRY" "${image#*/}" "$(service_tag "$1")"
}

update_ref APP_RUNTIME_IMAGE_REF \
  "$(mirror_ref app-runtime)"
update_ref DB_JOB_IMAGE_REF \
  "$(mirror_ref db-job)"
update_ref NGINX_IMAGE_REF \
  "$(mirror_ref nginx)"
```

### Internal Mirror With Custom Repository Layout

If the internal mirror uses a custom repository layout, set the three
`*_IMAGE_REF` values manually to site-approved tag refs, then run the
verification below. Each ref must resolve to the locked `imageId`. If a site
explicitly requires digest-pinned pulls, the helper also accepts
`image:tag@sha256:digest` refs.

### Verify Selected Refs

After completing exactly one image-reference method above, verify the images as
the service user. Connected deployments pull before verification:

Install Skopeo on the connected host for release-local tags. The vendor
helper retrieves the pinned base layers and adds the package layer from
the verified bundle. For mirror tags, first populate the mirror with that
prepared image as described in the
[upgrade notes](./operator-upgrade-notes.md). The helper pulls mirror tags
directly. Verify the image IDs before use.

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
set -a
. /etc/kravhantering/release.env
set +a

podman pull "$APP_RUNTIME_IMAGE_REF"
podman pull "$DB_JOB_IMAGE_REF"
bin/kravhantering-prepare-vendor.sh nginx --load "$NGINX_IMAGE_REF"

bin/kravhantering-images.sh --topology app-node \
  --lock-file container-stack.lock.json \
  --env-file /etc/kravhantering/release.env \
  verify

exit
```

Disconnected deployments already load images during import. Verify without
pulling from a registry:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current

bin/kravhantering-images.sh --topology app-node \
  --lock-file container-stack.lock.json \
  --env-file /etc/kravhantering/release.env \
  verify

exit
```

Set `NGINX_RESOLVER` in `/etc/kravhantering/release.env` to the Podman DNS
resolver that nginx should use for dynamic `app-runtime` lookups:

```env
NGINX_RESOLVER=10.89.0.1
```

The shown value is the common rootless Podman resolver, not a fixed release
requirement. nginx uses it to re-resolve the upstream app container after
`app-runtime` restarts, instead of keeping a stale container IP. The resolver
can change when the internal Quadlet network is recreated or assigned
another subnet. Before starting nginx, run the resolver check below and update
`NGINX_RESOLVER` in `/etc/kravhantering/release.env` to the printed resolver
IP if it differs.

## External SQL Server Primary Path

The preferred production path is DBA-pre-provisioned SQL Server. The DBA or
database platform tooling must provide:

- database name, normally `kravhantering`
- app runtime login/user with only the custom `kravhantering_runtime` role
- db-job login/user with `db_owner`
- custom `kravhantering_runtime` role and app-user membership; db-job applies
  the release-versioned object/operation/column permission manifest
- encrypted connection settings and trust configuration
- backup and restore procedure approved for the release window

The bundle includes `sqlserver/dba-provision.sql.template` for sites that want
a T-SQL starting point. Sites using provisioning tools can implement the same
contract without running the template.

The app runtime must not be a member of `db_datareader` or `db_datawriter`. The
runtime role intentionally has no DDL permission; only the separate db-job
identity may apply TypeORM migrations.

Role reconciliation removes unexpected direct permissions from the custom role
and verifies every managed runtime user's custom membership. If a managed user
belongs to either broad role, reconciliation removes those memberships only
after the custom membership and manifest grants verify. Other user roles,
direct user grants, and site extensions remain unchanged. An effective
schema-migration or protected-audit mutation capability inherited from them
makes verification incompatible. An unexpected custom-role parent is also
reported for explicit DBA handling. Future tables do not inherit access; their
required operations must first be added to the release manifest.

Set `/etc/kravhantering/app.env` with the app runtime user:

```env
DB_HOST=sqlserver.example.internal
DB_PORT=1433
DB_NAME=kravhantering
DB_USER=kravhantering_app
DB_RUNTIME_USER=kravhantering_app
DB_PASSWORD=<app-runtime-password>
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=false
```

Set `/etc/kravhantering/db-job.env` with the migration/seed user:

```env
DB_HOST=sqlserver.example.internal
DB_PORT=1433
DB_NAME=kravhantering
DB_USER=kravhantering_job
DB_PASSWORD=<db-job-password>
DB_RUNTIME_USER=kravhantering_app
DB_CONNECTION_TIMEOUT_MS=15000
DB_REQUEST_TIMEOUT_MS=30000
DB_ENCRYPT=true
DB_TRUST_SERVER_CERTIFICATE=false
```

`DB_RUNTIME_USER` is a non-secret verification name only. The db-job does not
connect as that user, create it during ordinary upgrades, or rotate its
credentials. After `migrate --json`, retain `runtimePermissions` or run
`permission-status` with the same db-job environment for standalone evidence.

`DB_CONNECTION_TIMEOUT_MS` is the time allowed to open each SQL Server
connection. Raise it when the external database is slow to accept connections
or the network path is occasionally slow. Lower it only if failed connection
attempts should return faster.

`DB_REQUEST_TIMEOUT_MS` is the time allowed for each SQL statement during
migrations and required seed. Raise it when schema changes or seed operations
legitimately take longer on the target database. Lower it only if stuck SQL
statements should fail faster.

Both values are db-job client settings. The shown values match the built-in
defaults and can be kept unless the site needs different timeout limits.

`DB_PASSWORD` in `db-job.env` is the password for the migration/seed login,
normally `kravhantering_job`. The DBA should provision this login with a unique
generated SQL Server password that satisfies the site password policy and does
not contain the login name. Do not reuse the app runtime password.

Do not keep `DB_BOOTSTRAP_*` values in `db-job.env` for the normal
DBA-pre-provisioned path.

## External IdP Primary Path

Register a confidential OIDC web client in the external IdP. The app requires:

- issuer URL reachable by app containers and browsers
- client id, normally `kravhantering-app`
- client secret
- redirect URI `https://<app-host>/api/auth/callback`
- post-logout redirect URI `https://<app-host>/`
- `roles` claim as a JSON array of exact canonical role strings
- `employeeHsaId` claim on ID token, access token and userinfo
- optional MCP service client audience for `kravhantering-app`

Use the bilingual
[External IdP Handoff](../integrations/external-idp-handoff.md) guide as the
checklist and request template when coordinating these values with IdP
administrators.

Provision at least one initial application administrator in the IdP before the
first sign-in. This is not an IdP platform administrator account; it is a
normal application user with a real `employeeHsaId` value and the
Kravhantering realm or group roles needed for launch. For the broad bootstrap
case, assign `Reviewer`, `Admin` and `PrivacyOfficer`, then reduce access
through the site's normal identity-governance process if needed.

Set `/etc/kravhantering/app.env`:

```env
NEXT_PUBLIC_SITE_URL=https://kravhantering.example.internal
AUTH_OIDC_ISSUER_URL=https://idp.example.internal/realms/kravhantering
AUTH_OIDC_CLIENT_ID=kravhantering-app
AUTH_OIDC_CLIENT_SECRET=<client-secret>
AUTH_OIDC_REDIRECT_URI=https://kravhantering.example.internal/api/auth/callback
AUTH_OIDC_POST_LOGOUT_REDIRECT_URI=https://kravhantering.example.internal/
AUTH_OIDC_ROLES_CLAIM=roles
AUTH_OIDC_SCOPES=openid profile email
AUTH_OIDC_API_AUDIENCE=kravhantering-app
AUTH_SESSION_COOKIE_NAME=__Host-kravhantering_session
AUTH_SESSION_COOKIE_PASSWORD=<at-least-32-random-characters>
AUTH_SESSION_TTL_SECONDS=28800
MCP_CLIENT_ID=kravhantering-mcp
AUTH_MCP_REQUIRED_SCOPES=kravhantering:mcp
AUTH_MCP_ROLES_CLAIM=roles
AUTH_MCP_TOKEN_MAX_AGE_SECONDS=300
HSA_PERSON_LOOKUP_TIMEOUT_MS=5000
# HSA_PERSON_LOOKUP_URL=https://kong.example.internal/hsa/person-records/lookup
# HSA_PERSON_LOOKUP_CA_PATH=/run/secrets/hsa/kong-server-ca.crt
# HSA_PERSON_LOOKUP_CLIENT_CERT_PATH=/run/secrets/hsa/app-client.crt
# HSA_PERSON_LOOKUP_CLIENT_KEY_PATH=/run/secrets/hsa/app-client.key
# HSA_PERSON_LOOKUP_TLS_SERVER_NAME=kong.example.internal
HSA_PERSON_LOOKUP_OAUTH_TOKEN_URL=
HSA_PERSON_LOOKUP_OAUTH_ISSUER_URL=
HSA_PERSON_LOOKUP_OAUTH_CLIENT_ID=
HSA_PERSON_LOOKUP_OAUTH_CLIENT_SECRET=
HSA_PERSON_LOOKUP_OAUTH_SCOPE=
HSA_PERSON_LOOKUP_OAUTH_AUDIENCE=

AI_PROVIDER_SECRET_KEYRING_FILE=/run/secrets/kravhantering/ai-provider-secret-keyring.json
AI_CONNECTION_EGRESS_POLICIES_JSON={}
AI_CONNECTION_DATA_POLICIES_JSON={}
AI_CONNECTION_TLS_POLICIES_JSON={}

```

`AUTH_OIDC_CLIENT_SECRET` must be non-empty, must match the client secret
configured in the IdP, and must not equal a credential shipped in a template,
development target, or test fixture. For production, use a high-entropy
IdP-generated secret or the fallback in
[Generate Unique Secrets](#generate-unique-secrets).
`AUTH_SESSION_COOKIE_PASSWORD` is separate, must be at least 32 characters,
and must not equal a shipped placeholder.

Keep `AUTH_OIDC_SCOPES=openid profile email` unless the IdP needs additional
scopes to release the required claims. `openid` must always be present. Keep
`AUTH_SESSION_COOKIE_NAME=__Host-kravhantering_session` unless this host must serve
another deployment on the same browser cookie scope. Changing the cookie name
requires fresh login. For an existing deployment, follow the coordinated
[cookie-name migration](../security-privacy/auth-how-it-works.md#cookie-name-migration)
before changing it.

Keep `AUTH_SESSION_TTL_SECONDS=28800` for an eight-hour absolute session-cookie
lifetime unless the site has approved another browser-session lifetime. It is
not an idle timeout; the shortest of this value, the IdP SSO session lifetime
and the access-token lifetime controls when the user must re-authenticate.

`MCP_CLIENT_ID=kravhantering-mcp` enables MCP and must match the approved
top-level `client_id` in each service token. Leave `MCP_CLIENT_ID` empty when
MCP is not approved; the endpoint then returns `404` and readiness remains
healthy. Enabled deployments must configure the required scopes, role claim,
and bounded token age shown above. The IdP must emit protected-header
`typ: at+jwt`, a lifetime no greater than
`AUTH_MCP_TOKEN_MAX_AGE_SECONDS` (for example, `300` seconds), and the matching
scope and claims.

Live HSA lookup is unavailable when `HSA_PERSON_LOOKUP_URL` is unset. To enable
it, set the URL and the complete CA, client-certificate, client-key, and exact
TLS server-name tuple together. The browser never calls HSA directly; the App
calls the approved external integration-platform REST facade. Keep
`HSA_PERSON_LOOKUP_TIMEOUT_MS=5000` unless the approved integration path needs
another timeout. Production lookup, OAuth issuer, and explicit token URLs must
use HTTPS. OIDC discovery accepts only the configured issuer and a token
endpoint on the same origin; use an explicit approved HTTPS token URL when the
token service uses another origin.

Do not configure an internal plaintext or same-stack exception. Mount the
App role bundle read-only and set all four mandatory mTLS values. When the
approved route also requires OAuth2 client credentials, set
`HSA_PERSON_LOOKUP_OAUTH_CLIENT_ID`, `HSA_PERSON_LOOKUP_OAUTH_CLIENT_SECRET`
and either `HSA_PERSON_LOOKUP_OAUTH_TOKEN_URL` or
`HSA_PERSON_LOOKUP_OAUTH_ISSUER_URL`; add
`HSA_PERSON_LOOKUP_OAUTH_SCOPE` or `HSA_PERSON_LOOKUP_OAUTH_AUDIENCE` only
when the token endpoint requires them. OAuth is additive and never replaces
mTLS. The canonical flow is described in
[HSA person lookup integration](../integrations/hsa-person-lookup-integration.md).

Before rollout, allow only the approved lookup, issuer, explicit token, and
adapter SOAP destinations through the host firewall, approved egress proxy,
controlled DNS and routes, and upstream ACLs. These infrastructure controls
own IP, CIDR, loopback, link-local, private-address, DNS-rebinding, and route
allowlisting; the application does not duplicate them.

Ownership for the optional MCP service-token client is split by responsibility:

- the identity-platform or IdP administration owner issues, rotates and
  revokes the `kravhantering-mcp` confidential client credentials
- the consuming MCP integration owner stores the client secret in its approved
  secret store and updates that client during rotations
- Kravhantering operations approves MCP service-token use per environment,
  records the client id and audience, and verifies that issued tokens work
  against `/api/mcp/*`

Do not store the `kravhantering-mcp` client secret in `app.env`.
`app-runtime` validates signed bearer tokens from the IdP; it does not need the
MCP client secret.

Before enabling connection-managed AI, provision
`/etc/kravhantering/secrets/ai-provider-secret-keyring.json` from the approved
secret manager with owner `root:kravhantering` and mode `0640`, apply the
container-readable SELinux label, and roll every app node. The Quadlet unit
mounts the directory read-only. Follow
[AI Connections Operations](./ai-connections.md) for the exact file format,
provider-secret activation, rotation, backup, restore, and secure key deletion
procedure. A missing version blocks only dependent AI profiles; it does not
change application readiness.

Fresh production configuration keeps
`AI_REQUIREMENT_GENERATION_DISABLED=1`. After required seeding, connection and
model activation tests, keyring/database recovery verification, egress
enforcement, alert binding, and intended stable-profile configuration, create
and run the strict
[AI deployment evidence gate](./ai-connections.md#deployment-evidence-gate).
Recreate every app-runtime node only after the gate passes. Do not enable AI as
part of the initial service start.

For Keycloak, the client must emit the realm roles and `hsaId` user attribute
as the `roles` and `employeeHsaId` claims. The `roles` claim must be a JSON
array of exact canonical role strings. The bundle's
`keycloak/realm-kravhantering-production.template.json` shows the expected
mapper shape and declares `hsaId` as a managed Keycloak user-profile attribute.

### Keycloak Appendix

When the external IdP is Keycloak, create or update a realm with:

- confidential client `kravhantering-app`
- client secret stored only in `/etc/kravhantering/app.env`
- standard authorization code flow enabled
- redirect URI `https://<app-host>/api/auth/callback`
- web origin `https://<app-host>`
- post-logout redirect URI `https://<app-host>/`
- realm roles `Reviewer`, `Admin` and `PrivacyOfficer`
- managed user-profile attribute `hsaId` with administrator view/edit
  permissions
- at least one initial application administrator user with a real `hsaId`
  attribute and the `Reviewer`, `Admin` and `PrivacyOfficer` realm roles
- mapper that emits realm roles as a multivalued `roles` claim
- mapper that emits the user `hsaId` attribute as `employeeHsaId`
- optional service-account client `kravhantering-mcp` with its own generated
  client secret and an audience mapper for `kravhantering-app`

For an already-initialized Keycloak realm, update the user-profile setting
through the Keycloak admin console or admin API. Replacing the realm template
and restarting Keycloak only affects a first import, not a running realm.

Do not import the release-smoke realm into production. The smoke-test realm
contains public test credentials.

## App Node Start Alternatives

Choose exactly one app-node exposure alternative for the host. Use that
alternative's Quadlet topology in the shared `app-runtime` and resolver steps
below. Both alternatives preserve the purpose-specific
`kravhantering-app-node_edge` and `kravhantering-app-node_egress` Podman
network names. Do not install both alternatives on one host.

Run the common database jobs. Stop if any command fails; inspect its output
before proceeding to the next command or starting application services:

```bash
sudo -iu kravhantering
set -euo pipefail
cd /opt/kravhantering/current
set -a
. /etc/kravhantering/release.env
set +a
DEPLOYMENT_RUN_ID="$(cat /proc/sys/kernel/random/uuid)"
EVIDENCE_DIR="/var/tmp/kravhantering-deploy-${VERSION}-${DEPLOYMENT_RUN_ID}-evidence"
mkdir -p "$EVIDENCE_DIR"

podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" wait
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" migration-status \
  > "$EVIDENCE_DIR/migration-status-before-${VERSION}.json"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_MIGRATION_RUN_ID=$DEPLOYMENT_RUN_ID" \
  "$DB_JOB_IMAGE_REF" migrate --json \
  > "$EVIDENCE_DIR/migration-run-${VERSION}.json" \
  2> "$EVIDENCE_DIR/migration-run-${VERSION}.log"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" migration-status \
  > "$EVIDENCE_DIR/migration-status-after-${VERSION}.json"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" permission-status \
  > "$EVIDENCE_DIR/runtime-permissions-${VERSION}.json"
SEED_RUN_ID="$(cat /proc/sys/kernel/random/uuid)"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_SEED_RUN_ID=$SEED_RUN_ID" \
  "$DB_JOB_IMAGE_REF" seed:required --json \
  > "$EVIDENCE_DIR/seed-required-${VERSION}-${SEED_RUN_ID}.json" \
  2> "$EVIDENCE_DIR/seed-required-${VERSION}-${SEED_RUN_ID}.log"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_SEED_RUN_ID=$SEED_RUN_ID" \
  "$DB_JOB_IMAGE_REF" seed:optional --json \
  > "$EVIDENCE_DIR/seed-optional-${VERSION}-${SEED_RUN_ID}.json" \
  2> "$EVIDENCE_DIR/seed-optional-${VERSION}-${SEED_RUN_ID}.log"

exit
```

Install the Quadlet files and start `app-runtime` first. Select
`app-node-tls` when this host terminates TLS or `app-node-http` when an
external load balancer terminates TLS:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
TOPOLOGY=app-node-tls
# TOPOLOGY=app-node-http

bin/kravhantering-quadlet.sh install --topology "$TOPOLOGY"
systemctl --user daemon-reload
systemctl --user start kravhantering-app-runtime.service
systemctl --user status kravhantering-app-runtime.service --no-pager

exit
```

The `install` command validates the application authentication settings before
staging units. A failure names the invalid field without printing its supplied
value. Do not start or restart services after a failed preflight.

Verify generated-output temporary storage from inside `app-runtime` before
starting nginx. If `KRAVHANTERING_EXPORT_TEMP_DIR` is unset or blank, the
printed path is the container operating-system temporary directory; the
fallback must still have the required permissions and capacity. The probe runs
as the non-root Node.js account, verifies read/write/search access, and creates
and removes a file:

```bash
sudo -iu kravhantering
podman exec -i kravhantering-app-runtime node <<'NODE'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const configured = process.env.KRAVHANTERING_EXPORT_TEMP_DIR?.trim()
const directory = configured || os.tmpdir()
fs.accessSync(
  directory,
  fs.constants.R_OK | fs.constants.W_OK | fs.constants.X_OK,
)
const probeDirectory = fs.mkdtempSync(
  path.join(directory, 'kravhantering-storage-check-'),
)
try {
  const probeFile = path.join(probeDirectory, 'probe')
  fs.writeFileSync(probeFile, 'ready', { mode: 0o600 })
} finally {
  fs.rmSync(probeDirectory, { recursive: true })
}
const stats = fs.statfsSync(directory, { bigint: true })
const availableBytes = stats.bavail * stats.bsize
const availableGiB = Number(availableBytes) / 1024 ** 3
console.log(`Temporary directory: ${directory}`)
console.log(`Available: ${availableBytes} bytes (${availableGiB.toFixed(2)} GiB)`)
NODE

exit
```

Do not continue if the probe fails. Confirm that the reported available space
is at least:

```text
(CSV concurrency per node × CSV maximum file bytes)
+ (PDF concurrency per node × PDF maximum file bytes)
+ site-approved filesystem headroom
```

Use the application settings planned for this environment. The built-in
defaults require 650 MiB before filesystem headroom. `/api/ready` repeats the
create/write/remove check, but capacity planning remains an operator check.

Confirm the nginx resolver from inside the edge Quadlet network. Resolve its
stable Podman name through the helper so explicit release operations use the
same network as the long-running services.

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
set -a
. /etc/kravhantering/release.env
set +a

TOPOLOGY=app-node-tls
# TOPOLOGY=app-node-http
RESOLVER_IP="$(
  bin/kravhantering-quadlet.sh print-resolver \
    --topology "$TOPOLOGY" --purpose edge
)"
printf 'Use NGINX_RESOLVER=%s in /etc/kravhantering/release.env\n' \
  "$RESOLVER_IP"

exit
```

If the printed resolver differs from `NGINX_RESOLVER`, update
`/etc/kravhantering/release.env` to the printed IP before starting nginx:

```bash
# Replace 10.89.1.1 with the printed resolver IP.
RESOLVER_IP=10.89.1.1
sudo sed -i "s#^NGINX_RESOLVER=.*#NGINX_RESOLVER=${RESOLVER_IP}#" \
  /etc/kravhantering/release.env
```

### Alternative A: App Node With TLS on the Node

Use this when the RHEL app node terminates TLS itself.
This is the direct-ingress trust model described in
[Access Logging and Client IP Trust](access-log-and-client-ip-trust.md).

Install the server certificate and private key:

```bash
sudo install -o root -g kravhantering -m 0640 fullchain.pem \
  /etc/kravhantering/tls/fullchain.pem
sudo install -o root -g kravhantering -m 0640 privkey.pem \
  /etc/kravhantering/tls/privkey.pem
sudo chcon -R -t container_file_t /etc/kravhantering/tls
```

Render the corrected environment and start the full TLS app node:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
bin/kravhantering-quadlet.sh install --topology app-node-tls
systemctl --user daemon-reload
systemctl --user enable --now kravhantering-app-node.target
systemctl --user status kravhantering-app-node.target --no-pager

exit
```

The full start command reads the corrected value from
`/etc/kravhantering/release.env`.

### Alternative B: App Node Behind a TLS-Terminating Load Balancer

Use this when an external load balancer terminates TLS and forwards HTTP to
the app-node nginx. Configure the trusted proxy CIDRs first by following
[Access Logging and Client IP Trust](access-log-and-client-ip-trust.md), then
set the bind address and trusted-proxy file in
`/etc/kravhantering/release.env`. The loopback bind shown below is valid only
when the load-balancing proxy runs on the app node. When a remote load balancer
connects over a private network, replace it with the app node's private address,
for example `10.10.20.15:8080`, before copying the block:

```env
NGINX_HTTP_BIND=127.0.0.1:8080
NGINX_TRUSTED_PROXY_CONFIG_FILE=/etc/kravhantering/nginx-trusted-proxies.conf
```

Render the corrected environment and start the full HTTP app node:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
bin/kravhantering-quadlet.sh install --topology app-node-http
systemctl --user daemon-reload
systemctl --user enable --now kravhantering-app-node.target
systemctl --user status kravhantering-app-node.target --no-pager

exit
```

The full start command reads the corrected value from
`/etc/kravhantering/release.env`.

The app-facing public URLs in `app.env` must still use the external HTTPS
origin exposed by the load balancer.

After either alternative, keep normal traffic closed and check readiness on
every new instance. Follow the
[application SQL verification gate](./readiness-probe-boundary.md#application-sql-verification-gate).
Open traffic only after HTTP 200 and retain the application verification record:

```bash
curl --fail --silent --show-error \
  https://kravhantering.example.internal/api/health
curl --fail --silent --show-error \
  https://kravhantering.example.internal/api/ready
```

### API Documentation Edge Contract

The final public edge must implement the application-defined header contract
for every path below `/api-docs/`. Run
[API Documentation Edge Verification](api-docs-edge-verification.md) against
the final public HTTPS origin after checking readiness.

The canonical procedure covers bundled nginx and alternative load balancers,
reverse proxies and CDNs. It verifies successful files, redirects, errors,
future documentation ownership and duplicate-header prevention. A failed check
blocks deployment.

If the host uses a self-signed certificate, or the operator workstation does
not yet trust the issuing CA, use `--insecure` for a manual readiness probe
only:

```bash
curl --insecure --fail --silent --show-error \
  https://kravhantering.example.internal/api/health
```

## Operate Individual App-Node Services

Run day-2 service control as the rootless service user. The target is the
normal operator surface; the generated services support focused maintenance:

```bash
sudo -iu kravhantering
systemctl --user status kravhantering-app-node.target --no-pager
systemctl --user status kravhantering-app-runtime.service --no-pager
systemctl --user status kravhantering-nginx.service --no-pager

exit
```

Restart an existing long-running container when only the process needs to
reload mounted files or reconnect to dependencies:

```bash
sudo -iu kravhantering
systemctl --user restart kravhantering-app-runtime.service
systemctl --user restart kravhantering-nginx.service

exit
```

Use `restart` for cases such as reloading nginx after replacing mounted TLS
certificate files. When an env file, image ref, bind mount, or template value
changes, reinstall the topology before restarting the affected service:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
TOPOLOGY=app-node-tls
# TOPOLOGY=app-node-http
bin/kravhantering-quadlet.sh install --topology "$TOPOLOGY"
systemctl --user daemon-reload
systemctl --user restart kravhantering-app-runtime.service
systemctl --user restart kravhantering-nginx.service

exit
```

Take down and bring up one service without stopping the whole app node:

```bash
sudo -iu kravhantering
systemctl --user stop kravhantering-nginx.service
systemctl --user start kravhantering-nginx.service

exit
```

For app maintenance, stop nginx first to stop browser traffic, then stop or
recreate `app-runtime`:

```bash
sudo -iu kravhantering
systemctl --user stop kravhantering-nginx.service
systemctl --user restart kravhantering-app-runtime.service
systemctl --user start kravhantering-nginx.service

exit
```

Stop and start the app-node target for full-node maintenance:

```bash
sudo -iu kravhantering
systemctl --user stop kravhantering-app-node.target
systemctl --user start kravhantering-app-node.target

exit
```

The `db-job` image is not a Quadlet service. Keep migrations, bootstrap and
required seed as explicit `podman run --rm` release operations.

## Upgrade And Rollback

Use the standalone
[RHEL 10 production planned-downtime upgrade guide](./rhel10-production-upgrade.md)
to upgrade or roll back the enterprise topology. This deployment guide keeps
the first-install and day-2 app-node operations in one place.

Use
[RHEL 10 production uninstall](./rhel10-production-uninstall.md)
to reverse a first install. Do not use the upgrade rollback checklist as an
uninstall procedure.

HSA verification uses an application-owned SQL Server quota. The ordinary
database migration and runtime-permission reconciliation create its transient
table; there is no additional service, secret or operator setting. Confirm the
existing SQL and migration readiness signal and the
`hsa_verification_quota_buckets` scheduled-cleanup result. Capacity planning
allows up to 101 active rows per authenticated actor in a one-minute window;
alert on sustained HSA verification throttling, coordination failures and
cleanup backlog.

## Troubleshooting Readiness

- If `/api/health` works from the host but not from a remote client, check the
  node firewall, load balancer and route rules. When this host terminates TLS,
  HTTPS on port 443 must be allowed from the approved source networks.
- If `/api/health` and `/api/ready` return `502` after restarting
  `app-runtime` on an older release, restart nginx so it resolves the new
  container IP. Current release packages render nginx with `NGINX_RESOLVER`
  and dynamic upstream `resolve` entries to avoid stale upstream IPs.

## Controlled Bootstrap Alternative

When DBA pre-provisioning is not available, `db-job bootstrap` can create the
database and SQL principals with temporary SQL admin credentials. Use this only
as a controlled operational exception:

Validate that SQL Server accepts the bootstrap admin connection before
creating the application database and logins:

```bash
sudo -iu kravhantering
cd /opt/kravhantering/current
set -a
. /etc/kravhantering/release.env
. /etc/kravhantering/db-job.env
set +a

podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env DB_USER="${DB_BOOTSTRAP_ADMIN_USER:-sa}" \
  --env DB_PASSWORD="$DB_BOOTSTRAP_ADMIN_PASSWORD" \
  --env DB_NAME=master \
  "$DB_JOB_IMAGE_REF" wait

exit
```

Then run bootstrap, migration, permission verification and required seed.
Stop if any command fails; retain the evidence and resolve the failure before
continuing:

```bash
sudo -iu kravhantering
set -euo pipefail
cd /opt/kravhantering/current
set -a
. /etc/kravhantering/release.env
set +a
DEPLOYMENT_RUN_ID="$(cat /proc/sys/kernel/random/uuid)"
EVIDENCE_DIR="/var/tmp/kravhantering-deploy-${VERSION}-${DEPLOYMENT_RUN_ID}-evidence"
mkdir -p "$EVIDENCE_DIR"

podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" bootstrap
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" migration-status \
  > "$EVIDENCE_DIR/migration-status-before-${VERSION}.json"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_MIGRATION_RUN_ID=$DEPLOYMENT_RUN_ID" \
  "$DB_JOB_IMAGE_REF" migrate --json \
  > "$EVIDENCE_DIR/migration-run-${VERSION}.json" \
  2> "$EVIDENCE_DIR/migration-run-${VERSION}.log"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" migration-status \
  > "$EVIDENCE_DIR/migration-status-after-${VERSION}.json"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  "$DB_JOB_IMAGE_REF" permission-status \
  > "$EVIDENCE_DIR/runtime-permissions-${VERSION}.json"
SEED_RUN_ID="$(cat /proc/sys/kernel/random/uuid)"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_SEED_RUN_ID=$SEED_RUN_ID" \
  "$DB_JOB_IMAGE_REF" seed:required --json \
  > "$EVIDENCE_DIR/seed-required-${VERSION}-${SEED_RUN_ID}.json" \
  2> "$EVIDENCE_DIR/seed-required-${VERSION}-${SEED_RUN_ID}.log"
podman run --rm --env-file /etc/kravhantering/db-job.env \
  --env "RELEASE_VERSION=$VERSION" \
  --env "DB_SEED_RUN_ID=$SEED_RUN_ID" \
  "$DB_JOB_IMAGE_REF" seed:optional --json \
  > "$EVIDENCE_DIR/seed-optional-${VERSION}-${SEED_RUN_ID}.json" \
  2> "$EVIDENCE_DIR/seed-optional-${VERSION}-${SEED_RUN_ID}.log"

exit
```

After bootstrap, remove `DB_BOOTSTRAP_ADMIN_USER` and
`DB_BOOTSTRAP_ADMIN_PASSWORD` from `/etc/kravhantering/db-job.env`.

## Operational Evidence

Retain both seed profiles' JSON reports and separate summaries with the
migration evidence, including failed attempts. Check the exit status and each
committed phase before continuing. See the [required-seed result contract](../../containers/db-job/README.md#required-seed-results)
for identity conflicts, uncertain outcomes and company pipeline publication.

Keep these files with the deployment record:

- deployment bundle checksum
- `DEPLOYMENT-MANIFEST.json`
- `container-stack.lock.json`
- `public/build.json`
- `release-metadata.json`
- `migration-status-before-<version>.json`
- `migration-run-<version>.json` and its `.log` summary
- `migration-status-after-<version>.json`
- `runtime-permissions-<version>.json`
- SQL backup or restore-point reference
- final `/etc/kravhantering/release.env` image refs
- readiness check results

Do not archive `/etc/kravhantering/*.env`, private keys or raw container
inspect output in general release evidence stores.

## Independent Cleanup Installation Gate

Install the host cleanup service with its separate image configuration and
verified release compatibility contract before opening normal traffic. Follow
[Release-Independent Transient-State Cleanup](transient-state-cleanup.md)
for the runtime identity, topology network, TLS, first successful run and active
schedule requirements, cleanup bounds, backlog monitoring and safe retries.
Application target activation alone does not install or start this host service.
