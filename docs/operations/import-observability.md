# Requirement import monitoring

Operations staff use **Kravhantering import attempts** in Grafana to locate
blocked imports. Select the environment, application service, destination
type, REST or MCP, and time window. A preview is a REST preview or MCP
`validate` call. Execution is a REST execute or MCP `execute` call. An
MCP request whose destination cannot be resolved appears as `import.unknown`.
Discovery and `inspect_validation` have their own tool populations.

Each completed server attempt is counted once before trace sampling. The
technical failure rate uses all completed attempts in the same selection as
its denominator. Quota, capacity and stale review rejections remain in the
denominator and have separate reasons. A successful preview can still show
row-level validation issues. Compare median and p95 response duration with
the trace stages. The dashboard shows unknown when receiver evidence is
stale or missing. Check all instances before interpreting fleet totals.

Compare the row count distribution for submitted payload rows, reviewed
rows, and newly committed rows. Counts enter each distribution only when
known. A confirmed rollback contributes zero committed rows. An MCP preview
can commit a validation session. It creates no requirements and contributes
no committed row count. Individual row IDs, import content and validation
tokens stay outside the shared monitoring view.

## Check saved rows after a lost response

Ask for the UTC time, destination and any error reference. The server's
response outcome records the state at the server. Client receipt can remain
unknown after the server generates the response. Use the validation, write
and receipt stages in a selected trace to locate the failure. An authorized
reader can search the protected journal for the error reference.

- For REST, confirm the new rows in the selected requirement area or
  requirements specification. An administrator can filter the Action log
  for `requirement_import.execute` and the UTC window. Match the destination
  and count in the batch detail. Use the individual create entries with the
  same request ID to confirm the saved rows.
- For MCP, the original caller can call `inspect_validation` using the
  unexpired validation token. Check each row's `imported` flag and stored ID
  against the same destination. Compare the batch record where applicable.
  When the session is unavailable, ask an authorized reader to verify the
  destination and the Action log.

Record the write outcome as unknown if the evidence cannot identify the
rows. Confirm the saved state before repeating a REST import, which can
create duplicates. See the [Action log guide](../security-privacy/audit-log.md)
for access and time filters.

## Route import alerts

Route the **Requirement import impact** rule, labeled
`area=requirement_import`, to the application on-call destination. The rule
starts active and pages after at least three technical failures in a
15-minute window for the same environment, operation and entry point.
Failures at different stages and with different reasons contribute to the
same total. The count must stay at or above the threshold for five minutes.
Administrators and operators can change the threshold and pending period for
the environment. Apply the same window to the count and failure detail
queries. Set `isPaused: true` and reload alert rules to disable it.

Check the total count, operation, entry point and most frequent observed
stage and reason in the notification. The pending period continues when
those details change and the count stays at or above the threshold. Follow
the first check in the notification. For a SQL lock timeout, check lock
waits first. For a write error or a failure after commit, verify the
destination and batch record before recommending retry.

Review the notification policy with owners of the general MCP and
dependency rules. Match notification policies on the environment, operation
and entry point when separate routing is needed. Route sustained import
tool failures through the import rule when it already covers the operation.
Keep coordination or delivery incidents on their applicable dependency
rules and group notifications for a shared incident.

Verify delivery in the target environment through the approved test
destination. Use synthetic data in an isolated development database and
induce blocking failures at different stages of the same operation. Compare
attempts, stage and known write outcome in Grafana and the protected journal.
Confirm the receiver gets one notification for the operation and entry point
with the total count, observed stage and reason, and first check. Verify that
an isolated failure or routine rejection stays below the paging threshold.
Restore the environment's provisioned settings and retain the receipt time.
