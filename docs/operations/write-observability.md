# Write attempts in Grafana

This procedure is for operations staff who monitor requirement publication and
specification saves, and for support staff who investigate a failed response.

## Read the Grafana dashboard

Open **Kravhantering write attempts**. Select the service, environment, operation,
and time window. Set `deployment.environment.name` in the application's
`OTEL_RESOURCE_ATTRIBUTES` to the environment name used by operations.

<!-- markdownlint-disable MD013 -->
| Operation | Population |
| --- | --- |
| `requirement.publish` | Identified attempts to publish a requirement version through REST (including the UI) or MCP. |
| `requirement.cancel_archiving` | A transition that cancels archiving of a published version. |
| `requirement.transition_unclassified` | A transition request that ended before its intent could be resolved. |
| `specification.save_metadata` | Saves of the specification's own fields through PUT or PATCH. |
<!-- markdownlint-enable MD013 -->

The panels use completed server attempts, including denials. The technical
failure rate divides technical failures by all completed observed attempts
in the same population and window. View the response-time distribution by
entry point. Open an approved log entry for the response outcome, write
outcome, and stage. If the trace link is available and you have read access
in Tempo, use its stages to locate the wait.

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
| `committed` | Verify the saved state and tell the user that the write completed. For publication, check the published version and its Action log. |
| `unknown` | Ask a reader with access to inspect the saved state and applicable Action log before advising a repeat. |
<!-- markdownlint-enable MD013 -->

Keep the diagnostic channel and journal access restricted. Route only
approved `write-observability` entries to the shared operations view.
The Action log and Security audit log keep their own access controls.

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
