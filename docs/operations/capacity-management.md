# Capacity Management

<!-- cSpell:words traceparent -->

Use this guide to configure capacity dashboards and alerts, size export
storage, and diagnose throttling in production. It is intended for operators
collecting application logs through the platform log pipeline.

## JSON request body limits

Configure each upstream ingress to pass these body sizes to the application.
The shipped Nginx profiles enforce the same ceilings. Size the entire encoded
JSON request, including field names, verification tokens and base64 images.

<!-- markdownlint-disable MD013 -->

| Operation | Maximum |
| --- | --- |
| Ordinary REST mutation | 256 KiB |
| Admin Center Logging retention preview and save | 2 KiB |
| Admin Center Logging delivery tests | 128 bytes |
| Browser reports for the Requirements Library and specification deviations | 512 bytes |
| Full HSA-id prefix catalog updates | 1 MiB |
| Co-author updates for areas, packages and specifications | 1 MiB |
| Selection-question visibility groups | 6 MiB |
| Library and specification import preview and execute | 10 MiB |
| AI import generation | 42 MiB |
| AI import JSON repair | 1 MiB |
| MCP transport | 10 MiB |

<!-- markdownlint-enable MD013 -->

The MCP setting can lower its application limit. Import content and row
budgets and AI image limits also apply within their transport ceilings.
Next.js can buffer up to 43 MiB while forwarding a request to the route.
Keep the route-specific limits at each ingress in front of the runtime.
An ingress that rejects a request returns HTTP 413 before the application
reads it. The bundled edge returns a JSON-RPC error for MCP. Check each
proxy when diagnosing a 413.

## Event Flow

The application writes one JSON line per event to stdout or stderr.

```json
{
  "channel": "capacity-observability",
  "ts": "2026-05-14T12:00:00.000Z",
  "level": "info",
  "event": "capacity.operation.completed",
  "event_id": "bcb79b16-4f24-4f92-8d0f-94afcf8e04c7",
  "request_id": "request-1",
  "correlation_id": "workflow-1",
  "source": "rest",
  "operation": "ai.generate-requirement-import",
  "outcome": "success",
  "duration_ms": 4120,
  "status_code": 200
}
```

The external service should filter on
`channel == "capacity-observability"` and use the log platform to build
dashboards, alerts, and retention policies. Security audit events remain on the
separate `security-audit` channel.

## OpenTelemetry export

To send the same sanitized events to a platform collector, set
`OTEL_SDK_ENABLED=true` and configure the OTLP endpoint for the environment.
For example:

```dotenv
OTEL_SDK_ENABLED=true
OTEL_EXPORTER_OTLP_ENDPOINT=https://otel-collector.example.com
OTEL_EXPORTER_OTLP_PROTOCOL=http/protobuf
OTEL_SERVICE_NAME=kravhantering
```

Each event produces a span named `capacity <operation>`, metrics under
`kravhantering.capacity.*` and a log record. Request, correlation and event
IDs are available on spans and logs. Metrics use event, operation, source,
outcome and status code as labels to bound the number of time series.

Keep local JSON collection active after verifying export and dashboards in
the target environment. The application keeps writing JSON when export is
disabled or interrupted. Operations owns collector routing, sampling,
retention and dashboard promotion. The app exports OTLP over HTTP with
protobuf encoding. To sample ten percent of new traces, set
`OTEL_TRACES_SAMPLER=parentbased_traceidratio` and
`OTEL_TRACES_SAMPLER_ARG=0.1`. Metrics and logs continue independently.
The JavaScript Logs Bridge API in the selected SDK is experimental.

The capacity recorder uses private providers that export approved application
events. Request and correlation identifiers in UUID or 32-digit hexadecimal
form are represented by their SHA-256 hashes in exported logs and spans.
This permits correlation without
sending a caller's raw header value. Other identifier formats are omitted.
A valid W3C trace parent on a measured request supplies the parent span. The
capacity log carries the resulting trace and span IDs. Threshold warnings
increment event counts. Usage and duration histograms count the terminal
measurement once. The cost histogram records provider-reported USD amounts.

### Inspect exporter handoffs

Set `deployment.environment.name` in `OTEL_RESOURCE_ATTRIBUTES` to the
deployment's approved environment name. For each configured signal, set an
approved alias in `OTEL_EXPORTER_OTLP_LOGS_RECEIVER`,
`OTEL_EXPORTER_OTLP_METRICS_RECEIVER`, or
`OTEL_EXPORTER_OTLP_TRACES_RECEIVER` when the default `otlp-collector` cannot
identify the immediate receiver. Aliases accept up to 40 letters, digits,
hyphens and underscores. Keep the endpoint and credentials in the existing
OTLP connection settings.

Read the application service's local journal with an authorized operator
account. Filter JSON entries on `channel == "otlp-export"` and select the
latest `ts` for the environment, service, signal and approved receiver.
For example, on a rootless Quadlet host run the following command as the
account that owns the application service.

```sh
journalctl --user-unit kravhantering-app-runtime.service -o cat |
  jq -Rc 'fromjson? | objects | select(.channel == "otlp-export")'
```

The journal records one `otlp.export.completed` entry per finished SDK export
attempt. One batch can include multiple observations. A background probe sends
an empty OTLP request at startup and every minute while export is enabled.
The first failed attempt writes a warning, continuing failures trigger a
reminder after five minutes, and the next acknowledgement records recovery.
An acknowledgement is the SDK's result for the configured endpoint. Verify
delivery and access at the intended final receiver separately. Treat an
absent or stale handoff entry as unknown.

The `reason` field identifies an acknowledgement, a rejected response from
the configured endpoint, or an export failure without a known reply. Check the
configured endpoint and its local service logs when investigating a failure.

## Identifiers

- `request_id` identifies one HTTP or MCP request.
- `correlation_id` tracks a workflow across multiple events. The application
  uses `X-Correlation-Id` when present, otherwise the trace ID from
  `traceparent` , otherwise
  `request_id`.
- `event_id` is unique for each capacity event.

Client-provided identifiers are sanitized and used only for traceability. They
must never be used for authorization or trust decisions.

## Events And Metrics

The following events are available:

<!-- markdownlint-disable MD013 -->

| Event | Purpose |
| --- | --- |
| `capacity.operation.completed` | A measured flow completed. |
| `capacity.operation.failed` | A measured flow failed. |
| `capacity.operation.cancelled` | The client cancelled measured work. |
| `capacity.threshold_exceeded` | A duration, item, or byte limit was exceeded. |
| `capacity.throttled` | A request was blocked by throttling. |

<!-- markdownlint-enable MD013 -->

Safe metrics may be included when relevant:

- `duration_ms`
- `item_count`
- `byte_count`
- `item_limit`
- `byte_limit`
- `timeout_ms`
- `active_count`
- `concurrency_limit`
- `worker_memory_limit_bytes`
- `returned_count`
- `page_limit`
- `continuation_available`
- `image_count`
- `image_bytes`
- `token_count`
- `cost`
- `throttled`
- `retry_after_seconds`

The capacity log must not contain prompts, requirement text, images, raw query
strings, cursor values, filters, requirements specification or Requirement IDs,
tokens, secrets, HSA-id values, or other user identity.

## Measured Flows

Measured flows include:

- AI-assisted authoring through `/api/ai/generate-requirement-import`.
- JSON repair through `/api/ai/repair-requirement-import-json`.
- Shared service operations through service logging.
- Requirements specification item pages for the `editor-preload`, `rest`, and
  `mcp` surfaces. These events use
  `operation == "requirements.get_specification_items"` and include duration,
  returned count, effective page limit, continuation availability, outcome,
  and only the bounded `invalid_cursor` failure category when applicable.
- Requirements Library pages for the `editor-preload`, `rest`, and `mcp`
  surfaces. These use `requirements.library_page.list` or
  `requirements.library_page.search` and record duration, returned count, page
  limit, continuation availability, outcome, and only the bounded
  `invalid_cursor` failure category.
- Server-side report item loading for the specification report.
- Server-side PDF rendering for requirement, specification, privacy, and
  access-review exports.

PDF exports share the Admin-configured item, byte, timeout, and per-node
concurrency limits. The worker-memory limit applies only to PDFs rendered in
isolated workers, including the large requirements-list and privacy PDFs.
Requirements Library CSV, requirements-specification CSV, Action-log CSV,
and privacy JSON share the CSV limits and per-node concurrency pool.
Configure these limits in Admin Center before increasing workload or scaling
nodes. Each generation uses a settings snapshot; changes apply to subsequent
operations.

The PDF item limit counts distinct requirements for selected reports,
versions for history and review, versions plus suggestions for suggestion
history, and top-level rows for list, specification, traceability, RFI,
access-review, and data-subject reports. For a data-subject report it counts
exported data items rather than requirements. The exact limit is accepted.

These flows use `operation == "admin.action_log_csv_export"`,
`operation == "privacy.data_subject_json_export"`,
`operation == "privacy.data_subject_pdf_export"`,
`operation == "requirements.library_csv_export"`,
`operation == "requirements.specification_csv_export"`, or
`operation == "requirements.list_pdf_report"` with `surface == "export"` or
`surface == "report"` and `source == "rest"`. Both specification profiles use
the same operation name. The `capacity_reason` field identifies failures such as
`item_limit_exceeded`, `byte_limit_exceeded`, `generation_timeout`,
`temporary_storage_unavailable`, `worker_memory_exceeded`, `worker_failed`,
`client_cancelled`, or `concurrency_limit`. Use it to distinguish a configured
limit from storage or worker failure.

Generated files are written before response headers to a private spool root
selected by `KRAVHANTERING_EXPORT_TEMP_DIR`, or the operating-system temporary
directory when the variable is unset or blank. Operation directories use mode
`0700`; files use `0600`. An explicitly configured base directory must be
absolute, already exist, remain inaccessible to other users, and grant the
non-root
operating-system account under which the Node.js process runs read, write, and
search access. An app-owned directory with mode `0700` meets that contract.
Logical maximum bytes are reserved against current filesystem capacity before
generation. Files are removed after complete transfer, cancellation, or error,
and stale owned operation directories older than 15 minutes are removed when
the process first acquires export storage. `/api/ready` fails its sanitized
`temporary_storage` check when the runtime cannot create, write, close, and
remove a probe file.

Size free storage on each node for at least the configured CSV concurrency
multiplied by its maximum file size, plus PDF concurrency multiplied by its
maximum file size, with additional headroom. When processes share a filesystem,
include every process in that budget; storage reservations are process-local.

Successful file responses set `X-Generated-Output-Bytes` to the completed file
size in bytes, before HTTP compression. Clients can compare it with the full
downloaded file size. Responses also set `Cache-Control: no-store` and
`X-Accel-Buffering: no`. The application supplies `Content-Length`, but Next.js
removes that HTTP framing header. Clients must not require it. Production
Nginx grants
the Requirements Library CSV, numeric requirements-specification CSV, and
localized list-PDF routes a 660-second read timeout, leaving 60 seconds of
proxy margin over the maximum 600-second application setting.

## Throttling

AI-assisted authoring and JSON repair each allow 5 requests per minute per
actor/process. These request throttles are separate from the SQL-coordinated
AI execution admission described in the [AI connections runbook](./ai-connections.md).

Exports and reports also enforce SQL-coordinated limits per actor across all
nodes and output formats. Admin Center configures starts per rolling minute
and active operations; the defaults are 10 starts and 1 active operation.
Admission remains held through file delivery. Rate rejection returns
`429 actor_rate_limit` with `Retry-After`; active-work rejection returns
`429 actor_concurrency_limit` without an estimated retry time. SQL coordination
failure returns `503 quota_check_unavailable` with `Retry-After: 5`, with no
local fallback. Monitor `operation == "generated_output.actor_admission"`
and its `capacity_reason` field separately from per-node generation capacity.

An export's overall lifetime is limited to 12 minutes, including delivery.
If admitted work still cannot settle, a watchdog terminates the application
process at 14 minutes, before SQL admission recovery at 15 minutes. Ensure the
runtime supervisor restarts terminated processes and investigate repeated
restarts alongside export failures.

HSA person verification uses a SQL Server-backed quota shared by every app
node: 50 requests per actor, 10 per actor-target combination, and 10 per target
in a minute-aligned
60-second fixed window. Evaluation stops at the first denied bucket. A denial
emits identity-free `capacity.throttled` with retry time. SQL coordination
failure emits identity-free `capacity.operation.failed`, returns generic `503`
with `Retry-After: 5`, and must alert operators; there is no process-local
fallback.

Generated output uses `429 capacity_busy` with `Retry-After: 5` when its
process-local concurrency slot is unavailable. Item and completed-file limits
return `422 output_limit_exceeded`. Generated-output error responses with status
`422`, `429`, and `503` include `Cache-Control: no-store`. Operators should tell
users to reduce selected rows or narrow report filters before retrying an
item-limit rejection. Timeout, temporary-storage, worker-memory, and unexpected
worker failures return stable `503` error codes. Client cancellation stops
cancellation-aware upstream work, keeps any non-cancellable direct render
admitted until it settles, and exposes no response body.

Per-node output concurrency protects each process in addition to the shared
actor quota. Scaling nodes increases aggregate generation capacity but does
not increase an actor's shared allowance.

## Recommended Alerts

The provider-neutral AI integration uses distributed queue, retry, and
circuit-breaker coordination for AI connections. Its required operator alerts
and recovery boundary are documented in the
[AI connections runbook](./ai-connections.md).

- `capacity.operation.failed` above 5 percent for AI flows over 15 minutes.
- More than 20 `capacity.throttled` events over 10 minutes, grouped by
  operation and `capacity_reason`.
- Any `quota_check_unavailable` failure for
  `generated_output.actor_admission`; check SQL availability, permissions,
  and lock pressure.
- Repeated `temporary_storage_unavailable` failures; check free space,
  configured spool-directory access, and `/api/ready`.
- Follow the [HSA verification alerts](./hsa-verification-observability.md#route-alerts)
  for quota coordination failures and sustained HSA verification impact.
- p95 `duration_ms` above 30 seconds for AI-assisted authoring.
- p95 `duration_ms` above 10 seconds for report data.
- Rising daily `cost` or `token_count` for AI-assisted authoring.

Operations is responsible for setting environment-specific thresholds and
reviewing capacity data at least monthly or before major releases.

## Reports and exports in Grafana

Open **Kravhantering reports and exports**. Select the service, environment,
report family, file format, and UTC interval. Ordinary reports and exports
enter the population when the route can identify a supported report family
and format. This includes requests that reach the route and stop during
validation, record lookup, access checks, or lifecycle checks before the
actor quota. The Action Log CSV export has this coverage. Viewing the
Action Log as a list is a separate operation.
The dashboard groups completed attempts by result and measures server duration
until the response ends, fails, is interrupted, or generation is declined.
The report count includes earlier observed attempts in the selected interval.
The collector receives a periodic metric for each supported report family and
format, even while it receives no attempts. The count is zero when those
deliveries are current and there were no attempts in the selected interval.
If the selected family and format have no delivery sample in the last three
minutes, their count is unknown. The technical failure rate divides technical
failures by all observed attempts, including quota and size declines. It is
unknown when the observed count is zero or delivery evidence is missing.

Use the terminal record to open its Tempo trace. Admission covers request
checks before generation, the shared actor quota and local capacity. Data
covers collection. Generation covers rendering and writing the file, including
CSV headers and rows. CSV collection and generation alternate as pages are
read and written. Read `data_ms` and `generation_ms` in the terminal record or
`active_duration_ms` on each CSV stage span for the time spent in that stage.
Each CSV span covers the interval from the stage's first activity to its last.
Worker-based PDFs have a child span for the worker's lifetime. Transfer
measures server stream delivery. Temporary storage errors can occur during
admission, generation, or transfer.

The JSON and OTLP forms of one terminal record share an `event_id`. Use
the report attempt counter for totals. When comparing logs, deduplicate by
`event_id`. Admission records and threshold warnings are separate events.
Shared Grafana uses fixed family, format, stage, outcome, and reason labels.
Access review, data subject, and archive export records use the protected
report channel with restricted readers. Archive exports have a fixed JSON
format, so the protected attempt includes early admission outcomes. Access
review and data subject exports enter that population once the route reads
JSON with a supported delivery format. If access is denied before the
request body is read, use the separate governance operation for the denial.
Add the channel to the source allowlist
of a dedicated protected journal only when its operator is approved to read
that area's data. The generic journal skips that channel by default.

### Confirm delivery

The report may have a complete file even if the client disconnected.
`generated_file=ready` confirms file generation and
`server_transfer=completed` confirms that the server delivered the full
file to its HTTP response stream. The server records client receipt as
unknown. To confirm receipt, an authorized client compares the number of
bytes of the received file after HTTP decoding with
`X-Generated-Output-Bytes`. Compare bytes after removing any HTTP transfer
or content coding. A short or interrupted response does not confirm receipt.
For a report that contains non-public information, give support the UTC time,
family, format, and byte counts without sending file content.

### Route report alerts

The provisioned rules start enabled. Match `receiver` within
`area=generated_output` to route repeated report failures to
`application_on_call` and storage or quota coordination to `operations`.
Set the evaluation window, thresholds, and pending periods for the
environment. An administrator or operator can pause the rules in
provisioning and reload them.

- First quota coordination failure. Check SQL availability, runtime
  permissions, and lock waits.
- Repeated temporary storage failures. The first failed attempt appears in
  Grafana. For repeat failures, check free space, write permission, and
  readiness.
- Repeated other technical failures. Check the family, format, and terminal
  stage. Check SQL lock waits during admission or collection, worker errors
  and limits during PDF generation, and delivery diagnostics during transfer.

The repeated technical failure rule holds a burst of three qualifying failures
in its 15-minute evaluation window while the family and format continue to
deliver metrics. The default pending period is five minutes. The rule excludes
quota coordination and temporary storage failures because their rules already
cover them. A change in the most frequent stage or reason updates the
notification details for that family and format. The pending period or
active alert continues. Retire environment-specific duplicate rules. In
development, compare a quota decline with controlled technical faults.
Keep one family and format above the threshold while changing its leading
failure stage. Verify that application on-call receives one alert after the
original pending period. Check that the first coordination failure and
repeated storage failures go to the configured operations destination.
