# Platform logging

Use the platform logging service to collect selected sources from the host
journal and manage their retention in **Admin Center → Logging → Settings**.
The platform operator defines the approved source selectors. Kravhantering
can read the resulting rules and change the retained days through the
private connection.

## Source configuration and access

Run the service on the host where the application and service jobs write
their journals. Give its service identity access to the selected journald
sources and a private persistent state directory. Run one collector for
that state directory. The collector records its journal cursor and resumes
after the last stored message. Give the host journal enough capacity to
retain messages until the collector has read them.

Use the provisioned unit names for the current topology in `journalSources`.
Only sources in that map are read. The example below approves application and
cleanup channels for two separate sources. Any other message from those
sources remains in the operator's protected journal.

```json
{
  "environment": "production",
  "directory": "/var/lib/kravhantering-logging",
  "journalSources": {
    "_SYSTEMD_USER_UNIT=kravhantering-app-runtime.service": "application",
    "_SYSTEMD_USER_UNIT=kravhantering-host-cleanup.service": "cleanup"
  },
  "sources": {
    "application": [
      "security-audit",
      "capacity-observability",
      "ai-run-observability",
      "write-observability",
      "otlp-export"
    ],
    "cleanup": ["transient-cleanup"]
  }
}
```

Use the older cleanup unit name only on hosts that still run that unit.
The service journal receiver exposes approved cleanup target summaries,
including the remaining count and oldest age when the runner supplies them.

Set `PLATFORM_LOG_OPERATOR_TOKEN` from a private service secret. For each
independent reader you provision, set the corresponding secret. Use a
distinct value of at least 32 URL-safe characters for each credential.

| Credential | Receiver access |
| --- | --- |
| `PLATFORM_LOG_OPERATOR_TOKEN` | Settings and protected journal |
| `PLATFORM_LOG_OPERATIONS_TOKEN` | Approved operational records |
| `PLATFORM_LOG_SECURITY_TOKEN` | Approved Security log records |
| `PLATFORM_LOG_SERVICE_JOURNAL_TOKEN` | Approved transient-cleanup records |

The operator credential is also required in the Kravhantering server.
Set `PLATFORM_LOG_URL` to the service origin. Admin Center requires the
Kravhantering Admin role and uses that server-only credential. The
collector listens on loopback port 21489 by default. Where the app runs in
a separate network namespace, provide a private TLS proxy to the collector.
Use distinct read-only credentials for receivers that read the
private platform route at `/records/<receiver>`. Each receiver exposes only its
own stream rows and approved payloads. Protect the state files and the
host journal with the platform's access policy.

Start the service from the
[matching release source](observability-provisioning.md#prepare-host-tools)
with its Node version and the configuration file.

```sh
node scripts/platform-logging/service.mjs /etc/kravhantering/platform-logging.json
```

Configure systemd to restart the service when it exits. Check that the
host journal records the expected service unit fields before enabling
external collection.

## Change retention and read a record

Each rule starts at 30 days. Choose the source and stream in **Logging →
Settings**, then check the destination and the allowed fields. Enter the
retention in days and save. For shorter periods, review the UTC cutoff
and confirm. The platform removes expired retained records during its
cleanup cycle. The host journal also follows its own host-level retention
policy. Check the retention required by your organization before you confirm
the cutoff.

In **Protected platform journal**, read rows in descending time order.
A row marked **received time** uses the journal's receipt timestamp
because the source did not supply a valid event timestamp. Select
**Open record** to see the protected content. The Action log in SQL Server
and the AI forensic evidence store retain their own access rules.

## Prova i utvecklingsmiljön

Kör en separat loggtjänst med egen lagringskatalog och oanvänd port.
Ange miljön `development`. Begränsa provet till en unik journalidentifierare
genom att använda `SYSLOG_IDENTIFIER` i `journalSources`. Använd samma
identifierare när du skriver testposten. Exemplet använder
`kravhantering-logging-fixture` som identifierare.

```sh
printf '%s\n' 'SYSLOG_IDENTIFIER=kravhantering-logging-fixture' \
  'MESSAGE=Oläsbar testpost' | logger --journald
```

Kontrollera att testposten har rätt källa och märkt mottagningstid i
**Loggning → Inställningar**. Stoppa den separata loggtjänsten när provet
är klart.

## Verify delivery

Open **Admin Center → Logging → Tests** to send one synthetic probe through
the application's configured OTLP metrics, traces and logs and the standard
Security audit log. Export acknowledgements come from the protected journal.
Final reception comes from an authenticated search at the configured receiver.
Search the reference again after the exporters and receivers have run.

Configure these private settings for the application and the platform.

<!-- markdownlint-disable MD013 -->

| Setting | Purpose |
| --- | --- |
| `OTEL_DELIVERY_GRAFANA_URL` | Authenticated Grafana origin for the approved receivers |
| `OTEL_DELIVERY_GRAFANA_TOKEN` | Read credential for the `Prometheus`, `Tempo` and `Loki` data sources |
| `PLATFORM_LOG_SECURITY_PROBE_TOKEN` | Distinct credential for synthetic Security log receipt lookup, configured in the application and platform log service |
| `PLATFORM_LOG_PROBE_GRACE_SECONDS` | Wait for the Security log receiver before counting an absence. Defaults to 90 seconds |
| `PLATFORM_LOG_PROBE_INTERVAL_SECONDS` | Synthetic Security log interval. Defaults to 60 seconds |

<!-- markdownlint-enable MD013 -->

Use a private, role-protected Grafana installation. Test datasource access
with both an authorized reader and a signed-out or unauthorized reader.
The application uses the receiver-specific credentials to return only
synthetic receipt status and timestamps. Access to individual records
continues to require sign-in and the receiver's own reader role. Use the
dedicated Security log reader for the actual record. The restricted probe
credential returns only a synthetic timestamp and record identifier.

- In Prometheus, filter `kravhantering_delivery_probe` by the approved service,
  environment and probe time. The metric sample contains the displayed number
  and uses fixed attribute names. The reference is kept out of metric labels.
- In Tempo, look up the displayed trace ID and compare the
  `probe.reference` attribute with the test reference.
- In Loki, filter the application stream for `telemetry.delivery.probe` and
  filter structured metadata by `probe_reference`.
- At the Security log receiver, use
  `GET /delivery/security-log/<test-reference>` with the Security log reader.
  Use the returned ID to read `/records/security-log/<id>` at that receiver.

After an exporter failure, send a fresh probe to verify final reception.
An old confirmed receipt remains historical evidence. The current OTLP
status becomes unknown when handoff or receipt evidence is stale. The
platform keeps recent test references for up to 24 hours and bounds the
retained book to 600 probes.

### Route the Security log delivery alert

Provision the [Security log delivery rule](../../dev/grafana/provisioning/alerting/security-log-delivery.yml).
The **Security log delivery interruption** rule starts enabled. Route
`operation=telemetry.security_log_delivery` to the platform on-call
destination. Use one notification policy for confirmed Security log delivery
interruptions per environment. Select the evaluation window and pending
period based on expected delivery delay and the configured probe cadence.
The default evaluates once a minute and waits two minutes before notifying.
An administrator or operator can pause the rule with `isPaused` and reload
provisioning.

The rule relies on a scheduled synthetic source entry found in the protected
journal and a successful authenticated lookup that found no corresponding
entry in the Security log after the grace period. A missing local source or
a failed lookup gives unknown evidence. The alert's first actions are to
check the protected journal, the collector routing, and the Security log
receiver. Verify receipt of the actual notification after exercising a
controlled interruption in the development environment.

### Record the environment handover

Record the environment and application release, approved receiver and
reader role for each signal, platform and final receiver retention, and
the policy owner. Include the probe reference, handoff and receipt times,
access decisions, outage and recovery findings, alert delivery time and
reviewer. Record a separate confirmation for each environment tested.
