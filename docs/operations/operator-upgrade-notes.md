# Operator Upgrade Notes

This file records release-specific actions that production operators must know
before upgrading Kravhantering. Use it together with the RHEL production upgrade
guide for the deployed topology and the GitHub Release notes for the target
version.

Read the entries between the installed and target releases. Each dated section
describes that release boundary; later entries can replace earlier requirements.
Use the target release's upgrade guide for the supported upgrade path and
current procedure. Unreleased notes apply only when deploying the unreleased
changes.

## Unreleased

### Provision monitoring for the release

Use the [monitoring provisioning guide](observability-provisioning.md) to
find release-matched Grafana files and prepare the host monitoring tools.

### Application readiness monitoring

Configure one readiness monitor per traffic pool from the approved probe
network. Connect each instance to the load balancer's management status
source. Provision the readiness dashboard and its enabled alert. Set the
environment's freshness limit and minimum number of ready instances in
traffic. Verify that the alert reaches application on-call when the load
balancer holds all active instances out of traffic. Confirm that an edge-limited
probe for an admitted instance leaves the pool count unknown. Follow the
[readiness monitoring procedure](readiness-probe-boundary.md#monitor-readiness-and-traffic).

### CSP collector and edge monitoring

Approve the nginx CSP completion stream for Operations and provision the
collector dashboard. Provision the CSP report dashboard and its separate
datasource for approved Security log readers. Verify the request and report
populations separately with the procedure in
[CSP violation reporting](csp-reporting.md#monitor-the-collector-and-the-protected-receiver).

### Scheduled cleanup monitoring

Run the cleanup monitor with the user that owns the host cleanup timer
and has access to its journal. Provision the dashboard and route the
enabled rules to operations and platform on-call. Align the window and
grace period with the host timer and replace overlapping alerts. Earlier
cleanup images can leave the age of a nonempty backlog unknown. See
[Scheduled cleanup monitoring](transient-state-cleanup.md#connect-scheduled-cleanup-to-grafana).

### AI control monitoring

Provision the AI controls dashboard and route the enabled active-profile
rule to the product administrator and AI service owner. Replace overlapping
active-profile notifications. Group by environment, service and run type.
Use the approved Security log and AI-forensic evidence access for
individual safety checks. See
[AI control monitoring](ai-control-monitoring.md).

### Administration write monitoring

Provision the administration dashboard and its enabled alert. Route the
rule to application on-call, adjust its threshold and window for the
environment, and replace overlapping rules for the same operations.
Keep the SQL reference lookup and Action log under their approved roles.
Follow [administration monitoring](write-observability.md#monitor-administration-writes).

### MCP tool monitoring

Provision the MCP tool dashboard and active alert in Grafana. Set the
threshold and window for the environment, route alerts to the integration
on-call destination and confirm receipt for latency and technical failures.
Match any notification policy on environment, service and tool. The alert
description carries the stage to check first. Check the dashboard's
observation age and give authorized support access to the approved log and
trace receivers. Follow [MCP tool monitoring](mcp-tool-observability.md).

### AI run monitoring

Provision the AI runs dashboard and its two enabled runtime rules. Deploy
the rules with the matching application version. Verify that an authentication
failure that opens the breaker sends one notice to both owners. Verify that
an independent breaker opening reaches the AI service owner. Replace
overlapping rules and verify receipt in the deployment's configured channels.
Follow
[AI run monitoring](ai-connections.md#ai-run-dashboard).

### Interactive login monitoring

Apply the database migration before verifying the dashboard. The runtime
role needs access to the transient login observation store. Run the usual
runtime permission reconciliation and confirm a fresh store sweep appears
in Grafana. Provision the interactive login dashboard and confirm both an
allowed and a denied sign-in. If the identity provider supplies approved
MFA measurements, verify that their environment matches the application
selection. Follow [interactive login monitoring](interactive-login-observability.md).

### HSA verification monitoring

Provision the HSA verification dashboard and rules. Route the first quota
coordination failure to operations and sustained impact to the application
on-call destination. Replace overlapping quota and lookup alert routes.
Set the response time, failure count and evaluation windows for the
environment. Verify both routes and access to the protected correlation
record. Follow [HSA verification monitoring](hsa-verification-observability.md).

### Verify telemetry delivery from Admin Center

Use a role-protected Grafana with approved Prometheus, Loki and Tempo data
sources and supply its read credential to the application. Provision the
separate synthetic Security log lookup credential in the platform log service
and application. Route the default Security log delivery rule to the platform
on-call destination. See [Verify delivery](platform-logging.md#verify-delivery).

### Verify private governance telemetry delivery

When private governance export is configured, the application also needs a
read credential from its private Grafana to confirm final receipt. Keep that
credential and the private data sources separate from shared operations.
Verify the private probe handoff and receipt for metrics, logs, and traces in
Logging. Have the authorized governance operator check actual private batch
handoffs with the private journal credential. Follow the
[private delivery verification procedure](governance-observability.md#verify-private-delivery).

### Application access monitoring

Provision the application access dashboard and route the enabled access
rule to the application on-call destination. Match notification policies on
environment, service and access path. The stage appears in the notification
description. Set the window, threshold and pending duration for the
environment. Confirm receipt in development and verify that authorized
readers can access the Security audit log. Follow
[application access monitoring](access-observability.md).

### Requirements Library monitoring

Provision the Requirements Library dashboard and its enabled opening
failure rule with the matching application release. Route the rule to
application on-call. Set the threshold and window for the environment and
replace overlapping opening failure rules. During rollout, use the
dashboard to review server failures from earlier releases. The updated
rule uses the terminal server failure marker from the matching release.
Confirm receipt with failed openings in development and compare browser
and server outcomes for the affected release. Browser reports from tabs
loaded before release attribution was available appear under the `unknown`
release during the rollout. Follow
[Requirements Library monitoring](library-observability.md).

### Platform logging settings

To enable the new Logging panel, run the platform collector with the approved
source selectors, a private state directory, and dedicated reader credentials.
Configure the app server connection and verify access and the default retention
for each source. Give the separate private journal credential only to operators
who can read all selected sources. Verify that an approved operator can open a
restricted record and that a product administrator and an operations reader
cannot discover it. Follow the [platform logging guide](platform-logging.md).

### Protected governance monitoring

Provision a private receiver and Grafana data sources before enabling governance
monitoring. Give access only to readers approved for access review, privacy,
archive, and retention. Verify an approved reader can open each source and a
common operations reader is denied. Follow
[protected governance monitoring](governance-observability.md).

### Report and export monitoring

Provision the report dashboard and its three rules. Match `receiver` within
`area=generated_output` to route repeated report failures to
`application_on_call` and storage or quota coordination to `operations`.
Use environment, service, report family and format to group report alerts.
Set the windows and thresholds for the environment. Replace duplicate quota
and temporary storage rules. Keep restricted export observations in the
protected journal and verify them with approved readers.
Provision the updated dashboard and rules with the new application version.
Verify a zero count for a quiet report family with current metric delivery.
Follow [report and export monitoring](capacity-management.md#reports-and-exports-in-grafana).

### Capacity monitoring

Keep local capacity JSON collection active after you verify OpenTelemetry
export. Remove the retired capacity JSON disable setting from the deployment.
Check retention and access to the local service journal independently of the
collector. When export is enabled, verify the configured environment and
receiver aliases and check the latest handoff for each signal in the journal.

### Requirement import monitoring

Provision the import dashboard and active import rule in Grafana. Route the
rule to the application on-call destination and set the window and threshold
for the environment. The rule combines technical failures at different
stages for each operation and entry point. Route and group by environment,
operation and entry point where needed. Verify receipt with controlled
failures at different stages of an import. Check access to the Action log
and protected import diagnostics before advising support to investigate an
uncertain import. Follow
[requirement import monitoring](import-observability.md).

### Review decision monitoring

After rollout, confirm that Grafana receives the deviation and improvement
suggestion operations. Verify that designated support staff can check the
saved decision in the protected review flow and that an authorized Action
log reader can corroborate a library decision. Follow
[review decision monitoring](write-observability.md#verify-a-review-decision-after-an-interrupted-response).

### Stewardship monitoring

After rollout, verify that Grafana shows stewardship operations in the
server attempt dashboard. Confirm that an authorized support reader can
compare a saved RFI list lock with its revision in the Action log before
advising a retry. Follow the
[stewardship monitoring guide](stewardship-observability.md).

### Specification saves and requirement publication

After rollout, set the environment name for write observations. Provision
the dashboard and publication alert in Grafana. Route the rule to the
application on-call destination, set the thresholds for the environment, and
confirm receipt.

During rollout, verify one completed attempt for each REST save to a
specification's own details. Confirm that operators can read the response and
write outcomes in the dashboard. Keep the save error reference and UTC time
searchable in the restricted diagnostic stream. Check that the shared
dashboard hides the details of individual saves. Give support access to the restricted write diagnostics
through the approved role. Follow [write monitoring](write-observability.md).

After rollout, check that the write dashboard receives separate list,
detail, specification mutation, and bulk deviation observations. Verify
that operations can follow a bulk deviation observation to the applicable
server attempts and that support can inspect saved changes with the approved
role. Confirm that shared views contain counts and fixed outcomes.

### Runtime diagnostic tools

After you deploy the new release images, you can use curl and RPM again in
application and HSA containers. You can also keep using host diagnostics.
Apply security updates by deploying the complete release images.

### JSON request body limits

Before rollout, align external ingress limits with the application. Ordinary
JSON mutations accept 256 KiB. Logging retention, Logging delivery tests,
browser reports, HSA-id prefix lists, co-author updates, visibility rules,
import, AI and MCP have separate limits. Check the largest supported request
for each flow after rollout. See the
[request body limits](./capacity-management.md#json-request-body-limits).

### Bundled Keycloak image update

If you use the bundled identity provider, make the target release's Keycloak
26.8.2-4 image available to the deployment host before rollout. Check whether
any site-specific provider uses Guava to deserialize untrusted Java data.
The security assessment assumes the standard providers and the system Java
trust store. Review changes to either before rollout. After replacement,
verify sign-in, token refresh, sign-out, and administrative access.

### Action log time filters

If an integration queries the Action log on a server outside UTC, check how
it sends the `from` and `to` bounds. JSON and CSV requests now interpret
offset-free date-times as UTC. Clients that send local times should include
the offset for the event date or convert the bounds to UTC to keep the same
interval. See the [Action log guide](../security-privacy/audit-log.md).

### Dedicated SQL identity for scheduled cleanup

Before rollout, pause scheduled cleanup and prepare its dedicated database
identity. Update the cleanup connection to use that identity. Remove the
cleanup metadata grant from the application's runtime role if it was applied.
After migration or restore, check the cleanup identity and apply its grants.
Revoke the old database-wide cleanup metadata grant if a restore returns it
to the application's runtime role. Verify application readiness before you
resume cleanup. Then verify a successful scheduled cleanup run. Follow
[Transient state cleanup](transient-state-cleanup.md).

### SQL Server CU11 image and recovery monitoring

The bundled database uses SQL Server 2025 CU11, build 17.0.5065.9. Before
rollout, verify that the deployment host can load the new image. Its OCI layers
use zstd compression. For disconnected sites, test archive import and verify
the image identity before the maintenance window. Back up the database and
retain the tested recovery set. After replacement, verify the engine build,
database readiness, and application reads and writes before opening traffic.

If the installed source uses CU10, review external monitoring that queries
active database requests during recovery. Avoid these queries during recovery
or apply the mitigation in the
[CU10 known issues](https://support.microsoft.com/en-gb/servicing/sql/sql-server-2025/cumulative-update/kb5125471-cu10).
Confirm that databases complete recovery before normal monitoring resumes.

### Scheduled cleanup evidence

Update cleanup monitoring to retain deletion-count status and reporting outcomes.
A successful bounded run can leave expired data for later schedules. A failed
batch can commit work before its response is lost, so reported counts can cover
only acknowledged work. A later command failure also preserves completed work.

Check service exit status as well as logs. Reporting failures now return a
nonzero command status while independent cleanup targets continue. Correct
persistent faults and verify the next scheduled run. Use the retained cleanup
service and its normal bounds for recovery.

### SQL failure references

Update REST and MCP error consumers to retain the safe message, correlation
reference, error code and timestamp. SQL failures now use a distinct error
category. Keep the full reference when passing a failure report to operators.

After rollout, verify that displayed references can be found in the restricted
application log stream, including when database query logging is disabled.
Follow [SQL failure references](sql-error-references.md). Check saved state
before repeating a write with an uncertain outcome; a failed response does
not prove rollback. Keep operational diagnostics separate from the Action log
and Security audit log.

### Application SQL identity verification

Before rollout, configure the intended database runtime identity in the
application environment as well as the database job environment. Keep the
credentials separate. Check any explicit connection URL because it takes
precedence over individual connection settings.

Keep user traffic closed until each new application instance passes readiness.
Readiness now rejects an unexpected database identity, missing or excessive
permissions, and results that cannot be verified. Retain the application
verification evidence with the release record. After a correction, restart the
application and repeat verification before opening traffic. If migrations have
started and recovery is needed, use the complete tested recovery set.

### Bulk needs-reference updates

Before rollout, update any integrations that assign needs references to
multiple requirement applications. Send the reviewed needs-reference value
for each selected application with the update. Requests without this
information are rejected.

After rollout, reload specification editors that were open before the upgrade.
If a selected needs reference has changed since review, the complete update
is rejected. Review the selection again before submitting another update.

### Reviewed personal data erasure

Update privacy API clients before rollout. Include selected actions in the
preview request and execute with the same choices and replacement details.
Create new previews after upgrade. Changed records or relevant values require
another preview even when the displayed counts and labels remain the same.

Erasure can block competing writes while it checks and applies the reviewed
request. Schedule it when affected data is stable. If the response is lost,
inspect saved data and the Action log before repeating the operation. Action
summaries count preview occurrences, not physically deleted rows.

### Built-in specification lifecycle statuses

Before rollout, update administrative automation that deletes the built-in
specification lifecycle statuses for procurement, implementation, development
or management. The application rejects these requests with a conflict response,
even when the status is unused or renamed. Preserve these identities and use
the supported name-editing action to change their Swedish and English labels.
Custom statuses can still be deleted when no specification references them.

### Migration outcomes and optional omissions

Update deployment result consumers for versioned migration results. Keep each
attempt's result and separate summary with the release evidence, including
failed attempts. Publish the summary with a link to the saved detail. A later
no-op must not replace an earlier omission report.

Optional addition conflicts preserve existing data and can complete with
omissions. They do not retry automatically, even after the conflict is removed.
Review omitted entries with the administrator. Adding one requires a deliberate
later migration or a supported administrator action.

A permission failure can follow committed migrations. Check each phase and
the exit status; do not assume the deployment rolled back. Inspect saved state
when the outcome is unknown. Keep the tested recovery set and restore procedure
for failures after migrations start.

### One-time starter catalogs

Fresh installations must complete optional catalog initialization after
migrations and required reconciliation, before traffic is admitted. Retain
its result and summary with the deployment evidence. Resolve reported conflicts
before retrying; inspect saved state when a transaction outcome is unknown.

Upgrades preserve missing starter entries and administrator edits. The
transition marks existing installations complete without refilling omissions.
Do not clear initialization history to restore defaults. Keep the tested
recovery procedure for failures after migrations start.

### Required seed reconciliation

Required reconciliation stops and rolls back on conflicting required
identities. Review the reported record and resolve its identity with the
application administrator before retrying. Saved settings and supported
presentation edits are preserved. AI standard-term adoption also preserves
the administrator's active state and direction.

Retain the versioned seed report and separate summary with deployment evidence.
Check each phase and the exit status: required records can commit before a
later browse-access failure. If the transaction outcome is
unknown, inspect saved state before retrying. Keep the tested recovery procedure
for failures after migrations start.

### Archive export and disposal

After rollout, create a new archive export before disposal. Confirm that
unchanged content can be disposed of and that a change to preserved content
requires a new export. Export and disposal can block competing changes or be
rejected during concurrent work. Schedule disposal when affected content is
stable. Officers remain responsible for keeping exported files.

If a disposal response is lost, inspect the saved run and Action log before
repeating the operation. A missing response does not prove rollback. Export
proof remains valid for 15 minutes in one application process and is consumed
by an execution attempt; restart, another process or rollback can require a
new export. Keep recovery procedures aligned with these limits.

### Application changes and audit history

After upgrade, verify that a saved application change has its matching Action
log entry and that Security audit log events reach the configured collector.
Required Action log history commits with the related database change. If the
application cannot save required history, it rolls back that change.

Review incident and retry procedures before rollout. A failed or interrupted
response does not prove rollback. Check the saved state and its Action log
entry before repeating the operation. Security audit log success is emitted
only after confirmed commit, but external delivery remains best effort. A
missing external success event does not prove that the change failed.

## v0.10.0 - 2026-11-14

### Bundled identity provider upgrade

If you use the bundled identity provider, back up its database and configuration
before upgrade. Stop all identity-provider nodes before starting the new version;
do not mix old and new nodes in a rolling upgrade. Check database migration
output and index creation, then verify login, token refresh, logout, and
administrative access before reopening the service.

Review custom clients that call the identity provider's administration API.
Assign the `kc-admin-api` client scope to each custom client as a default or
optional scope. Clients with an optional scope must request it. The built-in
administration client receives the scope automatically. Check custom
identity-broker settings against the
[vendor migration guide](https://www.keycloak.org/docs/26.8.2/upgrading/)
before rollout.

### SQL Server recovery monitoring

The bundled SQL Server CU10 image has a known issue with request-monitoring
queries during database recovery. Before rollout, review external monitoring
that queries active database requests. Avoid these queries during recovery or
apply the mitigation in the
[CU10 known issues](https://support.microsoft.com/en-gb/servicing/sql/sql-server-2025/cumulative-update/kb5125471-cu10).
Confirm that databases complete recovery before normal monitoring resumes.

### Runtime security updates

Deploy the complete new release images to receive the Node.js and operating
system security fixes. Restarting existing containers does not apply these
fixes. For disconnected sites, transfer and verify the new images and matching
release locks before rollout. Check the release vulnerability evidence before
deployment.

Application and HSA runtime images temporarily exclude curl and
package-management tools. A later release will restore these tools after the
upstream runtime image includes the Kerberos security fix and the temporary
removal is no longer needed. Until then, move custom diagnostic or maintenance
commands that need these tools to the host before rollout. Apply security
updates by deploying complete rebuilt images; package installation inside a
running container is unavailable during this period.

### Generated download size

Before rollout, update external clients that require `Content-Length` for
Requirements Library or specification CSV, Action-log CSV, requirements-list
PDF, or privacy exports. The secure application runtime removes this
HTTP framing header. Use `X-Generated-Output-Bytes` to check the completed
file size before HTTP compression. Compare this value with the downloaded
file size after decompression. Verify complete downloads after upgrade.

## v0.9.1 - 2026-09-28

### libxml2 security update

Deploy the complete new release images to receive the libxml2 security fixes for
CVE-2026-74860 and CVE-2026-86140. Restarting existing containers does not apply
the fixes. For disconnected sites, transfer and verify the new images and
matching release locks before rollout. Check the release vulnerability evidence
before deployment.

## v0.9.0 - 2026-09-23

### curl security update

Deploy the complete new release images to receive the curl security fix for
CVE-2026-8458. Restarting existing containers does not apply the fix. For
disconnected sites, transfer and verify the new images and matching release
locks before rollout. Check the release vulnerability evidence before deployment.

## v0.8.1 - 2026-09-18

### OpenSSL security update

Deploy the complete new release images to receive the OpenSSL security fix for
CVE-2026-14456. A restart of an existing container does not apply the fix. For
disconnected sites, transfer and verify the new images and matching release
locks before rollout. Check the release vulnerability evidence before deployment.

### Requirement removal through REST and MCP

Before rollout, coordinate REST and MCP clients that remove requirements from
specifications. Removal now requires usage status Included for every selected
requirement, whether a requirement application or a local requirement. This also
applies to editable agreement drafts. If any selected requirement has another
status, the entire request is rejected without partial removal. Clients must
refresh the selected requirements and review their status before retrying.
Existing permission, agreement lock and deviation rules still apply.

### Deviation approval validity

Stop write traffic and drain application nodes before the database upgrade. Keep
all nodes on the same release: previous releases do not enforce approval expiry
or replacement. Keep a tested backup with the matching application release.
Recovery must restore both; removing the new decision terms loses evidence.

Existing approvals keep their recorded decisions and have no calendar end date.
Only the most recent approval for the same reviewed content can give permission.
No scheduled job is required. Verify approval expiry, responsible-person
closure, archive export and actor anonymization with the runtime database role
after upgrade. Coordinate consumers of Full CSV and specification reports:
approval outcomes and current permission are now reported separately.

<!-- operator-upgrade:source issue-1323 start -->

### Whole-specification agreements and preserved history

Stop write traffic and drain all application nodes before the database upgrade.
Do not run the previous and new releases together: the previous release can read
historical requirement versions as current work. Apply the new runtime database
permissions before starting the application. Keep a tested database backup with
the matching application release. Recovery after agreement history is recorded
requires both; a schema rollback cannot preserve the new history.

Existing specifications remain editable working sets until their first agreement
is confirmed. After upgrade, verify agreement access with the runtime database
role. Verify that current and pending agreements are protected from retention,
that archives contain the full retained agreement and deviation history, and
that privacy export and anonymization include the new agreement actors.

Coordinate external clients that edit requirement applications or handle
deviations. They must use the selected agreement context, handle locked content
and pending agreement conflicts, and use returned application identities after
content changes. Pending deviations require explicit cancellation with a reason.
Verify that reports identify the selected agreement and use its preserved
content and follow-up. No additional service or scheduled job is required.
<!-- operator-upgrade:source issue-1323 end -->

## v0.7.0 - 2026-09-13

### Release delivery and recovery

Release maintainers must commit required operator guidance with each source
change. Check the complete guidance on the release page and in the downloaded
deployment archive before rollout. For a preview of documentation-only changes,
request a manual preview from current main. Check image publication, release
page publication and asset delivery separately. Publication does not confirm
environment deployment.

For failed delivery, inspect remote content and rerun failed jobs for the
original source. Preserve matching published content. Resolve conflicts manually
before retrying. Keep the operator-note credential for stable archival.

<!-- operator-upgrade:source pr-1240 start -->
Before the upgrade, back up the Keycloak database. If a custom realm uses the
deprecated client-initiated account-linking endpoint, migrate the integration to
Application Initiated Actions. Keycloak 26.7.2 disables the legacy endpoint by
default. If rollback is required after Keycloak updates its database, restore
the prior database backup. Do not expect Keycloak database changes to roll back
in place.
<!-- operator-upgrade:source pr-1240 end -->

<!-- operator-upgrade:source pr-1242 start -->
- Before rollout, make the SQL Server 2025 CU8 image available in the deployment
  registry or disconnected bundle. Preserve the existing database volume when
  the container is replaced.
- After rollout, verify that SQL Server reports build 17.0.4075.5. Complete the
  database health, backup, and recovery checks, and review the CU8 known issues
  before production rollout.
<!-- operator-upgrade:source pr-1242 end -->

<!-- operator-upgrade:source pr-1266 start -->
Before the upgrade, back up the Keycloak configuration and database. Review
custom realms and integrations that use reserved Keycloak claim prefixes,
overlapping authorization and permission-ticket claims, OIDC redirect or
post-logout URIs that contain response parameters, or organization invitation
links. Update affected configurations and integrations before rollout. If
rollback is required after Keycloak updates its database, restore both the
previous Keycloak installation and its matching database backup. Do not attempt
to roll back database changes in place.
<!-- operator-upgrade:source pr-1266 end -->

<!-- operator-upgrade:source pr-1307 start -->
Before upgrade, stop or drain all application nodes. Apply the database
migration and reconcile runtime permissions before starting the new release. Do
not mix this release with versions that use per-node HSA verification counters.
Only roll back to a release that already supports the global quota; otherwise,
keep traffic drained and forward-fix. After rollout, verify SQL and migration
readiness and transient-state cleanup. Monitor HSA verification throttling,
coordination failures, and cleanup backlog. No new service, secret, or operator
setting is required.
<!-- operator-upgrade:source pr-1307 end -->

<!-- operator-upgrade:source pr-1328 start -->
After rollout, tell MCP consumers to treat advertised row limits as guidance. If
an import reports a changed budget, validate it again before execution. Imports
stop when settings cannot be read; restore settings availability before
retrying. Monitor import delays and settings-save delays after rollout. Import
validation, execution, and administrator budget changes can wait for each other
across application nodes.
<!-- operator-upgrade:source pr-1328 end -->

<!-- operator-upgrade:source pr-1341 start -->
- Plan for AI-assisted authoring to be unavailable after upgrade until an
  administrator verifies new AI connection model revisions and selects them in
  the run profiles. Existing verified revisions require replacement. Reasoning
  is mandatory for all run profiles. Where explicit control is available, the
  initial reasoning effort is High; otherwise the model default applies.
- Create fresh AI deployment evidence with the upgraded release tools before you
  release the global AI guard. Earlier verification evidence is no longer
  accepted. Reversing the database schema change does not restore the previous
  model verification status.
- Release maintainers must enable repository auto-merge for generated operator
  upgrade notes to merge automatically. Keep required checks and branch
  protections enabled. If the workflow cannot request auto-merge, review its
  warning and retry or merge the generated notes after the required checks pass.
<!-- operator-upgrade:source pr-1341 end -->

<!-- operator-upgrade:source pr-1343 start -->
Install the independent cleanup service before operational handoff. Prepare its
runtime database connection and metadata permissions. Retain its verified image
and recovery assets when changing the application release. The preceding
published release is the default rollback source. No routine source-list
maintenance is required. To select another published release, request an
explicit source during release preparation and use the resulting authenticated
release only after compatibility verification succeeds. Pause cleanup before
migration or restore. Reapply metadata permissions and complete a successful
cleanup run before restoring traffic. Confirm that the next scheduled run is
active. Remove the independent service explicitly during full host removal.
<!-- operator-upgrade:source pr-1343 end -->

<!-- operator-upgrade:source pr-1368 start -->
Apply the database upgrade and reconcile runtime and cleanup permissions before
starting the new application. Verify scheduled cleanup after rollout. Retain the
independent cleanup deployment and its compatibility evidence during application
rollback. Completed verifications are shared with all authorized administrators
for 15 minutes. Closing a form preserves this work; explicit discard removes it
for everyone. Candidates held only in an older application process must be
verified again after rollout. If a save response is lost, reload the model list
and check whether the revision exists before trying again. Candidate snapshots
and their save transactions are excluded from SQL query and error-text logging;
safe application outcomes and aggregate cleanup telemetry remain available.
<!-- operator-upgrade:source pr-1368 end -->

<!-- operator-upgrade:source pr-1380 start -->
Deploy the application, database migration and secret-maintenance tools as one
compatible release. Stop older application nodes before administrators add
management credentials. Keep a compatible database backup and external keyring
for downgrade, and verify restoration with tools from the same release.
Management credentials are optional and use the existing external keyring.
Administrators add them in the connection financial-status panel. Local rotation
and removal erase stored management secret material but do not revoke the
provider key; administrators must revoke keys at the provider when required.
Missing financial data does not affect model availability or execution.
<!-- operator-upgrade:source pr-1380 end -->

<!-- operator-upgrade:source pr-1384 start -->
Before rollout, notify REST and MCP consumers that reads of draft, review, and
archived requirement versions require assignment as a requirement area owner or
co-author, or the Reviewer or Admin role. This includes previously published
versions that are now archived. A published version of the same requirement does
not grant access to these versions. After rollout, confirm that readers without
these permissions can read published versions and receive access-denied
responses for restricted versions. Confirm that authorized authors and reviewers
retain access.
<!-- operator-upgrade:source pr-1384 end -->

<!-- operator-upgrade:source pr-1385 start -->
After upgrade, if real credentials may have entered an approved AI forensic
capture, arrange an authorized incident review with the original capture
parties. Review evidence only after capture stops or expires and through the
protected interface. Revoke or rotate suspected exposed credentials through the
incident process. Keep excerpts out of tickets and logs. The fix protects future
evidence writes. It does not sanitize existing evidence or backup copies. Keep
the existing live-evidence and backup retention rules, and run cleanup after a
restore before allowing application traffic. Excerpts remain sensitive after
masking.
<!-- operator-upgrade:source pr-1385 end -->

<!-- operator-upgrade:source pr-1386 start -->
Drain old app nodes before upgrade and start the new nodes together. Apply the
database update and deploy the matching ingress and cleanup components. Keep the
identity fingerprint secret the same on all app nodes. Validate the new export
and report limits with users who share a corporate proxy. Monitor rejected
requests and tune actor and network limits separately. A stuck export can cause
an app process restart after 14 minutes. Confirm that the service manager
restarts failed processes. Rollback requires a coordinated drain. Keep the added
database structures; old app versions do not enforce the shared quota.
<!-- operator-upgrade:source pr-1386 end -->

<!-- operator-upgrade:source pr-1392 start -->
Before a single-node installation or upgrade, select an identity-provider
profile and declare the deployment environment. Production requires an external
provider or hardened bundled Keycloak. The convenience bundled provider is
permitted only for explicitly declared non-production use. Older test
installations must supply both choices. No current production installations
require migration. Run the target release preflight before stopping services,
including for disconnected upgrades. Invalid choices stop deployment before
installed units change. For hardened bundled Keycloak, preserve the management
network and mutual TLS configuration. Verify that ordinary users can sign in but
cannot reach identity administration, and that management access requires an
approved client certificate and administrator authentication.
<!-- operator-upgrade:source pr-1392 end -->

<!-- operator-upgrade:source pr-1394 start -->
Coordinate the upgrade across all instances that serve the application host.
Secure deployments use host-bound session and login-state cookie names. Tell
affected users to sign in again and restart any login that was in progress.
Deployments that already use the same valid host-bound names do not need an
additional sign-in because of this change. Allow legacy cookies to expire under
their existing lifetimes. The new application does not accept or refresh them.
Renaming does not revoke them: older instances can still accept unexpired legacy
cookies during a mixed-version rollout or rollback. Drain older instances
together and account for this limit in the rollback plan. Update external tools
that send session cookies to use the effective host-bound name. After rollout,
confirm that login, authenticated access, and logout work through the public
application address.
<!-- operator-upgrade:source pr-1394 end -->

<!-- operator-upgrade:source pr-1399 start -->
- Complete the normal database upgrade and required seed step before you start
  the updated application. Deploy the matching reverse-proxy configuration with
  the application.
- CSP violation logging is enabled by default, including for existing
  installations. An Admin can disable it in Settings Security. The change takes
  effect without a restart. Disabling logging does not disable CSP protection,
  and browsers can continue to send reports.
- After rollout, verify report delivery from application pages and API
  documentation to the security audit log. Treat these anonymous events as
  diagnostic reports, not proof of a successful attack. Apply the existing log
  access and retention rules, and monitor log volume. Collection limits apply
  separately to each application process.
<!-- operator-upgrade:source pr-1399 end -->

<!-- operator-upgrade:source pr-1404 start -->
After rollout, inform authors that they can save selected, unimported candidates
as a local requirement import file before closing review. The file contains
edited candidate content and required proposed references. When the file is
opened again, current permissions, destination, reference data, and import
budget apply. Changed or removed references can require further review.
<!-- operator-upgrade:source pr-1404 end -->

<!-- operator-upgrade:source pr-1407 start -->
Apply the database upgrade before starting the updated application. Complete the
application rollout before users record implementation links. Older application
instances cannot clear these links when they delete requirement versions.
Reversing the database upgrade removes recorded implementation links and
attachment times; preserve them before a database rollback. After rollout, check
that authorized users can attach an implementing requirement version and read it
in suggestion history. Inform integration owners that REST and MCP suggestion
responses include optional implementation evidence and its current publication
state. Consumers must handle unavailable versions and must not select a
replacement by version number. Inform administrators that version deletion and
Admin Archiving remove the implementation link but retain its attachment time
with the suggestion. This evidence has no separate timed deletion policy and is
deleted with the requirement. Attachment actors follow the existing Action log
retention rules. Exported copies and backups remain the responsibility of the
operations team.
<!-- operator-upgrade:source pr-1407 end -->

<!-- operator-upgrade:source pr-1410 start -->
Back up the database before upgrade. Apply database migrations and reconcile
runtime permissions before starting the updated application. Database rollback
requires backup restoration. Update assessment API clients to send the displayed
question version and list lock revision. Update CSV consumers to distinguish
current-question rows from assessment-history rows. Tell users that adopting a
changed question requires explicit confirmation of the previous assessment.
After rollout, verify that privacy export and anonymization include assessment
authors. Verify that archived specification exports include assessment history
and that retained history protects referenced questions and versions from
deletion.
<!-- operator-upgrade:source pr-1410 end -->

<!-- operator-upgrade:source pr-1413 start -->
The six project images now use Red Hat UBI 10 with Node.js 24. Package
inventories and vulnerability evidence now include RPM packages. Review the
release's exact image sizes, SBOMs and verification evidence before rollout.
Prepare and verify the complete published images, deployment archive and release
locks on a connected host before transfer to a disconnected site. Follow the
existing installation, upgrade and recovery procedures. Installation needs no
upstream UBI or RPM downloads. The destructive demo seed image remains a
separate opt-in for disposable environments.
<!-- operator-upgrade:source pr-1413 end -->

## v0.6.0 - 2026-08-28

<!-- operator-upgrade:source pr-1094 start -->
- Before upgrade, keep AI-assisted authoring blocked and verify that every
  application host uses the required container runtime. Provision the versioned
  provider-secret root keyring on every application node. Configure approved
  egress, TLS, and data policies. The previous direct OpenRouter configuration
  does not migrate.
- Apply the database migration and required seed. An Administrator must then
  register AI connections, enter provider secrets, record attestations, verify
  models, and configure each intended run profile. Configure the new AI alerts
  and complete the AI deployment evidence gate before you enable AI-assisted
  authoring. Update clients and support procedures because users no longer
  select models, and the model-catalog and credit endpoints are removed.
- Treat each database backup and its required root-key versions as one recovery
  set. Test their combined restore and retain old root-key versions while any
  database row or retained backup needs them. During rollback or restore, block
  AI-assisted authoring, restore the matching keyring, run transient-state
  cleanup, and repeat the deployment evidence gate. There is no legacy
  OpenRouter fallback.
<!-- operator-upgrade:source pr-1094 end -->

<!-- operator-upgrade:source pr-1109 start -->
For deployments that enable HSA person lookup, provide the complete read-only
CA, client certificate, and client key mounts and configure the exact TLS server
identity before upgrade. Leave HSA person lookup unset when live lookup is not
configured; the application remains ready and reports lookup as unavailable.
During certificate rotation, stop clients before servers, restart servers before
clients, and authenticate the promoted generation before finalization. If
verification fails, restore and authenticate the prior generation. The
production topology does not add Kong, the Adapter, the HSA directory mock, or
test PKI services; external integration owners continue to supply them.
<!-- operator-upgrade:source pr-1109 end -->

## v0.5.0 - 2026-08-23

<!-- operator-upgrade:source issue-477 start -->
### Select and configure the client-IP trust boundary before upgrade

Before upgrading, classify each deployment as direct ingress or load-balanced
ingress. Load-balanced sites must provision a root-controlled list containing
only the exact proxy network CIDRs and verify the longest approved proxy chain;
the upgraded ingress fails closed without that trust configuration. Direct
ingress instead overwrites forwarding evidence with the connection peer.

New access logs omit query strings, referrer data, and raw forwarding values.
Treat older access-log copies as potentially sensitive because they may contain
OIDC callback parameters, referrer queries, or attacker-controlled forwarding
values. Inventory and restrict those copies, apply the approved incident,
privacy, and retention process, and rotate any credential that remains usable.
<!-- operator-upgrade:source issue-477 end -->

<!-- operator-upgrade:source pr-870 start -->
Provision AZURE_DEV_WORKSTATION_APPROVER_PUBLIC_KEY_PATH on destination
workstations through a trusted channel before generating requests. Request and
package schema 3 intentionally has no compatibility path with schema 2;
regenerate pending requests and responses after upgrade. Existing approval key
rotation requires provisioning the replacement public key before creating a new
request.
<!-- operator-upgrade:source pr-870 end -->

<!-- operator-upgrade:source pr-880 start -->
### Invalid requirement and specification-item status colors are reset during upgrade

Before running `db-job migrate` , identify seeded requirement statuses and
specification-item statuses whose color is not an exact case-insensitive
`#RRGGBB` value. Migration 0053 resets only these invalid rows to their
canonical colors; valid custom colors, including their letter case, remain
unchanged.

```sql
SELECT N'requirement_statuses' AS catalog, id, color
FROM requirement_statuses
WHERE id IN (1, 2, 3, 4)
AND (
color IS NULL
OR DATALENGTH(color) <> 14
OR color COLLATE Latin1_General_100_BIN2 NOT LIKE
N'#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
)
UNION ALL
SELECT N'specification_item_statuses' AS catalog, id, color
FROM specification_item_statuses
WHERE id IN (1, 2, 3, 4, 5, 6)
AND (
color IS NULL
OR DATALENGTH(color) <> 14
OR color COLLATE Latin1_General_100_BIN2 NOT LIKE
N'#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
);
```
After upgrade, review `/sv/requirement-statuses` and
`/sv/specification-item-statuses` . Open every row and confirm the labeled
light- and dark-theme previews report `Uppfyller AA` before accepting the
upgraded configuration.
<!-- operator-upgrade:source pr-880 end -->

<!-- operator-upgrade:source pr-924 start -->
Before the first production rollout, configure a privileged database-job
identity separately from the application runtime identity. Set `DB_RUNTIME_USER`
to the application runtime database user, and provision that user with only the
release-managed `kravhantering_runtime` role. Ensure all required application
settings exist; privileged database maintenance owns any repair because the
runtime identity cannot create missing settings. Permission reconciliation fails
closed when the user is missing, managed grants drift, unexpected role nesting
exists, or the user has effective schema-migration, protected-audit mutation, or
database-user impersonation capabilities. If a development, test, or rollout
database gives the runtime user broad read/write memberships, reconciliation
removes those memberships only after the custom role contract verifies. Other
site-managed roles and direct grants remain in place, but operators must remove
or narrow any that cause verification to fail rather than broadening runtime
access. Retain the permission verification output as deployment evidence and
validate representative application read/write workflows. For rollback, use a
complete database restore point so schema, data, permissions, and role
memberships return as one database state; do not reverse only the role change
against the restricted runtime identity.
<!-- operator-upgrade:source pr-924 end -->

<!-- operator-upgrade:source pr-927 start -->
Production rollout now uses rootless Podman Quadlet and user-level systemd
targets. Production hosts no longer require Podman Compose. Before the first
rollout, verify the service account’s Quadlet environment, production
configuration, image references, selected topology, and container-network
resolver. Quadlet manages long-running services only. Database bootstrap,
migrations, and required seeding remain explicit release operations. Existing
single-node volume and network names are preserved, and removing managed units
does not delete named volumes. New installations run
bin/kravhantering-quadlet.sh for the selected topology and manage the resulting
target with systemctl --user.
<!-- operator-upgrade:source pr-927 end -->

<!-- operator-upgrade:source pr-940 start -->
Before upgrading, verify that each production host supports rootless container
resource controls, has finite journal retention configured, and has sufficient
CPU, memory, and temporary export capacity. Installation now fails closed when
these prerequisites are not met. If disk-backed export storage is required,
prepare its ownership, permissions, capacity, and security labels before
rollout. Single-node deployments must set both `NGINX_RESOLVER` for the edge
network and `NGINX_IDENTITY_RESOLVER` for the identity network before starting
nginx. Existing installations that lack the identity setting must first add the
temporary value documented in the single-node upgrade guide so the helper can
render the network units. After the edge and identity networks exist, discover
each resolver with `kravhantering-quadlet.sh print-resolver` , replace both
settings with the discovered values, reinstall the units, and only then start
the full target. nginx uses the edge resolver only for `app-runtime` and the
identity resolver only for Keycloak.
<!-- operator-upgrade:source pr-940 end -->

<!-- operator-upgrade:source pr-962 start -->
Single-node installations now validate and apply explicit SQL Server and
Keycloak CPU, memory, PID, and temporary-storage limits. Review the new
`SQLSERVER_*` and `KEYCLOAK_*` values in
`containers/production/env/release.env.template` before deployment; the
documented defaults require at least 16 GiB host memory. Reinstall the rendered
Quadlets and run the production smoke after upgrading so containment,
persistence, recovery, and application readiness are verified against the
existing volumes. See `docs/operations/production-quadlet-containment.md` for
supported ranges, capacity rules, image qualifications, and rollback guidance.
<!-- operator-upgrade:source pr-962 end -->

<!-- operator-upgrade:source pr-965 start -->
Before upgrading a single-node production deployment, provision a SQL Server
certificate and private key for the fixed `DNS:sqlserver` service identity. The
certificate must chain to the CA trusted by the application and database jobs.
The upgraded SQL Server service requires readable certificate material before it
can start. During rollout, remove any insecure server-certificate trust
override, make the issuing CA available to every one-shot database container,
and verify database-job and application readiness before returning the service
to users. Retain the previous certificate and key as a short-lived rollback pair
until the verified connection checks pass.
<!-- operator-upgrade:source pr-965 end -->

<!-- operator-upgrade:source pr-967 start -->
Existing self-contained single-node deployments retain the bundled identity
provider as their default and require no action unless changing identity
profiles. Operators moving to an external provider must complete the provider
registration, trust, redirect, logout, claim, and connectivity preparation
before rollout. Before choosing bundled Keycloak for production, provision a
separately controlled management route with server and client certificate trust,
restrict its network reachability, establish named administrators with MFA and
tested recovery, and retire reusable bootstrap access. Validate both the
user-facing denials and authorized management access, and use the
profile-specific backup, rollback, recovery, uninstall, and incident procedures
during its lifecycle.
<!-- operator-upgrade:source pr-967 end -->

<!-- operator-upgrade:source pr-978 start -->
MCP authentication failures now use stable generic responses. Invalid
credentials remain `401` ; local authentication configuration failures return
`500` , and identity-provider discovery or signing-key availability failures
return `503` . All retain the Bearer challenge. Ensure MCP clients and
monitoring classify failures by HTTP status rather than provider-specific error
text. During rollout, validate identity-provider discovery and signing-key
reachability and monitor the new `500` and `503` outcomes.
<!-- operator-upgrade:source pr-978 end -->

<!-- operator-upgrade:source pr-981 start -->
AI provider failures now use stable error codes and sanitized response shapes.
During rollout, verify any clients, alerts, or support runbooks that rely on the
previous error payloads or treated malformed model output as a validation
response. Provider failure diagnostics now use a structured observability
channel containing only bounded operational metadata. Confirm that production
log routing and dashboards capture this channel without expecting raw provider
error text.
<!-- operator-upgrade:source pr-981 end -->

<!-- operator-upgrade:source pr-984 start -->
Before upgrading, classify each deployment as direct ingress or load-balanced
ingress. Load-balanced sites must provision a root-controlled list containing
only the exact proxy network CIDRs and verify the longest approved proxy chain;
the upgraded ingress fails closed without that trust configuration. Direct
ingress instead overwrites forwarding evidence with the connection peer. New
access logs omit query strings, referrer data, and raw forwarding values. Treat
older access-log copies as potentially sensitive because they may contain
authorization callback parameters, referrer queries, or attacker-controlled
forwarding values. Inventory and restrict those copies, apply the approved
incident, privacy, and retention process, and rotate any credential that remains
usable.
<!-- operator-upgrade:source pr-984 end -->

<!-- operator-upgrade:source pr-987 start -->
Before upgrading, create a site-specific readiness probe boundary containing the
approved IPv4 and IPv6 monitoring source networks and configure the deployment
to use it. The upgrade will refuse to render or install if the boundary is
absent or invalid. After rollout, verify readiness from an allowed monitoring
source, confirm other sources receive an empty denial, and confirm liveness and
normal application traffic remain available. Update monitoring expectations for
one request per second with a burst of five and generic rate-limit/not-ready
responses.
<!-- operator-upgrade:source pr-987 end -->

<!-- operator-upgrade:source pr-989 start -->
Before rollout, verify every production HSA lookup, OAuth, and SOAP endpoint
uses HTTPS and that discovery returns a token endpoint on the configured
issuer's origin. Confirm host firewall, approved egress proxy, DNS, routing, and
upstream ACL rules allow only approved HSA destinations.
<!-- operator-upgrade:source pr-989 end -->

<!-- operator-upgrade:source pr-990 start -->
After deployment, verify responsibility assignment workflows for areas,
packages, and specifications. HSA lookup no longer persists a person
immediately; the final assignment must present the short-lived evidence returned
by verification, after which person creation and assignment are committed
atomically. Update any automation that calls these internal verification and
assignment endpoints to forward the returned evidence. Verification is now rate
limited, and audit records use target fingerprints and outcomes instead of raw
target HSA IDs or personal data. Brief support and privacy teams on the
protected-person handling guidance shown in the assignment workflow.
<!-- operator-upgrade:source pr-990 end -->

<!-- operator-upgrade:source pr-993 start -->
After upgrade, every synchronous PDF report and export shares the configured
per-node PDF concurrency, timeout, and item limits. Requests above the item
limit return `422` ; saturated capacity returns `429` with retry guidance; and
generation timeouts return `503` .

Before rollout, confirm the existing PDF limits are appropriate for combined,
history, specification, RFI, access-review, and privacy exports. No schema,
secret, or configuration migration is required.
<!-- operator-upgrade:source pr-993 end -->

<!-- operator-upgrade:source pr-994 start -->
Before rollout, update browser, API, MCP, and AI producers to emit
`requirement-import.v4` ; v3 is no longer accepted. Apply database migrations
before starting the new application version. The migration adds global import
budgets and clamps existing MCP row limits above 500.

After deployment, verify the Admin Center Imports settings and any site-specific
MCP limit.
<!-- operator-upgrade:source pr-994 end -->

<!-- operator-upgrade:source pr-998 start -->
This release adds a five-minute transient-state cleanup job to every supported
production topology. Before upgrade, make the database-job image available on
each host. Add the cleanup limits to the production application configuration,
or confirm that the default limits are suitable.

During rollout, install and reload the updated units, and restart the topology
target. Confirm that the timer is active. Complete one manual cleanup run before
you restore traffic. Monitor failed cleanup outcomes and an expired-state
backlog that does not decrease.

Before rollback to a release without scheduled cleanup, disable and remove the
cleanup timer and job with the newer release procedure. Rollback stops future
scheduled deletion. It does not restore expired sessions that the cleanup job
already removed.
<!-- operator-upgrade:source pr-998 end -->

<!-- operator-upgrade:source pr-1001 start -->
Before upgrade, drain MCP import-validation traffic and stop all application
nodes. Upgrade the database and all nodes as one coordinated rollout; mixed
versions are unsupported. Upgrade and rollback invalidate every outstanding
validation token, so tell MCP clients to validate imports again.

After upgrade, review the four new validation-session quotas in Admin Center and
verify principal isolation and transient cleanup before restoring traffic. Keep
the authentication session secret unchanged during routine rollout. Rotating it
intentionally invalidates all outstanding validation tokens.
<!-- operator-upgrade:source pr-1001 end -->

<!-- operator-upgrade:source pr-1002 start -->
Before the upgrade, decide whether the MCP surface must be enabled. If it is
enabled, update the identity provider and application configuration together.
MCP service tokens must identify the approved service client, use the
access-token class, contain every required scope and the configured role claim,
and have a short lifetime. An incomplete enabled configuration makes the
application not ready, and old token shapes are rejected.

If MCP is not used, leave the MCP service client unconfigured. The MCP endpoint
then returns `404` while the rest of the application remains available. During
rollout, verify readiness and obtain one valid service token before enabling MCP
clients.
<!-- operator-upgrade:source pr-1002 end -->

<!-- operator-upgrade:source pr-1003 start -->
Before upgrade, review every MCP integration. The MCP endpoint is disabled
unless an approved service client is configured. For enabled deployments, update
the identity provider and MCP clients so that service tokens use the approved
service client and access-token class, contain every required scope and the
configured role claim, and have an approved short lifetime. Existing tokens that
do not meet this contract will be rejected. After rollout, confirm readiness and
request a new service token before running MCP work.

Raw AI safety forensic capture is disabled by default for fresh installations.
Upgrades preserve the stored setting. Review the AI setting in Admin Center and
disable raw forensic capture if the installation must use metadata-only logging.
No action is required when capture is already disabled or when continued raw
capture is approved with suitable access and retention controls.
<!-- operator-upgrade:source pr-1003 end -->

<!-- operator-upgrade:source pr-1024 start -->
This release removes persistent raw AI forensic logging and replaces it with
time-limited evidence capture that requires a separate requester and approver.
Update support and incident-response procedures that depend on the former raw
forensic log stream.

Before rollout, confirm encrypted database transport, encryption at rest and in
backups, least-privilege runtime access, and scheduled transient cleanup. After
rollout, verify automatic capture expiry and the 72-hour post-stop purge. After
a database restore, run transient cleanup before evidence reads are enabled so
expired evidence does not become operationally available.
<!-- operator-upgrade:source pr-1024 end -->

<!-- operator-upgrade:source pr-1035 start -->
Before the upgrade, inject unique authentication secrets into the production
application configuration. For bundled Keycloak, also set temporary bootstrap
administrator credentials and separate application and MCP realm client secrets.
Make sure that the application client secret matches the application
configuration. During rollout, the deployment preflight rejects blank or shipped
placeholder credentials before services start. The application image also stops
if these placeholders remain. If you rotate the session secret, all active
browser sessions become invalid. Plan this action for a low-traffic period and
verify sign-in after deployment.
<!-- operator-upgrade:source pr-1035 end -->

<!-- operator-upgrade:source pr-1037 start -->
Before rollout, validate the responsibility assignments for requirements
specifications and requirement areas. Direct reads of child resources now use
the access rules of their parent resource. Tell API consumers and support staff
that an existing child resource can now return `403` when the user cannot read
its parent. A missing resource still returns `404` . Published requirement
information remains readable according to the existing policy. Sensitive child
responses are not cached. No configuration or data migration is required.
<!-- operator-upgrade:source pr-1037 end -->

<!-- operator-upgrade:source pr-1042 start -->
Before rollout, inform requirement-area authors and Reviewers that they can no
longer change requirement applications or saved requirement-selection answers
unless they are also the responsible author or a co-author of the requirements
specification. Administrators remain allowed. After rollout, verify that denied
attempts return `403` and that the action log and security audit log receive
denial evidence.
<!-- operator-upgrade:source pr-1042 end -->

<!-- operator-upgrade:source pr-1056 start -->
Before the upgrade, verify that requirement-area owner and co-author assignments
are current. After the upgrade, only these assigned authors and Administrators
can create or change requirement-selection questions and answers. Other
authenticated users have read-only access. Communicate this permission change to
requirement-library maintainers. During rollout validation, confirm
assigned-author access, the Administrator bypass, and authorization-denial audit
evidence. No data migration or configuration change is required.
<!-- operator-upgrade:source pr-1056 end -->

<!-- operator-upgrade:source pr-1059 start -->
Before upgrade, notify owners of MCP integrations that add requirements to a
requirements specification. Each request now accepts 1–200 unique requirement
IDs. Clients must remove duplicate IDs and split larger batches. Invalid
requests are rejected before database work starts.
<!-- operator-upgrade:source pr-1059 end -->

<!-- operator-upgrade:source pr-1062 start -->
Standard Kravhantering Keycloak provisioning and demo-user setup are not
affected. This change affects only deployments that use custom delegated
Keycloak administrators: make sure these administrators can manage client
scopes, and assign Admin API roles directly or through groups instead of through
protocol mappers.
<!-- operator-upgrade:source pr-1062 end -->

<!-- operator-upgrade:source pr-1066 start -->
After the upgrade, RFI question management lists show only questions from
requirement areas where the signed-in user is an owner or co-author. Direct
collection reads for an unassigned requirement area now return 403. `Admin`
users retain access to all requirement areas. Before rollout, confirm that users
who manage RFI questions have the required requirement area assignments.
Validate this access boundary during rollout.
<!-- operator-upgrade:source pr-1066 end -->

<!-- operator-upgrade:source pr-1068 start -->
Before upgrade, review generated-output limits and temporary-storage capacity.
JSON person data exports now use the existing CSV item, file-size, timeout, and
shared per-node concurrency limits. PDF person data exports use the PDF item,
file-size, timeout, per-node concurrency, and worker-memory limits. Exports that
exceed these limits are rejected without a partial file. Validate the limits
against retained subject histories and monitor privacy export capacity events
after rollout.
<!-- operator-upgrade:source pr-1068 end -->

<!-- operator-upgrade:source pr-1072 start -->
Before upgrade, inform MCP integration owners that numeric requirement catalog
filters accept at most 200 unique positive IDs per filter. Update clients to
remove duplicate IDs and split larger filter collections into separate calls.
Calls that do not meet this contract are rejected before database work.
<!-- operator-upgrade:source pr-1072 end -->

<!-- operator-upgrade:source pr-1074 start -->
Before upgrade, tell MCP integration owners that requirement create and edit
requests accept at most 200 unique norm reference IDs and 200 unique requirement
package IDs. Requests that exceed a limit or contain duplicate IDs are rejected.
Update affected clients to deduplicate these collections and keep them within
the limits before rollout.
<!-- operator-upgrade:source pr-1074 end -->

<!-- operator-upgrade:source pr-1077 start -->
After upgrade, only users with the Admin role can inspect which specification
items are linked to a usage status through the direct API. Verify that affected
integrations use an Admin identity. Non-Admin users now receive a 403 response.
<!-- operator-upgrade:source pr-1077 end -->

<!-- operator-upgrade:source pr-1089 start -->
Before upgrade, verify that MCP clients remove no more than 200 unique
requirements in one request. Requests with duplicate requirement IDs or more
than 200 IDs now fail validation. Split larger removals into batches of 200 or
fewer.
<!-- operator-upgrade:source pr-1089 end -->

## v0.4.0 - 2026-08-02

### Invalid priority colors are reset during upgrade

Before running `db-job migrate` , identify P1-P5 priority rows whose color is
not an exact case-insensitive `#RRGGBB` value. Migration 0050 replaces only
those invalid values with the corresponding canonical P1-P5 color; valid custom
colors remain unchanged.

```sql
SELECT id, code, color
FROM priority_levels
WHERE code IN (N'P1', N'P2', N'P3', N'P4', N'P5')
  AND (
    color IS NULL
    OR DATALENGTH(color) <> 14
    OR color COLLATE Latin1_General_100_BIN2 NOT LIKE
      N'#[0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f][0-9A-Fa-f]'
  );
```

After upgrade, open `/sv/priority-levels` and review every priority in both the
labeled light and dark previews. Confirm that each priority remains readable and
visually distinct before accepting the upgraded configuration.

### Access-review periods must be ordered before upgrade

Before running `db-job migrate` , confirm no access-review run has a
`period_start` later than its `period_end` . The migration adds a checked
constraint and stops rather than modifying historical review evidence when it
finds an invalid row.

```sql
SELECT id, period_start, period_end
FROM access_review_runs
WHERE period_start > period_end;
```

<!-- operator-upgrade:source pr-572 start -->
Before rollout, review identity-provider role assignments for Admin Center
users. Access is now limited to users with the Admin or PrivacyOfficer role, and
users who need both general administration and privacy or archiving work must
have both roles. Users without either role will no longer see the Admin Center
entry point, and direct links will show an access-denied page.
<!-- operator-upgrade:source pr-572 end -->

### Export CSV and PDF generation

Provision sufficient private temporary storage on every application node. If
KRAVHANTERING_EXPORT_TEMP_DIR is configured, it must reference an existing
absolute directory accessible only to the non-root application account. Size
storage for configured concurrency and maximum file sizes.

Deploy the updated reverse-proxy configuration with an extended timeout for
generated-output routes, including numeric requirements-specification CSV paths.
Procurement and full specification CSV reuse the existing
`KRAVHANTERING_EXPORT_TEMP_DIR` , storage-sizing formula, CSV settings, and
process-local pool; no new environment variable or setting is required.

#### After Upgrade

Review Admin Center > Settings > Exports and Reports. The common CSV limits
apply to Requirements Library, procurement, and full specification CSV.

<!-- operator-upgrade:source pr-625 start -->
### RFI question suggestions require consistent lifecycle history
Before upgrade, verify that existing RFI question suggestions have consistent
lifecycle history. In particular, handled or dismissed suggestions must have a
recorded review request, motivation, and chronologically valid lifecycle
timestamps. The database migration stops and identifies affected records rather
than altering historical evidence; correct them before retrying. Update
integrations and support runbooks to follow the forward-only lifecycle: draft →
review requested → handled or dismissed.
<!-- operator-upgrade:source pr-625 end -->

## v0.3.0 - 2026-07-09

### Requirements specifications need lifecycle status before upgrade

The migration backfills requirements specifications without lifecycle status to
`Förvaltning` (`Management`, ID `4` ) before making the column mandatory.

### Requirement packages need purpose and scope before upgrade

The migration renames `requirement_packages.description` to `purpose_and_scope`
and makes the field mandatory. Confirm that every requirement package has
meaningful non-blank text before running `db-job migrate` ; the migration fails
instead of generating placeholder text for missing package purpose and scope.

### Specification-local requirement package links are removed

The migration drops `specification_local_requirement_requirement_packages` .
Requirement packages now apply only to requirements-library requirements.
Existing package links on specification-local requirements are deleted during
upgrade; review downstream reports or integrations that read that table before
running `db-job migrate` .

### Responsibility assignments must have valid HSA-id values before upgrade

Confirm that every live requirement-area owner, requirement-area co-author,
specification lead, specification co-author, and requirement-package lead has a
valid HSA-id before running `db-job migrate` . The migration creates
`requirement_responsibility_people` , removes duplicated live display-name
columns, and cannot reconstruct removed name snapshots on rollback without data
loss.

### Custom UI terminology values must be exported before upgrade if retained

The upgrade removes the retired UI terminology table. Export any historical
custom UI terminology values you need to keep before running `db-job migrate` ;
migration rollback will not restore them.

### Topology changes

Production deployments must provide an approved HSA person lookup REST facade
outside `app-runtime` and the standard production Quadlet topology. That facade
must integrate with an approved person catalog, and can be an existing
integration platform or a production-approved Kong route backed by
`hsa-person-lookup-adapter` .

### Before upgrading

Correct legacy requirements specifications that lack lifecycle status before
running `db-job migrate` if `Förvaltning` is not the intended value.

Review requirement packages and complete the current description field for every
package where it is missing or blank. The target version treats that text as the
package purpose and scope, and uses it to guide which requirements belong in the
package.

```sql
SELECT id, name
FROM requirement_packages
WHERE description IS NULL OR LTRIM(RTRIM(description)) = '';
```

Confirm that every live responsibility assignment has a valid HSA-id before
running `db-job migrate` : requirement-area owners, requirement-area co-authors,
requirements-specification leads, specification co-authors and
requirement-package leads. `responsible_hsa_id` must be present on every
requirements specification, and all live HSA-id values must match the format:
two uppercase letters, ten digits, `-` , and an alphanumeric suffix, for example
`SE5560000001-admin1` . The full HSA-id may be at most 31 characters.

Review broad-reader and authoring expectations before the new version is
enabled. `Admin` and `Reviewer` can still read every requirements specification,
but other users only see requirements specifications where they are assigned as
requirements-specification lead or specification co-author. Add missing
specification co-authors before the rollout if ordinary users must keep access
to specific requirements specifications.

Review requirement-area owners, co-authors and prefixes before the rollout.
Current requirement-area owners can manage metadata, co-authors and owner
handover for their own areas after the upgrade. Prefix corrections for
requirement areas that already contain requirement rows should be completed
before the rollout; once the new version is live, those prefix changes return
`409 conflict` .

Export any historical custom UI terminology values and any assignment-level AI
permission evidence that must be retained before `db-job migrate` . This branch
removes duplicated live display-name columns and unused AI permission flag
columns, and the destructive migrations cannot reconstruct those values on
rollback.

Add `HSA_PERSON_LOOKUP_URL` to the app runtime environment before users edit
responsibility assignments after the upgrade. The URL must be a server-side REST
facade reachable from `app-runtime` that accepts `POST { "hsaId": "..." }` and
returns normalized person data; keep `HSA_PERSON_LOOKUP_TIMEOUT_MS=5000` unless
the approved integration path needs another timeout. If the approved facade
requires app-to-platform authentication, also set the relevant optional mTLS or
OAuth2 client credentials variables: `HSA_PERSON_LOOKUP_CLIENT_CERT_PATH` ,
`HSA_PERSON_LOOKUP_CLIENT_KEY_PATH` , `HSA_PERSON_LOOKUP_CA_PATH` ,
`HSA_PERSON_LOOKUP_TLS_SERVER_NAME` , `HSA_PERSON_LOOKUP_OAUTH_CLIENT_ID` ,
`HSA_PERSON_LOOKUP_OAUTH_CLIENT_SECRET` , and either
`HSA_PERSON_LOOKUP_OAUTH_TOKEN_URL` or `HSA_PERSON_LOOKUP_OAUTH_ISSUER_URL` .
Add `HSA_PERSON_LOOKUP_OAUTH_SCOPE` or `HSA_PERSON_LOOKUP_OAUTH_AUDIENCE` only
when the token endpoint requires them. The canonical flow is described in
[HSA person lookup integration](../integrations/hsa-person-lookup-integration.md)
.

Disconnected first installs and planned upgrades now split import from
activation. For disconnected environments, use the disconnected guide to verify
the transferred bundle, prepare the target release, and load or verify images
only. Do not activate the new release or copy first-install configuration during
the disconnected import step.

After import completes, resume the regular deployment or upgrade guide at the
activation step. Apply the image references recorded in the transferred offline
manifest, then verify the already loaded images instead of pulling from a
registry. This applies to both app-node and single-node topologies, including
the disposable single-node demo path.

### After upgrading

Releases with DB-backed AI safety rules require the `seed:required` step to
complete after migration.

This release removes persistent raw AI forensic logging and replaces it with
time-limited evidence capture that requires a separate requester and approver.
Before rollout, confirm encrypted database transport, encryption at rest and in
backups, least-privilege runtime access, and scheduled transient cleanup.

After rollout, verify automatic capture expiry and the 72-hour post-stop purge.
After a database restore, run transient cleanup before allowing evidence reads
so expired evidence does not become operationally available.

Review Admin Center > Identity and confirm the visible/default HSA-id-prefix
values are correct for the organization. The migration seeds prefixes from
existing assignment data where possible, but clean or sparse environments may
need an administrator to add the first visible default prefix before new HSA-id
fields are usable.

Plan a refresh pass for migrated `Kravansvarsperson` rows that show
`(saknar namn, kräver nytt uppslag)` or have no `last_fetched_at` . Users can
refresh those people through the HSA lookup icon in the relevant assignment
editing flows after the lookup endpoint is configured.

Communicate the updated assignment rules to administrators and stewards: new
requirements specifications get the signed-in user as lead, package creation
requires a verified human HSA-id plus requirement-area author access or `Admin`
, and requirement-package changes require the package lead or `Admin` .

Communicate the updated requirements-specification read boundary to support
staff and affected users. Users without `Admin` or `Reviewer` see an empty
requirements-specification list when no specifications are assigned to them. A
direct link to an existing but unauthorized requirements specification shows a
forbidden page with the specification ID, name and lead contact, while REST and
MCP clients still receive a generic `403` . A missing requirements specification
still returns `404` .

Review action-log monitoring and support runbooks for authorization denials.
Denied assignment-RBAC checks are recorded in the action log, so a short-lived
increase in `403` responses after rollout may indicate users who need a
requirements-specification, requirement-area or package assignment rather than
an application outage.

Access-review, privacy export and retention outputs now include
requirement-package co-authors and local responsibility-person rows, while
assignment-level AI flags no longer appear. Review local evidence templates or
operator runbooks that expect those older fields.

<!-- operator-upgrade:source pr-394 start -->
Update automated requirement-import producers and API/MCP integrations before
rollout to use the version 2 requirement import schema and the renamed
verifiability attribute. Payloads built for the previous import schema,
including the old testing-required flag, will not be accepted by this release.
<!-- operator-upgrade:source pr-394 end -->

<!-- operator-upgrade:source pr-399 start -->
After rollout, MCP clients can discover two additional requirements-import tools
for retrieving the canonical import schema and import instruction. Existing MCP
clients should continue to work, but operators or support staff should notify
teams that maintain strict MCP tool inventories, allowlists, or client-side
assertions so they can refresh their expected tool count after upgrade.
<!-- operator-upgrade:source pr-399 end -->

<!-- operator-upgrade:source pr-406 start -->
After upgrade, review the Admin Center MCP limits before enabling high-volume
imports. The release adds database-backed, short-lived MCP import validation
sessions and new operator-tunable limits for request/session size, import row
count, and validation-token lifetime. The defaults are 10 MiB, 500 rows, and 60
minutes; adjust them to match production capacity and client retry behavior.
<!-- operator-upgrade:source pr-406 end -->

<!-- operator-upgrade:source pr-409 start -->
Persistent raw AI forensic logging is not available. Use the separately
requested and approved, time-limited evidence-capture workflow only for an
authorized incident investigation. Verify its expiry and purge, and run
transient cleanup after a database restore before allowing evidence reads.
<!-- operator-upgrade:source pr-409 end -->

<!-- operator-upgrade:source pr-430 start -->
Notify teams that maintain MCP clients, strict tool allowlists, or import
automation. The MCP requirements import surface now includes needs-reference
management, and import-instruction retrieval is destination-aware instead of
locale-only. Clients that prepare requirements-specification imports must
resolve the target specification and any required needs-reference links before
executing the import.
<!-- operator-upgrade:source pr-430 end -->
