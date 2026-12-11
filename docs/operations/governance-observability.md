# Protected governance monitoring

Use the **Protected governance operations** dashboard to inspect access
reviews, privacy exports and erasure, archive exports, and retention runs.
It records service activity and helps you find saved evidence after a lost
response. The approved readers for this dashboard must have approval to see
activity across all these areas.

## Set up the private receiver

1. Run a separate OTLP/HTTP collector and private metric, log, and trace
   stores. A local collector can authenticate to a remote private receiver.
   Keep these stores and their Grafana data source APIs unreachable from
   common operations accounts and anonymous users.
2. Set `OTEL_SDK_ENABLED=true` and `OTEL_GOVERNANCE_OTLP_ENDPOINT` to the
   separate collector's base URL. Use HTTPS or an HTTP listener on loopback.
   Use different origins for shared and private OTLP. To use authenticated
   forwarding, set the credentials on the collectors. The SDK applies
   ambient OTLP header environment variables to every exporter, so the
   application rejects private exporter setup while those variables are set.
3. Import the dashboard from
   [the protected governance dashboard JSON](../../dev/grafana/private-dashboards/kravhantering-governance.json)
   into the approved Grafana instance. It uses the private Prometheus, Loki
   and Tempo data sources. Keep the dashboard out of shared provisioning.
4. Verify access at each receiver's API with an approved reader, a common
   operations reader, and an unauthenticated request. Check that neither
   shared source filters nor log links expose protected observations. Keep
   raw application and edge request logs restricted. The platform collector
   keeps `restricted-report-observability` and
   `restricted-governance-diagnostics` in its private chronology. Give the
   private journal credential only to operators approved to read all collected
   sources. Follow the [platform logging access procedure](platform-logging.md#source-configuration-and-access).

The application keeps workflows available when private telemetry is
unconfigured or unavailable. Private measurements never fall back to the
shared OTLP collectors. Retain private telemetry according to the existing
protected operations log policy.

## Verify private delivery

Configure the dedicated private Grafana URL and reader credential for
[Logging → Tests](platform-logging.md#verify-delivery). Use separate
credentials and origins for shared and private Grafana. When the collector
starts, the private metrics, logs, and traces exporters each send a
synthetic handoff. The application repeats these checks every minute and
records the first failure, an outage reminder, and recovery in the local
journal. You can set bounded receiver names per signal with
`OTEL_GOVERNANCE_OTLP_METRICS_RECEIVER`, `OTEL_GOVERNANCE_OTLP_LOGS_RECEIVER`
and `OTEL_GOVERNANCE_OTLP_TRACES_RECEIVER`.

The private rows in Admin Center show synthetic probe handoffs and test
receipts. To check actual batch handoffs, use the private journal reader
credential at the platform log service. For the `kravhantering` service in
development, request
`GET /delivery/private-handoffs?environment=development&service=kravhantering`.
The response gives the latest actual batch outcome, receiver and UTC time
for each observed signal in the previous five minutes. An omitted signal
has unknown current batch handoff. A receiver can acknowledge a probe and
fail an actual batch, so compare the two outcomes before confirming delivery.

Use the `restricted-otlp-export` channel in `/records/private-journal` for
older evidence. Route this channel only to the private journal. Its records
give the exporter's outcome and time, without case identifiers or batch
contents. Verify the synthetic sample separately at the approved final
receiver when checking reception. The private journal reader credential
belongs on the platform service and with qualified governance operators.

## Read a selected population

Select the service, environment, operation, and UTC time window. Each
server attempt has one terminal outcome. Technical failure rate is technical
failures divided by all completed attempts in the selection. Confirm recent
collection in **Last observation age**. Missing or stale evidence shows as
**Unknown**. An empty observed window can show zero completed attempts, with
no failure rate.

Use the terminal record to read the response outcome and the known write
outcome. A write that never started differs from a confirmed rollback or
commit. A database error can leave the write outcome unknown. Traces are
sampled separately from the attempt counts. The private receiver can show the
read, write, Action log, and readback stages where those steps ran. Technical
errors and rejections in governance operations keep their traces.

The report panels use export attempts with a known file format. They include
failures before generation starts when the route knows the format. For
access review and data subject exports, consult the governance response
attempt when the request stops before its format is read.
Compare the generated file and final server-transfer
state. Verify client receipt with the byte count after HTTP decoding and the
`X-Generated-Output-Bytes` response header. The server cannot confirm client
receipt by itself.

## Recover from an uncertain response

- Open the authorized access review and inspect the saved decision.
- If an erasure or retention preview went out of date, run a fresh preview.
  If archive contents changed, generate and verify a new export as well.
- After a lost retention response, open the policy's latest saved run.
  Compare the run with the protected Action log before deciding whether to
  repeat the operation.
- Use a safe SQL failure reference and time to look up an individual failure
  with a reader approved for those diagnostics. Keep case references and
  identities in the authorized business and diagnostic sources.

See [Admin Center](../governance/admin-center.md) for these workflows.
