# CSP violation reporting

Production application pages and API documentation use an enforcing CSP with
`report-to csp` and `Reporting-Endpoints: csp="/api/security/csp-reports"`.
The policy uses modern reporting only (`report-to`, without `report-uri`).
The application is the internal collector. No external destination, subscription
or separate service is needed. The bundled nginx serves the documentation with
the same reporting destination and a single value for each security header;
application page nonces remain per request.

The receiver accepts anonymous native browser POSTs with
`application/reports+json` batches or `application/csp-report` envelopes. It ignores
unsupported report types. Cookies may accompany browser delivery but are never
used as report-author identity. No custom application header is required. See
[ADR 0062](../adr/0062-anonym-native-csp-rapportering.md) for the anonymous
reporting decision.

## Logging and privacy

Filter platform JSON logs on `channel: security-audit` and
`event: security.csp.violation_reported`. Events are untrusted diagnostic telemetry,
not evidence of a successful attack or a verified user action. `outcome: success`
means the collector accepted the report for logging; it does not describe whether
an attack succeeded. `actor.source` is always `anonymous`. Request metadata is
fixed to `POST /api/security/csp-reports`, without a request ID.

Only these diagnostic fields appear under `detail` in each event:

<!-- markdownlint-disable MD013 -->

| Field | Values |
| --- | --- |
| `directive` | Recognized CSP directive name, otherwise `unknown` |
| `blockedResource` | `inline`, `eval`, `wasm-eval`, `data`, `blob`, `same-origin`, `cross-origin`, `unknown` |
| `surface` | `application`, `api-documentation`, `unknown` |
| `environment` | Server deployment environment or NODE_ENV: `production`, `staging`, `prodlike`, `development`, `test`, `unknown` |
| `version` | Application package version from the deployed build |

<!-- markdownlint-enable MD013 -->

The top-level `ts` is server receipt time, never a browser timestamp. Surface
classification uses the configured public OIDC redirect origin, as CSRF does,
not the internal proxy address or untrusted Host/Origin headers: `/en`, `/sv`,
their descendants and `/` are application pages; `/api-docs` and its descendants
are documentation.
It is diagnostic classification, not proof of the originating page. Raw URLs,
paths, queries, fragments, referrers, policy text, nonces, samples, nested extras,
cookies, credentials, identities, IPs and user agents are discarded before logging.
Rejected input creates no report-specific error log and is never reflected in a
response. URL values are never fetched.

Security-log collection, restricted access, retention and optional SIEM forwarding
remain owned by the deployment's operations/security process. Use the existing
approved security-log retention schedule and authorized log-reader roles; this
feature does not create an application viewer, SQL store or a new retention
schedule. Existing [access-log privacy and client-IP trust rules](access-log-and-client-ip-trust.md)
continue to apply, including overwriting the trusted client-IP header at the edge.

## Monitor the collector and the protected receiver

Use **CSP collector and edge** in the Operations Grafana. The collector
configuration uses the saved settings read from SQL Server. The app records
one terminal outcome per request reaching the collector. nginx records one
terminal outcome per closed native report POST. Compare the two populations to
distinguish an edge rejection from an application rejection or settings read
failure. The edge tracks exact counts in a 15-minute window. The application
request panel estimates its 15-minute counts by comparing the latest cumulative
counter samples within three minutes before each window boundary. Both boundaries
require all three counters and a recent configuration observation from the same
application instance. The observation records when the application last checked
the saved setting, including a failed read. The configuration panel shows the
setting or its read failure separately.

An observed idle window shows zero for all three application outcomes. If any
instance observed during the selected window lacks the required evidence, the
application panels leave a gap for that environment. The application technical
failure share divides technical errors by all observed terminal outcomes and
requires at least one closed request.

HTTP 204 includes accepted and discarded requests. The existing synthetic
Security log probe can confirm the delivery path, while the delivered state for
an individual browser report stays unknown in the Operations view.

Add the nginx journal unit selector to
[platform logging](platform-logging.md) and approve its `csp-edge` channel.
Approve `security-audit` on the application source. Use the private platform
logging origin in each Prometheus scrape configuration.

<!-- markdownlint-disable MD013 -->

| Scrape endpoint | Credential | Grafana data source UID |
| --- | --- | --- |
| `/metrics/csp-edge` | `PLATFORM_LOG_OPERATIONS_TOKEN` | `CspEdgePrometheus` |
| `/metrics/csp-security` | `PLATFORM_LOG_SECURITY_TOKEN` | `CspSecurityPrometheus` |

<!-- markdownlint-enable MD013 -->

Use bearer authorization from a secret file for each scrape. Only the Operations
Prometheus scrapes the edge metrics. Provision the `Prometheus` datasource in the
Operations dashboard with the application's ordinary OpenTelemetry metrics.
Run a separate Security Prometheus and provision its datasource and **Received CSP
reports** dashboard only in a Grafana with access restricted to approved Security
log readers. Retain the private platform log connection for individual events.
The shared Operations Grafana receives no Security datasource or report counts.

The Security dashboard counts each record received in the last 15 minutes by
registered event, directive, blocked resource, surface, environment and
application version. Query the approved Security log for individual events.
No visible sample means unknown, including when the latest observations have
expired from the selected window.

## Admin control and upgrade

Migration `0066_csp_violation_logging.mjs` enables CSP violation logging by
default, including on existing installations. Apply the normal
migration/required-seed release step before starting the updated application.
Required seed preserves the saved logging setting.
Deploy the matching nginx configuration with the application. No new environment
variable, SQL permission or external service is required.

An administrator can change `Log CSP violations` in
Admin Center > Settings > Security. The switch saves immediately and only controls
logging.
Disabled collectors still bound and discard incoming reports with empty `204`
responses. Browsers, queued reports and static documentation may continue sending;
CSP enforcement remains active.

A saved change applies across instances without restart. A request already
processing when the setting changes may finish with its earlier value.
A settings-read failure returns empty `503` and drops the report; it never restores
the enabled default. At most once per minute per process it emits the fixed
warning `CSP report logging unavailable: settings read failed`, without an exception
message or report content. Investigate database readiness using ordinary platform
health signals.

## Fixed safety limits

All limits are per application process, including while logging is disabled.
Instances have independent budgets; they are not a deployment-wide distributed
quota. Fixed windows last 60 seconds and reset counters and source state together.
Restarts reset transient state. A shared trusted source, including a shared NAT,
shares its source budget; missing trusted IPs share one `unknown` bucket. IPs are
held only for admission, cleared each window, and never included in CSP events.

<!-- markdownlint-disable MD013 -->

| Limit | Default |
| --- | --- |
| Actual streamed bytes before JSON parsing | 65,536 (64 KiB), regardless of Content-Length |
| Native batch length | 20 entries, including unsupported types |
| Parsed string / object-key length | 4,096 / 128 characters |
| Parsed depth / visited values | 8 / 2,048, root at depth zero |
| Body read deadline | 5 seconds for the entire stream |
| Concurrent processing requests | 8 |
| Requests per source / total per window | 30 / 120, including rejected input |
| Accepted CSP report events per source / total per window | 60 / 240 |
| Distinct tracked sources | 64; new sources are rejected when full, no eviction |

<!-- markdownlint-enable MD013 -->

Accepted reports consume event budgets even when logging is disabled or a
settings read fails. The limits are fixed and cannot be changed in Admin Center.

Responses have no body and use `Cache-Control: no-store`: `204` accepted/discarded,
`400` malformed or field/depth bounds, `413` byte/batch limit, `415` unsupported
media, `408` body deadline, `429` rate/capacity/source limit,
`503` settings unavailable.
The collector does not promise retry or report delivery.

## Synthetic verification and browser compatibility

Run the local release-build Chromium AUTH-13 scenario in the development
environment.

```sh
npm run test:integration:prodlike -- authentication/csp-reporting.spec.ts \
  --grep 'AUTH-13:'
```

It requires captured server stdout; for an already running server, set
`CSP_REPORT_SERVER_LOG` to that stdout file. The scenario temporarily changes the
logging switch and restores its original value. It verifies that a nonce-free
inline script stays blocked on application and documentation pages, and that
sanitized server events appear only while logging is enabled.

Use a development edge configured to reject a controlled test request. First
verify that an enabled collector sends a batch with two reports to the
protected receiver over one request. Repeat with collection disabled and
verify HTTP 204 with zero new Security log events, then verify the edge
rejection in the Operations dashboard. Confirm the actual Security log reader
can find the two individual events and the Operations reader has no access.
Record separate request and report counts with the UTC window and environment.

Select a quiet 15-minute window with fresh application metrics at both
boundaries. Verify three zero application outcome counts and a gap in the
application failure share. Record the selected service, environment and UTC
window.

AUTH-13 verifies native delivery with Chromium through an HTTPS test edge.
Its edge uses a different port from the configured public origin, so those events
have `surface: unknown`. For deployment verification, also check the reporting
headers above through the public HTTPS endpoint on both application and
`/api-docs` pages; see
[API documentation edge verification](api-docs-edge-verification.md).

Native delivery requires browser support for `report-to` and
`Reporting-Endpoints`. Browsers without that support still enforce the CSP but
do not send violation reports. The collector also accepts legacy envelopes and
normalizes them to the same event contract. Firefox and WebKit native delivery
are outside the automated verification described here. Delivery is best effort;
blocking enforcement does not depend on a report reaching the receiver.

Native delivery semantics follow the
[Reporting API](https://www.w3.org/TR/reporting-1/#delivery) and
[CSP reporting specification](https://www.w3.org/TR/CSP3/#report-violation).
