# Release-Independent Transient-State Cleanup

Kravhantering removes expired operational state independently of MCP request
traffic. Every supported production topology installs one generic systemd timer
and one one-shot cleanup container. The timer runs every five minutes with a
small randomized delay.

Cleanup covers expired export and report actor quota entries, shared model
verification attempts, AI run coordination rows, time-limited AI forensic
evidence, MCP import-validation sessions, principal creation-rate buckets and
HSA verification quota rows. All use the same runner and timer. AI
coordination rows expire at their original total deadline when not running, or
when their running lease expires, and contain no model content. The forensic
target records a metadata-only expiry event when a cleanup run detects a row
that has already expired according to SQL Server time, then purges evidence 72
hours after manual stop or expiry.

## Work Bounds and Safety

Configure these values in `/etc/kravhantering/cleanup.env`:

- `TRANSIENT_CLEANUP_BATCH_SIZE` limits one SQL deletion and accepts `1` through
  `500`; the default is `100`.
- `TRANSIENT_CLEANUP_WORK_LIMIT` limits counted cleanup work across all
  registered targets in one run and accepts `1` through `100000`; the default
  is `1000`. This counts deleted rows, or completed capture windows when that
  count is higher for a forensic-evidence batch.
- `TRANSIENT_CLEANUP_BACKLOG_TARGET` stops a target when its expired-row count
  reaches the configured value and accepts `0` through `1000000`; the default
  is `0`.

SQL Server UTC determines expiry. Batches use update locks and skip-locked
selection so overlapping executions and multiple app nodes may run safely. A
row is deleted at most once, another worker's progress is a successful no-op,
and rows whose expiry is later than the database clock are not selected.

HSA verification quota rows expire at the end of their minute-aligned
60-second window. They have no hard global row cap. For capacity planning, one
authenticated actor can create at most one actor row, 50 actor-target rows,
and 50 target rows per minute: at most 101 new rows before overlap with other
actors reduces the target-row count. Size the cleanup work limit for the rows
that can accumulate between timer runs, allowing for the five-minute interval,
scheduling delay, other cleanup targets and recovery after downtime. Monitor
backlog rather than treating the per-minute bound as expected traffic.

## Release Contract and Prerequisites

The host owns cleanup independently of the active application release. Its
selected database-job image, image lock, compatibility contract and manager
remain in the service account's private data directory. Application topology
installation, removal, upgrade and rollback do not replace these files.

Use an authenticated release archive that contains
`cleanup-compatibility.json`. This contract binds the exact cleanup image ID
and manifest digest to successful cleanup evidence for the target schema and
the selected rollback source schema. Normal release preparation automatically
selects the preceding published release with an uploaded, non-empty deployment
archive and provenance bundle, including previews, using publication time.
Drafts, incomplete asset uploads and the target release are excluded. Asset
availability only makes a release eligible for selection; provenance and
compatibility checks must still pass. A rerun of an already published target
selects its eligible predecessor rather than a later release. Retain
the authenticated source archive with the generated `cleanup-source.json` and
`cleanup-compatibility.json` recovery records.

Every scheduled run compares the live schema and cleanup table definitions
with the released evidence before mutation. A source schema without a target's
table must have a verified `not_applicable` result in the compatibility matrix.
Partial schemas and missing evidence fail verification.

### Explicit Source Override

An operator who needs a different source can request it through the
`cleanup_source_release` input on the trusted Container Release workflow:

```bash
gh workflow run container-release.yml --ref main \
  -f cleanup_source_release=vSOURCE_VERSION
```

Leave the input empty for the automatic previous eligible release. An explicit
source without the required uploaded assets fails selection. The override
selects a candidate; it does not approve rollback. The selected published
release must pass artifact, schema, cleanup and scheduled-rollback
verification before packaging. A missing source or failed check stops release
preparation; it does not fall back to another release or silently omit source
verification.

Use only the resulting authenticated release and its generated compatibility
contract. Changing a release pointer or editing a lock on an installed host
does not make that release eligible. The retained manager's `verify-transition`
command still requires the exact source archive and image-lock identity recorded
by successful verification.

The same prerequisites apply to `app-node-tls`, `app-node-http` and
`single-node`:

- Run the retained manager as the rootless `kravhantering` service account with
  lingering enabled and the normal cgroup and journal limits in force.
- Prepare `/etc/kravhantering/cleanup.env` from the released template. Set the
  dedicated cleanup database connection and cleanup bounds. Supply the cleanup
  credentials through the site's normal secret management process. If the file
  sets `DATABASE_URL`, use the dedicated login in that URL because it takes
  precedence over the individual connection settings. Keep the application,
  migration, OIDC and MCP credentials in their own configuration.
- Keep SQL encryption enabled and certificate verification enabled. Both
  app-node topologies use the existing app egress network and the trusted SQL
  endpoint. Single-node uses the existing database and egress networks, the
  internal SQL hostname and the mounted `/etc/kravhantering/tls/ca.crt`.
- Prepare `/etc/kravhantering/cleanup-release.env` from its released template.
  Select `TRANSIENT_CLEANUP_IMAGE_REF` independently of the application's
  `DB_JOB_IMAGE_REF`. It must resolve to the cleanup release's locked database
  job image. Site mirror tags are allowed only when they resolve to that exact
  identity.
- Keep both configuration files root-owned, service-group-readable and mode
  `0640`. Retain the cleanup image locally, including during application image
  pruning and disconnected recovery.

Before resuming cleanup after migration or restore, the DBA must map a
dedicated login to the database user `kravhantering_cleanup` with default schema
`dbo`. Use a login with no administrative privileges or database role
memberships. Run `sqlserver/cleanup-permissions.sql` from the authenticated
deployment bundle in the selected database. The script grants metadata
visibility to verify cleanup tables and prove absence on older schemas. It
grants read access to the migration history for the schema check and data
access to the cleanup targets present in the database.

During an upgrade from shared credentials, pause cleanup, prepare the
dedicated user, and update the cleanup environment. Remove the previous grant
to the application's runtime role if it was applied:

```sql
REVOKE VIEW DEFINITION FROM [kravhantering_runtime];
```

After a restore, check the dedicated user's login mapping and rerun the grant
script. Check whether the restored database returned the old database-scope
`VIEW DEFINITION` grant to the application role. If so, run the same
`REVOKE` statement before restarting the application and resuming cleanup.
Verify application readiness and confirm the first scheduled cleanup run
succeeds.

## Installation and Explicit Image Update

Set `CLEANUP_RELEASE` to the extracted, authenticated cleanup release directory
and `TOPOLOGY` to the installed topology. Complete the normal topology host
verification and install its networks before cleanup activation.

```bash
sudo -iu kravhantering
CLEANUP_RELEASE=/opt/kravhantering/releases/RELEASE_DIRECTORY
TOPOLOGY=app-node-tls

"$CLEANUP_RELEASE/bin/kravhantering-cleanup.sh" install \
  --bundle "$CLEANUP_RELEASE" --topology "$TOPOLOGY"
MANAGER="$HOME/.local/share/kravhantering/cleanup/current/manager.sh"
"$MANAGER" resume
"$MANAGER" status
```

`install` preserves an existing installation. For a reviewed image update, set
the independent image selection to the new locked image, then run `update`
from that release with the same bundle and topology arguments. Verification
runs before installed units change. The rendered container pins the image ID
and uses `Pull=never`; subsequent movement of a tag cannot change scheduled
code. Prior generations remain available until full uninstall.

Installation and update leave activation to `resume`. It verifies the retained
image selection, starts the one-shot service, checks its successful result and
only then enables the five-minute timer. A failure blocks operational handoff.

When moving from application-owned cleanup, stop and disable the old timer and
wait for its one-shot service before migration. Use the current application
helper to install its topology; it removes stale application-owned unit files.
The independent host units have distinct names, so an older application helper
cannot delete or replace them.

## Verification and Monitoring

```bash
"$MANAGER" status
journalctl --user -u kravhantering-host-cleanup.service \
  --since=-30min --no-pager
```

Each target emits `kind`, `outcome`, `expired_row_count`,
`expired_stored_bytes`, `oldest_expired_age_ms`, `deleted_rows`,
`deletion_count_status`, `remaining_expired_row_count` and `duration_ms`.
`remaining_oldest_expired_age_ms` measures the oldest remaining item at
the final inspection. Older cleanup images can report the remaining count
without the final age, which Grafana shows as unknown for a nonempty backlog.
`deleted_rows` retains the target's acknowledged batch counts. Interpret
`deletion_count_status` as follows:

- `complete`: every attempted batch returned its count. This does not mean
  that all expired data is removed. Forensic cleanup retains its existing
  count of evidence deletions or completed capture work.
- `incomplete`: a target could not be inspected or verified. The run total
  covers only the targets that could execute.
- `uncertain`: a batch failed before its result was received. Earlier
  acknowledged counts remain available, but the failed batch can have committed
  additional work. Do not derive an exact deletion total from backlog changes;
  other workers and new expirations can also change the backlog.

An absent target reports
`not_applicable` with zero deletions and null backlog values. All of its tables
must be absent; partial schemas, views in place of tables, hidden metadata,
missing columns, permission errors and connection errors remain failures.
The observed applicability must also match the released schema evidence.

A target failure emits `target_execution_failed`. A connection, configuration,
contract or runner failure emits `runner_execution_failed`. Events do not
contain stored tokens, hashes, destinations, payloads, validation or execution
results, forensic evidence, identities or raw database errors. The schema
verification command adds only a schema head and aggregate outcomes.

The run event also reports `reporting_outcome`. A reporting failure preserves
the known execution result and counts, continues independent targets, and
returns a nonzero command status. A failed reporting destination can lose events,
including the final run event. Use the service exit status as well as its logs.
A connection-close or later command failure retains acknowledged counts in the
failure event; a nonzero exit status does not establish rollback.

Shared model verification attempts expire after 15 minutes. Cleanup skips
rows locked by an admitted save transaction, even after expiry. Their backlog
counts and stored-byte totals exclude locked rows during inspection; a later
run observes rows restored by a rolled-back save transaction.

A successful bounded run can leave a backlog. Check that the remaining count
and oldest age decrease over successive schedules and that the next timer
execution is scheduled. Investigate a growing backlog or any failure. No MCP
or other request traffic is needed for scheduled progress.

### Connect Scheduled Cleanup to Grafana

Provision the **Kravhantering scheduled cleanup** dashboard and its two
alert rules using the
[Grafana files for the release](observability-provisioning.md#provision-grafana).
Run `scripts/observability/cleanup-monitor.mjs` from the
[matching release source](observability-provisioning.md#prepare-host-tools)
with its runtime dependencies installed. Run one monitor per cleanup host
in the same systemd user manager as the cleanup timer. The
monitor reads the timer and journal with that account. It does not need SQL
access. Set `OTEL_EXPORTER_OTLP_ENDPOINT` to the site's approved metrics
collector and pass the private configuration file as its only argument.

```json
{
  "environment": "production",
  "host": "cleanup-primary",
  "unit": "kravhantering-host-cleanup",
  "intervalSeconds": 300,
  "graceSeconds": 100,
  "windowSeconds": 900
}
```

Use a short, stable host label approved for operational dashboards. Match
the interval to a UTC-aligned calendar schedule. The standard timer runs
every five minutes. Allow for its 30-second accuracy and up to 60 seconds
of randomized delay when choosing the grace period. If a site changes its
timer, update the monitor configuration at the same time. Set the rolling
window long enough to cover the repeated-failure threshold and retain the
journal for at least the window plus one schedule interval.

Compare the expected slot, actual service start, timer triggers, latest
service exit, and target backlog. The technical failure denominator is all
completed service invocations in the configured rolling window. The monitor
uses each invocation once, including services that fail before writing a
cleanup terminal record. Missed starts are shown against the expected slot.
Missing final records, missing measurements and stale source polls appear
as unknown. The dashboard uses a 45-second source freshness limit. It retains
the last observation time while the receiver still holds that sample.

Use the timestamp, host and configured service to narrow the protected
journal. Only authorized operators may read individual journal records.
The shared receiver gets bounded labels, time values, outcome codes,
aggregate counts and the oldest age for each approved target.

Route missed starts and failed services to operations. Route two or more
failures in the rolling window or an oldest remaining age above one hour to
platform on-call by default. Review the thresholds and grace periods for the
site, confirm receipt at both destinations and replace overlapping alerts.
An administrator or operator can pause these enabled rules during planned
maintenance and resume them after checking the timer, service and backlog.

### Follow Other One-Shot Jobs

For a database job, join the service exit status to the protected JSON
produced by `db-job migrate --json`. Check preflight, execution,
final schema and permission status against the selected operation. For
release jobs, match the recorded exit status to the saved job run and
its step output. The deployment operator can follow the failed step from
that evidence.

For HSA certificate renewal in development, use the development
provisioner's service result and protected journal at the run time. Check
the provisioner's recorded certificate verification when it is available.
Report the renewal outcome as unknown when there was no observation and
report replacement as unknown when the run has no replacement evidence.

## Upgrade, Rollback and Recovery Set

Before downtime, verify that the selected cleanup release covers both the
source schema and the target schema. Preserve its installed generation,
configuration, image, authenticated archive, source-release locks and complete
compatibility evidence alongside the application recovery set. Do not prune
these assets when changing the active application release.

After installing the compatible cleanup release, verify the exact authenticated
source artifacts before downtime:

```bash
"$MANAGER" verify-transition \
  --source-bundle "$SOURCE_RELEASE" --source-archive "$SOURCE_ARCHIVE"
```

`SOURCE_RELEASE` is the extracted, authenticated source release directory.
`SOURCE_ARCHIVE` is its retained authenticated archive. This check rejects an
undeclared source or a mismatched archive or image lock.

After traffic is quiesced, stop scheduled and in-flight cleanup before any
migration, restore or other persistent-state mutation:

```bash
"$MANAGER" pause
```

Pause also stops any application-owned cleanup from an eligible older release.
It disables the host timer and stops the current run, so a host restart
does not silently release quiescence. Apply the normal application transition
or restore procedure. Application removal and activation leave the cleanup
selection intact. If an explicit compatible cleanup update is required, keep
traffic blocked while performing it.

Check the cleanup login mapping and apply its grants in the restored or
migrated database. Revoke the old database-scope metadata grant if the restore
returns it to the application role. Verify application readiness. Then run
these commands before operational handoff:

```bash
"$MANAGER" resume
"$MANAGER" status
```

Require a successful one-shot result and an active next schedule on the
restored or migrated database. An unsupported schema or a target whose
applicability differs from the evidence fails before that target can mutate
state. Do not release quiescence after a failure.

After an eligible rollback to an application without its own cleanup command,
the retained host service continues on its normal schedule. Do not remove its
timer, select the older application's database-job image or arrange recurring
manual purges. Deleted expired rows are not restored by changing the cleanup
image. Normal schema rollback and application retention rules still apply.

## Failure Recovery

Correct the image, configuration, metadata visibility, runtime permissions,
network or TLS fault using the retained cleanup release. Inspect aggregate
outcomes; do not inspect or copy transient table contents. A failed update
before unit installation preserves the active units. If installation fails
partway through, keep traffic quiesced and repeat the explicit update from the
retained compatible release and image lock, then run `resume`.

For an isolated failed scheduled run:

```bash
"$MANAGER" retry
```

Retry uses the same verified service and work limits. Completed batches remain
committed, and subsequent runs continue from the remaining backlog. Overlapping
hosts and manual retry remain idempotent and concurrency-safe. Do not repair
this condition with unbounded SQL deletion.

For an uncertain batch result, let the next verified scheduled run inspect the
remaining expired data and apply the target's normal cleanup rules. This is
safe target-specific recovery; it does not reconstruct an exact total for the
earlier run. If final backlog inspection fails, the remaining count is null
while acknowledged deletion counts remain available. Correct any persistent
inspection or reporting fault and confirm a later successful service result.

## Disconnected Hosts

On a connected preparation host, pull the exact cleanup release image and use
its retained image helper with `--topology cleanup`, its image lock and
`cleanup-release.env` to export an image bundle. Transfer that bundle with the
authenticated cleanup release and source recovery artifacts. On the production
host use the same helper selection to `load`, then `verify` before installation
or update. Export and load use the independent cleanup reference; they do not
select the active application's database-job image. Keep the verified local
image available after application rollback.

## Full Uninstall

Full host removal explicitly removes cleanup before database or network
removal. Application release rollback must never use this command.

```bash
"$MANAGER" uninstall
```

This disables the timer, stops the one-shot service, removes the host units and
retained manager generations, and reloads systemd. Shared images and application
data remain under the normal host uninstall procedure. Remove the two protected
cleanup configuration files and retained transport artifacts under site policy.
