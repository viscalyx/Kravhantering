# HSA verification monitoring

In Grafana, open **Kravhantering HSA verification**. Select the environment,
application service and UTC period. The dashboard compares the selection
with the immediately preceding period of the same length. The lookup
outcome selector applies to the external response time and observation
count panels. The timeout panel always shows all observed external timeouts.

- **Local verification** includes reuse of a known person, a quota
  rejection, failed quota coordination, failed local reads and missing
  integration configuration.
- **External lookup** starts when the HSA client begins a lookup and ends
  when it can interpret a result or when the attempt fails. Client time
  includes authentication where used. A hit and an expected no-match
  response are valid outcomes. An observed authentication error, client
  timeout, technical response or unknown failure is a technical failure.
- The technical failure rate uses all completed observations for the same
  population and period as its denominator. Each recorded attempt counts
  once before trace sampling. An empty duration distribution has no
  percentile. A missing or stale receiver observation gives **Unknown**.

Use Loki Explore to find terminal `hsa.verification.observed` records by
environment, application service, operation and UTC time. Sampled attempts
include a link to Tempo to inspect recorded quota, local read, authentication
and lookup stages. The lookup span includes the TLS connection stage for a
new connection. The percentile measures client time after quota admission.
The stage shows where the app observed the response or failure. An unknown
failure requires more evidence to locate its source.

Use the protected application journal's `hsa_app_lookup_completed` event
for the existing HSA correlation ID, UTC time and bounded outcome. A sampled
record also carries the corresponding trace ID. Share the time and HSA
correlation ID only with authorized operations and the HSA integration
owner. The Security audit log holds verification and quota audit outcomes
for an authorized reader. The shared metrics, traces and operational logs
contain fixed categories and durations. Keep person identifiers, search
values and correlation IDs in their approved protected sources.

## Route alerts

Provision both rules with the HSA verification dashboard. They start
enabled. An administrator or operator can set `isPaused` and reload
Grafana provisioning.

- **HSA quota coordination failure** goes to operations. Check SQL Server
  availability, runtime role permissions, locks and migration status.
- **Sustained HSA verification impact** goes to the application on-call
  destination. For `local_verification`, check quota coordination and local
  SQL reads, and confirm the HSA integration configuration. For
  `external_lookup`, inspect the authentication and lookup trace stages, then
  contact the HSA integration owner.

Route `area=hsa_verification` with `team=operations` or
`team=application_on_call` to the applicable destination. Replace overlapping
capacity alerts for HSA quota coordination and avoid paging twice for the
same dependency. The shipped rules evaluate each minute. The operations rule
detects one coordination failure in five minutes. The on-call rule evaluates
each environment, application service and operation independently. It pages
when either condition holds for five minutes.

- At least three blocking failures in 15 minutes. These include quota
  coordination, local read and configuration failures for local verification,
  and authentication errors, timeouts, technical errors and unknown failures
  for external lookups.
- External lookup p95 above one second in 15 minutes, with at least three
  measured responses in that period across hits and no matches.

Ordinary quota rejections and fast no-match responses are expected. Both
rules require a receiver observation less than three minutes old. Use the
agreed windows and thresholds for the environment.

In development, verify two equal periods with synthetic HSA identities and
an isolated TLS receiver. Increase response time in the second period and
make some calls exceed the client timeout. Verify the page for slow no-match
responses and for repeated local read or configuration failures. Confirm
local reuse, ordinary quota rejection and fast no-match responses stay quiet.
Verify a matching protected journal record and both notification destinations
with UTC delivery times, including the first quota coordination warning.
