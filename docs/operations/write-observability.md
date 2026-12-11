# Write attempts in Grafana

This procedure is for operations staff who monitor requirement lifecycle
actions and work on requirements specifications, and for support staff who
investigate a failed response.

## Read the Grafana dashboard

Open **Kravhantering write attempts**. Select the service, environment, operation,
and time window. Set `deployment.environment.name` in the application's
`OTEL_RESOURCE_ATTRIBUTES` to the environment name used by operations.

<!-- markdownlint-disable MD013 -->
| Operation | Population |
| --- | --- |
| `requirement.create`, `requirement.edit` | Attempts to create a requirement or save an edit to an existing requirement. |
| `requirement.submit_for_review`, `requirement.return_to_draft` | Requests to enter publication review or return a version for rework. |
| `requirement.publish` | Identified attempts to publish a requirement version through REST (including the UI) or MCP. |
| `requirement.initiate_archiving`, `requirement.approve_archiving`, `requirement.cancel_archiving` | Requests to start archiving review, approve archiving, or return the version to Published. |
| `requirement.restore_version`, `requirement.reactivate` | Requests to create a draft from a historical version or from the latest archived version. |
| `requirement.delete_draft` | Attempts to delete the latest draft. |
| `requirement.manage_unclassified`, `requirement.transition_unclassified` | A lifecycle call that ended before its intent could be resolved. |
| `specification.save_metadata` | Saves of the specification's own fields through PUT or PATCH. |
| `specification.list`, `specification.detail` | Specification list and detail reads. Inspect the server-page and REST durations by source. |
| `specification.items_list`, `specification.agreement_read` | Separate REST reads for requirements in a specification and for agreement data. |
| `specification.replace_responsible`, `specification.replace_co_authors` | Changes to the assigned responsible person and co-authors. |
| `specification.add_items`, `specification.assign_needs_reference`, `specification.remove_items`, `specification.edit_item` | Mutations of requirement applications. Each bulk call contributes one server attempt. |
| `specification.create_local_requirement`, `specification.edit_local_requirement`, `specification.delete_local_requirement`, `specification.graduate_local_requirement` | Mutations and copy-only graduation of specification-local requirements. |
| `specification.replace_selection_answers`, `specification.create_needs_reference`, `specification.edit_needs_reference`, `specification.delete_needs_reference` | Changes to selection answers and needs references. |
| `specification.agreement.*`, `specification.mutate_agreement` | Validated agreement mutations by command. Early rejections before the command is known use `mutate_agreement`. |
| `specification.create_deviation`, `specification.create_deviations` | Separate server requests and their parent browser actions. Do not combine their denominators. |
<!-- markdownlint-enable MD013 -->

The panels use completed attempts, including denials. The technical
failure rate divides technical failures by all completed observed attempts
in the same population and window. View the response-time distribution by
entry point. Open an approved log entry for the response outcome, write
outcome, and stage. Filter the log by `reason="version_conflict"` for stale
edits and `reason="lifecycle_rejected"` for rejected lifecycle states.
Both reasons contribute to the denominator and are shown as rejected
attempts. If the trace link is available and you have read access in Tempo,
use the authorization, read, write, and readback stages to locate the wait.

MCP tool observations use the tool result. A tool can return an error after
successful HTTP transport. Authentication failures that stop the request
before MCP identifies a tool belong to the access observations.

Totals use received cumulative metric samples. The result can lag by the
collection interval. The dashboard uses a zero baseline when the provider
started in the selected window and otherwise requires a preceding sample.
Review the observation age before interpreting an empty population. If
observation is missing or stale, the current result is unknown. Check
delivery for all instances before drawing a fleet-wide conclusion.

## Investigate a failed response

Ask the user for the reference and UTC timestamp from the error. In the
restricted application journal, find `write.attempt.failed` at that time.
Match its `correlation_id` to the reference. For a database error, the same
reference also locates [SQL failure diagnostics](sql-error-references.md).
The restricted journal is the support lookup even when no trace exists.

<!-- markdownlint-disable MD013 -->
| Write outcome | Support action |
| --- | --- |
| `not_started` | Explain the denial or investigate the step before the write. |
| `rolled_back` | The transaction was restored. Use the reference to investigate the failure. |
| `committed` | Check the saved requirement version or specification and its Action log entry before advising the user. |
| `unknown` | Ask a reader with access to inspect the saved state and applicable Action log before advising a repeat. |
<!-- markdownlint-enable MD013 -->

Keep the diagnostic channel and journal access restricted. Route only
approved `write-observability` entries to the shared operations view.
The Action log and Security audit log keep their own access controls.

For import attempts, use the separate
[requirement import dashboard and recovery procedure](import-observability.md).

## Investigate a bulk deviation action

Open **Bulk deviation requests and view refresh** for the environment and time
of the click. The browser report gives the counts of sent, confirmed,
rejected, and uncertain requests and the refresh outcome. A complete report
can prove a mixed outcome when at least one save was confirmed and another
was rejected. An interrupted observation gives an unknown overall outcome.
An absent report also gives an unknown outcome for that click. Timing starts
when the confirmed action begins to resolve its selection and stops when the
requests and any view refresh have settled. This observation describes what
the browser could confirm. Use the sampled trace to compare it with each
server's response outcome and write outcome.

When every save is confirmed and the refresh fails, tell the user to reload.
When a receipt was lost, an authorized reader checks the saved deviation
entries before advising a retry. For an atomic item update or removal, read
the affected items and applicable entries in the Action log. The entire
atomic change contributes one server observation.

For a development verification, create a disposable specification and use
the normal bulk deviation action. Verify one successful save, one rejected
request and one saved change with an interrupted response. Interrupt the
subsequent view refresh. Compare the authorized saved records with the
reported counts, check the linked server attempts in Tempo, and record the
environment and time window. Also run an atomic assignment with a stale
reviewed value and verify the other items retain their saved values. Use
only approved operations logs and trace access for the correlations.

## Verify a review decision after an interrupted response

In **Kravhantering write attempts**, select the service, environment and
time of the review. Use `deviation.library.*` for library requirement
deviations, `deviation.local.*` for specification-local deviations and
`improvement_suggestion.*` for improvement suggestions. Each operation has
its own population. Draft deviation creation and agreement cancellation
are reported by their existing specification operations. Use
`decision_unclassified` or `resolution_unclassified` for requests that
ended before the application identified the decision. Requests rejected
before the identity or body can be verified still contribute one attempt.

Use **Completed attempts** to compare successes, expected rejections and
technical failures. **Response and write outcomes** shows the two outcomes
on the same observation. A server response records what the application
could send. If a downstream connection drops after the application sends
the response, use the saved state to confirm what the reviewer could not
see. A decision that was rejected on business grounds can itself be a
successful write.

1. Reopen the affected requirement or requirement application as an authorized
   reviewer. Read the saved decision in the deviation history or the
   improvement suggestion. Confirm the saved result before repeating the
   decision.
2. For a library deviation, ask an authorized Action log reader to look for
   `deviation.decision` for the affected deviation and time. The decision and
   Action log entry commit in the same transaction. For a local requirement,
   confirm the decision in the protected requirement application.
3. For a technical response failure, use the support reference and its UTC
   timestamp to find the restricted diagnostic. When a sampled trace is
   available, use its write, audit and response stages to locate the failure.

To verify in development, submit genuine review decisions on disposable
library and local deviations and interrupt delivery of their responses
after the app returns. Reopen each decision as the reviewer and verify
the library evidence with a separate Action log reader. Compare the
application observations with the Grafana counts for the same environment
and time window. Check that the approved receiver logs contain only fixed
operations and outcomes with timing and optional trace context. Read
case-specific evidence through the protected source.

## Route publication alerts

Use the **Requirement publication impact** rule and route the
`operation=requirement.publish` label to the application on-call destination.
Keep a single notification policy for publication impact in each environment.
An administrator or operator can pause the rule in the provisioning file by
setting `isPaused`, then reload alert rules. The supplied development rule
starts active, with a 15-minute window and a five-minute pending period. It
requires at least three technical failures or a p95 above 1500 ms with at
least five eligible attempts. Set the window, thresholds, and minimum count
for the target environment using its normal traffic.

When it fires, open the dashboard for the named environment. Check the
affected volume and whether writes failed or responses failed after commits.
Use the stage to identify the first component to inspect.

Verify alert receipt using the approved destination for the environment being
tested. In an isolated development environment, route to a test destination
and use thresholds that the controlled publication attempts can cross.
Confirm the alert includes the environment and operation and points to the
dashboard. Restore normal thresholds after the test. Keep the receipt and
time with the environment's verification evidence.

## Monitor administration writes

Open **Kravhantering administration writes** and select the service,
environment, operation and time range. The population covers REST writes
from the Admin Center and its reference-data pages. It includes changes
to application and AI settings, columns, HSA-id prefixes, log retention,
requirement areas, quality characteristics, priorities, and the requirement
and specification status and classification catalogs. Review casework in its
authorized source.

For AI configuration, select the operation for connection creation, editing
or lifecycle changes, model revision saves, endings or deletions, attestation
saves, approvals or draft discards, run profile settings or status, and AI
safety rule term changes or default restoration. The shared AI connection
action endpoint identifies the configuration operation after authorization
and validation. Use REST access observations for requests denied before
action selection. AI controls, credential management, runs and forensic
evidence retain their existing access and diagnostic paths.

Use completed attempts as the denominator for the technical failure rate.
Denials and rejected catalog changes have their own outcomes and reasons.
The duration measures the server interval from ingress to response decision.
Check observation age before interpreting any totals. Missing or stale
evidence gives an unknown result.

Expand a terminal log entry to see the response decision and the write
outcome independently. Follow a sampled Tempo trace to see which of the
authorization, write, transactional audit and readback steps ran. A
delivered server response and a recovered saved change answer different
questions. When a user cannot confirm the outcome, ask for the UTC time
and any returned reference. A reader with access to the restricted
journal can look up a reference without a trace. A reader with access
to the saved catalog and the [Action log](../security-privacy/audit-log.md)
checks both before advising another attempt. The log retention setting
uses its platform record and Security log instead of a database Action
log entry.

Route **Repeated critical administration failures** to the application
on-call destination. The default rule evaluates each minute and pages
when at least three technical failures in 15 minutes stay above the
threshold for five minutes. Administrators and Grafana operators with
alert edit access can pause or adjust the rule for their environment.
Replace overlapping rules for the same operation. Begin with the named
operation and the stage with failures. Check SQL connectivity, permissions
and the restricted diagnostic for SQL-backed operations. Check the
platform log service for log retention.

Verify in development with a disposable catalog entry. Save a change,
exercise a normal denial, and cause a controlled database failure before
retrying. Then interrupt one response after the application saves another
change and read the saved entry and Action log with an authorized account.
Confirm the aggregate counts and trace during the recorded time window,
and repeat the controlled fault until the development on-call destination
receives the alert. Restore the environment's alert thresholds afterward.
