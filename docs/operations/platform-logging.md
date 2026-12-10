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
    "_SYSTEMD_USER_UNIT=kravhantering-transient-cleanup.service": "cleanup"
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

Start the service with the deployment Node version and configuration file.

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
