# Requirements Library monitoring

Use the **Kravhantering Requirements Library** dashboard to compare browser
outcomes with server responses and find slow server reads. Select the service,
environment, release and time window. Calculate the technical server error
rate using all completed attempts for the same operation and source.

## Read the dashboard

The browser panel shows openings of the home entry and Requirements Library,
and attempts to display a selected requirement or history. A browser fallback
after a successful library response reports a render error. A failed read
shown to the user reports a read error. A render failure after an already
observed successful opening is a separate rendering observation. Closing a pending detail reports an
aborted attempt. For browser attempts with no report, the browser outcome is
unknown. Server reads and browser attempts have separate denominators.

The server panel separates the first page, continuation, refresh and
prefetch. A successful empty search is included. A prefetched response can
satisfy a later selection without another server read. Choosing a version in
the expanded library detail uses the history already received. A direct
version link can require a separate title read. Workflow metadata calls made
by the detail are measured separately.

Shared observations include a fixed view, operation, population, source,
reason, outcome, environment, release, UTC time and optional duration. Browser
reports use the authenticated same-origin endpoint. The receiver assigns the
UTC timestamp and takes the release from the receiving application build.
Use the deployment's normal release routing when comparing observations during
a rolling upgrade. Dashboard panels show unknown values when applicable
observations are missing or delivery is stale. Follow a linked trace only
with Tempo access. For individual SQL failures see the
[restricted diagnostic procedure](./sql-error-references.md).

## Route opening alerts

The provisioned **Requirements Library opening failures** rule is active by
default. It evaluates browser read and render errors during real library
openings. Prefetches and server reads alone can contribute evidence to the
dashboard. The alert groups failures by environment and release. It starts
at three failures in 15 minutes. Set the threshold, evaluation window and
notification policy for the target environment. A Grafana administrator or
operator can pause the rule.

Route the `operation=requirements_library.open` label to the application
on-call contact point. Group messages by environment and release and keep one
rule for this opening failure population. Check whether other rules would
notify on the same failures before enabling a second destination. When
notified, compare the affected release's browser render and read failures
with the first-page server outcome. If the server response succeeded, start
with the rendering path. If technical server failures increased, start with
the affected operation and selected server traces.

## Verify a development receiver

Use the isolated Grafana, Prometheus, Loki and Tempo development stack from
the [development guide](../development/devcontainer-developer-workflow.md#local-capacity-dashboard).
Use a development-only contact point. Record the environment and the UTC
time, operation, release and count from a received notification.

Run the library observability release smoke cases against the development
verification target. The controlled browser response demonstrates a render
failure after the real server completed successfully. The other cases compare
an empty search, a delayed response, an abandoned selection, a reused
prefetch and a locally selected version. For an alert receipt, repeat a
failed opening until Grafana fires and check the actual contact point. If
using a lower development test threshold, restore the normal rule after
the check.
