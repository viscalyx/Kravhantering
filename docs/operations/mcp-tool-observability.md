# MCP tool monitoring

Use **Kravhantering MCP tools** in Grafana. Select the environment, service
and registered tool. Select the outcome for the duration and attempt panels.
The dashboard compares the selected interval with the immediately preceding
interval of the same length. Use periods long enough for the configured
export interval.

Each registered tool call contributes one terminal attempt. The timer starts
before the MCP SDK validates the tool input and ends when the SDK produces its
final result. Input rejection, an expected service rejection, a technical
failure, a timeout and cancellation have separate outcomes. An MCP import
preview with errors and no validation token also counts as a rejection.
Tool errors can arrive over HTTP 200.

The technical failure rate divides technical failures and observed timeouts
by all terminal attempts for the tool and interval. An empty denominator
gives an unknown rate. The median and p95 panels show the selected outcome.
Compare the timeout count with successful response times. If the required
samples are unavailable or stale, Grafana shows **Unknown**. Discovery,
resource reads, transport and access observations, and service counters have
their own populations.

## Investigate an affected tool

1. Compare the current and previous periods for attempts, median, p95 and
   timeouts. Check **Observation age** for the selected service.
2. With access to the protected application log receiver, find
   `mcp.tool.observed` by environment, tool and UTC time. Open its sampled
   trace in Tempo. The parent span shows HTTP ingress through result
   interpretation. The tool span shows input validation, callback execution,
   individual service operations and result validation.
3. If SQL Server returned a diagnostic reference, use that reference and UTC
   time in the separately restricted SQL log. Use the saved state before
   repeating a write. The shared metrics and sampled traces contain bounded
   tool names and stages, elapsed times and outcomes.

## Route sustained impact to the on-call destination

Provision the MCP tool rule in Grafana and route it to the integration
on-call destination. The default rule is enabled. Its initial thresholds are
three combined timeouts or successful responses longer than 2.5 seconds
in a 15-minute window, sustained for five minutes. The alert names the tool
and the stage that contributes the most observations. A Grafana
administrator or operator can pause the rule or adjust these settings for
the environment. A duration threshold uses a published histogram bucket.

Start with the named stage. Check the linked service operation and its
dependency for the `service` stage. Check SDK validation or result handling
for `validation` or `result`. Coordinate the notification policy with
the MCP-token access rule and import-specific rules. The MCP-token rule
covers access before tool dispatch. Route overlapping import incidents to
one on-call destination with a shared notification policy.

In development, use two ordinary registered tools and compare adjacent equal
periods. Delay a dependency for one tool in the second period. Check data
at the approved receivers, confirm an allowed read and verify the recorded
alert receipt in the development destination. Restore the regular
evaluation settings after the exercise.
