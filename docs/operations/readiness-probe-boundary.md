# Readiness Probe Boundary

`/api/ready` is a management probe, not a public application endpoint. The
production Nginx edge admits it only from explicitly configured probe networks.
The normal ingress firewall still controls who can reach HTTPS; this
path-specific boundary independently controls which admitted clients may run
readiness checks.

`/api/health` remains the public, dependency-free liveness check. Do not replace
it with readiness for process supervision.

AI availability does not affect either probe. Monitor and recover AI through
the separate [AI connections runbook](./ai-connections.md).

## Prepare before installation or upgrade

Create a separate probe-boundary file before rendering or installing any
production topology. Use the actual IPv4 and IPv6 source networks from which
Nginx receives monitoring traffic. For `app-node-http`, these are the canonical
client addresses resolved through the separately configured trusted-proxy
chain. For direct TLS topologies, these are the connection peers seen by
Nginx.

The file accepts blank lines, comments, and exactly one `allow <CIDR>;`
directive per entry:

```nginx
# Monitoring nodes
allow 192.0.2.40/32;
allow 2001:db8:40::25/128;
```

Host routes (`/32` and `/128`) and bounded networks are valid. Hostnames,
additional Nginx directives, and unrestricted IPv4 or IPv6 `/0` networks are
invalid. Rendering fails when the file is missing, unreadable, symbolic-linked,
empty, or malformed; there is no permissive default.

Use an absolute path to a root-owned file that is not writable by group or
others. Its parent directories must not be writable by the service account
running the topology installer. Rendering rejects files that do not meet
these requirements.

Install the file and set its path in `release.env`:

```bash
sudo install -o root -g kravhantering -m 0644 \
  nginx-readiness-probes.conf \
  /etc/kravhantering/nginx-readiness-probes.conf
sudo chcon -t container_file_t \
  /etc/kravhantering/nginx-readiness-probes.conf
```

```dotenv
NGINX_READINESS_PROBE_CONFIG_FILE=/etc/kravhantering/nginx-readiness-probes.conf
```

Keep firewall ingress and this file aligned, but do not use a broad firewall
network as a substitute for identifying the monitoring sources.

## Runtime contract

An allowed `GET` returns only `{"status":"ready"}` with HTTP 200 or
`{"status":"not_ready"}` with HTTP 503. `HEAD` returns the same status and
headers without a body. Other allowed methods return HTTP 405 without reaching
the application. A source outside the boundary receives an empty HTTP 403 for
every method, with `Cache-Control: no-store` and no authentication challenge.

The edge permits one request per second per canonical client address with an
immediate burst of five. Excess requests return HTTP 503,
`Retry-After: 1`, `Cache-Control: no-store`, and the generic not-ready body
without reaching the application.

Each application process coalesces concurrent readiness requests and caches
the completed ready or not-ready result for five seconds. The internal cache
does not change the response `Cache-Control: no-store` policy. When a fresh
check fails, inspect the application readiness warning for its check, reason,
diagnostic, request, and correlation identifiers. Dependency names and reasons
never appear in the response.

Readiness checks runtime configuration, SQL Server connectivity and runtime
identity, database migration compatibility, temporary export storage, and OIDC
discovery. A 200
confirms these checks passed; it does not guarantee every application feature
or external integration is available.

## Application SQL verification gate

Use the [application readiness dashboard](#monitor-readiness-and-traffic) for
ongoing monitoring. Use the load balancer's management interface to admit
instances after the readiness gate passes.

Production images require `DB_RUNTIME_USER` in `app.env`: the intended database
user, independently configured from the connection credential. Set the same
name in `db-job.env` for permission reconciliation. Keep each credential in its
own environment. The gate uses the application's shared DataSource inside the
running process. `DATABASE_URL` takes precedence over the `DB_*` scaffold;
changing `DB_USER` does not override a configured URL.

Before admitting user traffic, probe every new application instance from an
allowed monitoring source. Keep the load-balancer member disabled or ingress
restricted to deployment operators until readiness returns HTTP 200. A failed
or unavailable probe blocks deployment verification. Liveness alone does not
authorize traffic. This applies to external TLS, bundled TLS, and HTTP upstream
topologies, including first installation, upgrade, and recovery.

The gate checks the actual database user, original and effective login, custom
runtime-role membership, required manifest operations, and excess effective
server, database, schema, object, column, and database-user impersonation
permissions. It permits SQL Server's baseline connection and public metadata
permissions. It performs no permission repair. Manifest reconciliation by the
separate database job remains required; its success cannot substitute for this
application check.

Successful verification is retained for the DataSource and expected identity
for the process lifetime. Restart the app after changing credentials, identity,
or grants, then repeat readiness before admitting traffic. Failed checks can be
retried by readiness. Development and local-prod builds opt in by setting
`DB_RUNTIME_USER`; production builds cannot opt out by leaving it empty.

Retain the `[sql-runtime-verification] passed` record with the release's run
identifier, image identity, and readiness result. It contains the expected and
actual database user, login, database, manifest digest, and permission counts.
Failure warnings carry the reason and request/correlation identifiers. Keep
these records in restricted operator logs; the HTTP response remains generic.
Do not record connection URLs, passwords, or environment dumps.

For `sql_runtime_identity_not_configured`, set the intended user in `app.env`.
For `sql_runtime_identity_mismatch`, correct the actual connection configuration,
including any URL override. For `sql_runtime_permissions_mismatch`, have the DBA
inspect missing or excess grants and run the separate manifest reconciliation.
For `sql_runtime_verification_unavailable`, check connectivity, TLS, and database
availability without increasing the app's privileges. Restart after correction
and repeat the gate. If recovery follows started migrations, restore the complete
tested recovery set from the topology's upgrade guide; an app-image-only rollback
does not restore database compatibility.

## Roll out and verify

Render or install the selected topology only after the boundary file exists.
Restart Nginx through the normal topology target, then test from both an allowed
monitoring source and a source outside the configured networks.

From an allowed source:

```bash
curl --include --silent --show-error \
  https://kravhantering.example.internal/api/ready
curl --head --silent --show-error \
  https://kravhantering.example.internal/api/ready
```

Confirm the JSON/status contract, `Cache-Control: no-store`, and an empty HEAD
body. From a denied source, confirm every tested method returns an empty 403,
has no `WWW-Authenticate` header, and creates no application readiness log.
Send a short burst from an allowed test source and confirm excess requests have
the documented 503 and `Retry-After` response while ordinary application and
`/api/health` traffic remain unchanged.

Record the boundary networks, verification sources, response statuses, and
rollout time in the change ticket. If monitoring cannot reach readiness after
rollout, keep liveness and normal traffic available only for previously verified
instances. Keep new instances out of user traffic until readiness returns HTTP
200. Correct the probe file, reinstall the topology, and repeat verification.
Do not widen the boundary to `/0` as a recovery measure.

## Monitor readiness and traffic

Run one readiness monitor per environment and traffic pool from an approved
probe network. Use a stable operator-assigned alias for each pool and instance.
Use dedicated per-instance readiness URLs that reach the normal management
ingress. A pooled URL can report a different member's readiness and cannot
serve as a per-instance probe.

Use the load balancer's management source for traffic membership. Supply a
status URL for each configured instance. Its HTTP 200 JSON response must have
a `status` of `in_traffic` or `out_of_traffic`. If the load balancer uses a
different response format, expose this representation from a management-side
adapter that reads its current membership. Keep this endpoint on the protected
management network. Readiness alone cannot provide traffic membership. An
unreachable or unrecognized membership response shows **Unknown**.

Use this example as a starting point for the monitor configuration.

```json
{
  "environment": "production",
  "pool": "application",
  "targets": [
    {
      "name": "app-east",
      "readinessUrl": "https://app-east.manage.example.com/api/ready",
      "trafficUrl": "https://balancer.manage.example.com/members/app-east"
    }
  ]
}
```

Set `probeEnabled` to `false` to observe traffic membership while pausing an
instance's readiness probe. Restart the monitor after inventory changes. Use
HTTPS for remote endpoints, and use the configured CA trust on the monitor
host. Keep passwords, query parameters, real hostnames, and raw management
responses out of metric labels or log records.

Start the monitor from the
[matching release source](observability-provisioning.md#prepare-host-tools)
with its Node runtime and dependencies installed. Set the approved OpenTelemetry
receiver endpoint and run the monitor under the host's normal service supervisor.

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=https://otel.manage.example.com \
  node scripts/observability/readiness-monitor.mjs /etc/kravhantering/readiness.json
```

Provision **Application readiness and traffic** and **Too few ready
application instances** using the
[Grafana files for the release](observability-provisioning.md#provision-grafana).
The monitor checks readiness every 15 seconds. Latest outcomes and traffic
membership have a default freshness limit of 120 seconds. The dashboard keeps
the latest completed probe time visible for up to 24 hours. Unknown entries
identified by their reason distinguish a paused probe, a transport failure,
an unexpected response, and an edge limit. Use the selection period for the
terminal probe counts. Divide dependency, transport, and unexpected-response
failures by all completed probe attempts. A limit at the edge counts as one
completed attempt with its own outcome.

Route the enabled alert to application on-call. By default, it alerts if a
pool has fewer than one ready instance in traffic for two minutes. It counts
instances with a fresh ready result and a fresh management observation
confirming admission to the same pool. A fresh observation that shows an
instance held out of traffic contributes zero. A fresh result that confirms an
admitted instance is unavailable also contributes zero.

The count is unknown when an admitted instance has an edge-limited, missing,
stale, or otherwise unknown readiness result. The count is also unknown when
traffic membership is unknown for an active probe, or the pool has no fresh,
known traffic membership. The rule excludes a deliberately paused probe with a
fresh unknown membership result. If the load balancer reports that the paused
instance is in traffic, its readiness is unknown and so is the pool count.
An unknown count produces no page from this rule. Use the traffic and readiness
panels to investigate missing observations.

Choose the minimum, freshness limit, and pending duration for the environment.
Match the dashboard freshness to the alert freshness, and replace overlapping
rules for the same pool. An administrator or operator can pause the rule.
Pause it for planned pool retirement.

During rollout verification, use a test pool to confirm that zero ready
instances in traffic pages application on-call. With an admitted instance,
compare an edge-limited probe and missing or stale readiness with a confirmed
dependency failure. Check that only the confirmed failure contributes zero.
When ready instances return to traffic, verify the page resolves.

When the rule fires, check actual traffic membership, the readiness timeline,
and the affected instance's protected runtime warning at the observation time.
Readiness responses have a generic body. Keep individual dependency diagnostics
in the existing authorized runtime log. Use `/api/health` for a separate
liveness check. After deployment and during troubleshooting, read `status`
from the authenticated `/api/database-schema-status` response. HTTP 200 can
carry a schema mismatch. Verify the public documentation over its
[public HTTPS address](./api-docs-edge-verification.md).
