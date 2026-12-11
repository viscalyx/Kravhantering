# Stewardship monitoring

Use **Kravhantering write attempts** in Grafana. Select the environment,
application service, operation and time window. The operation selector
includes norm references, requirement packages, requirement-selection
questions and answers, and RFI questions, suggestions and lists.

Select these operation prefixes to locate the affected workflow.

- `norm_reference.*` covers norm library reads and changes.
- `requirement_package.*` covers package content, co-authors and lifecycle.
- `selection_question.*` and `selection_answer.*` cover questions, answers,
  visibility and lifecycle.
- `rfi_question.*`, `rfi_suggestion.*` and `rfi_list.*` cover RFI questions,
  suggestions, scope, assessments and locking.

Each completed server attempt contributes once to the selected population
before trace sampling. The technical failure rate divides technical failures
by all completed observed attempts for the selected operation and window.
Expected rejections are part of the denominator. The response-time
distribution measures from application ingress through the complete server
response, including validation, authorization and SQL Server access. The
application measures individual MCP norm reference tool results separately
from their enclosing HTTP transport. An empty observation with unavailable
or stale delivery is unknown. Check the observation age before interpreting
a volume of zero.

## Confirm an RFI list lock

1. Select `rfi_list.lock` and the time of the reported failure. Read the
   response outcome and write outcome separately in the operation log.
2. If a sampled trace is available, check the `write`, `audit` and
   `readback` stages. The lock and its Action log entry commit together.
   A readback failure after commit has response outcome `technical_error`
   and write outcome `committed`.
3. Use the user's support reference and UTC time in the protected
   application journal. The diagnostic gives the affected specification.
   If the failure came from SQL Server, the same reference locates the
   protected SQL diagnostic.
4. With access to that specification, reload its RFI question list and
   check whether it is locked and which revision is current. An authorized
   Action log reader can find the lock action for that specification and
   compare its recorded lock revision. Later lock and unlock actions can
   advance the revision.
5. Confirm the saved result to the user. When the write outcome is unknown,
   verify the list and the applicable Action log before advising a retry.

Access to the shared operations dashboard exposes bounded operation names,
times, status and reason categories. Keep specification identities, lock
revisions, security details and business content in the authorized views and
protected journal.

## Verify the receiver

In development, use a disposable SQL Server database and an isolated
OpenTelemetry service name. Check one mutation and its saved result in each
stewardship area. In the disposable database, temporarily make the read of RFI
assessment history unavailable to the application database user while
leaving the lock write and Action log available. Send a normal lock request,
restore read access, then confirm the saved lock, revision and Action log
entry. Compare the returned reference and UTC timestamp to the protected
journal.

Record the environment, service, operation and time window. In Grafana,
compare the attempt count with the terminal log, check the technical failure
rate, and open the associated trace. Check also an expected rejection before
writing and ensure only the failed readback counts as a technical failure.
