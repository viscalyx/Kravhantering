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
cleanup channels for two separate sources. The collector keeps messages from
these sources locally even when no forwarding rule applies. Channels that
start with `restricted-` always stay in the private journal. List any source
whose entire journal requires this protection in `privateSources`. The
collector keeps unknown, missing and unreadable channels from those sources
in their private unclassified stream.

```json
{
  "environment": "production",
  "directory": "/var/lib/kravhantering-logging",
  "journalSources": {
    "_SYSTEMD_USER_UNIT=kravhantering-app-runtime.service": "application",
    "_SYSTEMD_USER_UNIT=kravhantering-host-cleanup.service": "cleanup"
  },
  "privateSources": [],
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

<!-- markdownlint-disable MD013 -->

| Credential | Receiver access |
| --- | --- |
| `PLATFORM_LOG_OPERATOR_TOKEN` | Ordinary settings and protected journal |
| `PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN` | All retained records, actual private OTLP handoffs, private settings and retention |
| `PLATFORM_LOG_OPERATIONS_TOKEN` | Approved operational records |
| `PLATFORM_LOG_SECURITY_TOKEN` | Approved Security log records |
| `PLATFORM_LOG_SERVICE_JOURNAL_TOKEN` | Approved transient-cleanup records |

<!-- markdownlint-enable MD013 -->

The operator credential is also required in the Kravhantering server.
Set `PLATFORM_LOG_URL` to the service origin. Admin Center requires the
Kravhantering Admin role and uses that server-only credential. The
collector listens on loopback port 21489 by default. Where the app runs in
a separate network namespace, provide a private TLS proxy to the collector.
Use distinct read-only credentials for receivers that read the
private platform route at `/records/<receiver>`. Each receiver exposes only its
own stream rows and approved payloads. Protect the state files and the
host journal with the platform's access policy.

Set `PLATFORM_LOG_PRIVATE_JOURNAL_TOKEN` only on the collector and give it to
operators who are approved to read all the selected sources, including
restricted governance records. The same collector retains private streams when
this optional credential is absent. Source restrictions and local retention
apply independently of forwarding to other receivers. Keep collector backups
under the same protections as the private state directory.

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
retention in days and save. For shorter periods, review the UTC cutoff and
confirm within five minutes. The first cleanup removes records older than
the confirmed cutoff. After that, the cutoff moves according to the new
retention period. The host journal also follows its own host-level retention
policy. Check the retention required by your organization before you confirm
the cutoff.

In **Protected platform journal**, read rows in descending time order.
A row marked **received time** uses the journal's receipt timestamp
because the source did not supply a valid event timestamp. Select
**Open record** to see the protected content. The Action log in SQL Server
and the AI forensic evidence store retain their own access rules.

On the collector, use the private journal credential to read the full
chronology at `GET /records/private-journal`. Open a record with
`GET /records/private-journal/<id>`. The `next` cursor works as the
`before` parameter for the next page. The same credential gives access to
private stream settings at `GET /settings`. To shorten private retention,
request the UTC cutoff with `POST /retention/preview` and send the resulting
confirmation with `PATCH /retention`. Both requests take the stream `id` and
`days`. Include the returned `confirmation` in the change request. The
platform starts private streams at the same 30-day default and applies
expiry even when no private reader is configured.

## Prova i utvecklingsmiljön

Kör en separat loggtjänst med egen lagringskatalog och oanvänd port.
Ange miljön `development`. Begränsa provet till en unik journalidentifierare
genom att använda `SYSLOG_IDENTIFIER` i `journalSources`. Använd samma
identifierare när du skriver testposten. Exemplet använder
`kravhantering-logging-fixture` som identifierare.

```sh
printf '%s\n' 'SYSLOG_IDENTIFIER=kravhantering-logging-fixture' \
  'MESSAGE=Oläsbar testpost' | logger --journald
printf '%s\n' 'SYSLOG_IDENTIFIER=kravhantering-logging-fixture' \
  'MESSAGE={"timestamp":"2026-02-30T12:00:00Z"}' | logger --journald
```

Kontrollera att båda testposterna har rätt källa och märkt mottagningstid i
**Loggning → Inställningar**. Skriv sedan en syntetisk post med kanalen
`restricted-report-observability` från samma provkälla utan att lägga till
kanalen i `sources`. Kontrollera att den privata läsaren ser både den och den
oläsbara posten i tidsordning och kan öppna posterna. Kontrollera att en
vanlig administratör och en driftläsare varken ser den begränsade postens rad
eller kan öppna den med dess identifierare. Prova också en oläsbar post från en
källa i `privateSources`. Starta om provtjänsten utan den privata
läsbehörigheten och kontrollera att den privata läsvägen nekar åtkomst.
Återställ läsbehörigheten och kontrollera att posten går att läsa igen.
Stoppa provtjänsten när provet är klart.

## Verify delivery

Open **Admin Center → Logging → Tests** and choose an **Observation type**.
**OTLP and Security audit log** follows the configured OTLP metrics, traces
and logs and the ordinary Security audit log. Choose **Security audit log**
or **Capacity log** to send one ordinary log probe and get its own reference.
Shared and private governance OTLP appear on separate rows. The private
rows are marked **synthetic probe** and show startup and recurring probe
handoffs from the protected journal. Final test reception comes from an
authenticated search at the configured receiver. Search the reference again
after the exporters and receivers have run.

Configure these private settings for the application and the platform.

<!-- markdownlint-disable MD013 -->

| Setting | Purpose |
| --- | --- |
| `OTEL_DELIVERY_GRAFANA_URL` | Authenticated Grafana origin for the approved receivers |
| `OTEL_DELIVERY_GRAFANA_TOKEN` | Read credential for the shared `Prometheus`, `Tempo` and `Loki` data sources |
| `OTEL_GOVERNANCE_DELIVERY_GRAFANA_URL` | Distinct Grafana origin for the private governance data sources |
| `OTEL_GOVERNANCE_DELIVERY_GRAFANA_TOKEN` | Read credential issued by the private Grafana for its `Prometheus`, `Tempo` and `Loki` data sources |
| `PLATFORM_LOG_SECURITY_PROBE_TOKEN` | Distinct credential for synthetic Security log receipt lookup, configured in the application and platform log service |
| `PLATFORM_LOG_PROBE_GRACE_SECONDS` | Wait for the Security log receiver before counting an absence. Defaults to 90 seconds |
| `PLATFORM_LOG_PROBE_INTERVAL_SECONDS` | Synthetic Security log interval. Defaults to 60 seconds |

<!-- markdownlint-enable MD013 -->

Use a private, role-protected Grafana installation. Test datasource access
with both an authorized reader and a signed-out or unauthorized reader.
The application uses the receiver-specific credentials to return only
synthetic receipt status and timestamps. Access to individual records
continues to require sign-in and the receiver's own reader role. The
application never uses the shared reader credential for private lookup. If
the private exporter is disabled or the private lookup credentials are
missing, private current reception is unknown. Use the
dedicated Security log reader for the actual record. The restricted probe
credential returns only a synthetic timestamp and record identifier.

- In Prometheus, filter `kravhantering_delivery_probe` by the approved service,
  environment and probe time. The metric sample contains the displayed number
  and uses fixed attribute names. The reference is kept out of metric labels.
- In Tempo, look up the displayed trace ID and compare the
  `probe.reference` attribute with the test reference.
- In Loki, filter the application stream for `telemetry.delivery.probe` and
  filter structured metadata by `probe_reference`. In the private receiver,
  the synthetic observations also use the fixed `delivery_route` attribute
  with value `private`.
- At the Security log receiver, use
  `GET /delivery/security-log/<test-reference>` with the Security log reader.
  Use the returned ID to read `/records/security-log/<id>` at that receiver.
- At the operations receiver, use `GET /delivery/operations/<test-reference>`
  with the Operations log reader. Open `/records/operations/<id>` to verify
  `capacity.delivery.probe` on `capacity-observability`. Its approved
  `event_id` contains the test reference. The probe contributes only a log.
- With the Platform log operator, locate the Security log probe at
  `GET /delivery/protected-journal/<test-reference>`. For a Capacity log
  probe, add `?type=capacity-log` to that URL. The returned protected record
  ID and UTC time identify the row under **Logging → Settings**. Open the row
  and compare source, channel, event type and time with the approved receiver.

After an exporter failure, send a fresh probe to verify final reception.
For the private route, use the qualified journal reader to check the latest
actual batch handoff separately from the test shown in Admin Center. Follow
[Protected governance monitoring](governance-observability.md#verify-private-delivery).
An old confirmed receipt remains historical evidence. The current OTLP
status requires a recent handoff and a recent receipt verified with the
configured Grafana origin and reader credential. Changing or disabling a
reader makes its current reception unknown until an authorized lookup at
the configured receiver finds a recent probe. If the receiver is
unavailable or rejects the read, its current reception is unknown. Once
the receiver can be read again, send a fresh probe and check that the
receiver finds it. A successful empty lookup after the outage leaves
current reception unknown and preserves the earlier receipt time. An
empty lookup during normal operation can retain a recent confirmation.
The platform keeps recent test references for up to 24 hours and bounds
the retained book to 600 probes.

Send a fresh probe after repointing a data source behind the same Grafana
reader configuration. Check its receipt to verify delivery to the new
destination.

A confirmed Security log receipt remains in the delivery history. Current
reception requires an authorized lookup that finds a recent probe at the
configured Security log receiver. If its probe credential is missing or
the lookup fails, current reception is unknown. The protected journal
handoff is checked independently.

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
