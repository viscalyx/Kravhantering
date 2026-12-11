# Requirements Library monitoring

Use the **Kravhantering Requirements Library** dashboard to compare browser
outcomes with server responses and find slow server reads. Select the service,
environment, release and time window. Calculate the technical server error
rate using all completed attempts for the same operation and source.

## Read the dashboard

The browser panel shows openings of the home entry and Requirements Library,
and attempts to display a selected requirement or history. A browser fallback
after a successful library response reports a render error. A technical read
failure that prevents a linked detail from opening reports a read error.
A denied or missing detail reports a rejection. A render failure after an
already observed successful opening is a separate rendering observation.
Closing a pending detail reports an aborted attempt. When a selection in the
application opens a standalone detail in the same tab, the duration starts
at selection and includes the wait for the destination page. This covers
version choices, implementing version links, linked requirements in
**Priority scale**, **Norm library** and **Requirements packages**, and
**View latest** after an edit conflict. Leaving while the destination is
pending reports an aborted attempt. When a standalone detail loads directly,
timing starts when the detail mounts. For attempts with no report, the
browser outcome is unknown.

A server render failure that reaches the error view after a detail or
history selection ends that browser opening once as `server_render_error`,
with the elapsed time and fixed view name. Compare it with the server's
`operation=render`, `outcome=technical_error` observations for the same
view, environment, release and time window. A direct visit that fails
before the detail mounts has a server observation only.

The server panel separates the first page, continuation, refresh and
prefetch. A successful empty search is included. A prefetched response can
satisfy a later selection without another server read. Choosing a version in
the expanded library detail uses the history already received. A direct
version link can require a separate title read. Workflow metadata calls made
by the detail are measured separately.

For the home entry, compare browser observations with server
`view=home`, `operation=navigation` in the same environment, release and time
window. The server measures GET requests to `/` and reports login redirects
and HTTP 4xx responses as rejected. HTTP 5xx responses and known server
render failures are technical errors. A closed response before completion
counts as aborted. Select `source=requested` for regular navigations.
The localized shortcuts `/sv` and `/en` redirect directly to the library,
outside the home view population.

For the main library, use `view=requirements_library` and
`operation=navigation` to see completed server page outcomes. Both direct
visits and in-app navigations can record technical errors, including a
render failure in a streamed HTTP 200 response. A server render failure
keeps the browser outcome unknown when the browser sends no observation.
The server records prefetches under `source=prefetch` and genuine
navigations under `source=requested`. When Next.js retries a failed
navigation fetch as a full document request, the server panel includes both
requests. Check `opening_failure=true` in the approved library observations
to identify server failures that qualify for the opening alert.

Shared observations include a fixed view, operation, population, source,
reason, outcome, environment, release, UTC time and optional duration. Browser
reports use the authenticated same-origin endpoint. The release identifies the
build that served the browser document, so an open tab can continue reporting
that release after an upgrade. The receiver records `release=unknown` for a
report from a legacy tab or any report whose release proof it cannot verify.
The receiver assigns the UTC timestamp and environment. For server reads it
records the build that handled the read.

Browser panels and the opening alert use receiver freshness in the selected
environment. Compare their release groups with the server reads in the same
time window. Treat the `unknown` release group as observed outcomes with
no verified release. Dashboard panels show unknown values when applicable
observations are missing or delivery is stale. Follow a linked trace only with
Tempo access. For individual SQL failures see the
[restricted diagnostic procedure](./sql-error-references.md).

## Route opening alerts

Use the release-matched dashboard and alert rule from the
[monitoring provisioning guide](observability-provisioning.md#provision-grafana).
The provisioned **Requirements Library opening failures** rule is active by
default. It counts browser read and render errors during main-library
openings and terminal failures of requested server navigations to that
page. A direct or retried document that fails qualifies once, as does a
streamed React Server Component response that renders the error boundary.
A failed navigation fetch followed by a successful document adds no
opening failure. Each server response supplies one diagnostic observation
even if Next.js reports multiple render errors. Earlier releases that
lack the terminal failure marker remain visible in server diagnostics.
Prefetches, background cache refreshes, API reads, detail and history
openings, and errors after a browser opening has already succeeded are
outside the alert population. The alert groups failures by environment and
release. It fires at three failures in 15 minutes when observations are
current. Set the threshold, evaluation window and notification policy for the
target environment. If you change the window, apply the same duration to the
failure count, the baseline offset and the Grafana query range. To pause
the provisioned rule, set `isPaused: true` and reload the alert rules.

Route the `operation=requirements_library.open` label to the application
on-call contact point. Group messages by environment and release and keep one
rule for this opening failure population. Check whether other rules would
notify on the same failures before enabling a second destination. When
notified, compare the affected release's requested server page outcomes,
browser render and read failures, and first-page server reads. If both the
server page and first-page read succeeded, start with the rendering path.
If technical server failures increased, start with the affected operation
and selected server traces. For an alert with an unknown release, compare
outcomes in the same environment and time window.

## Verify a development receiver

In the [matching source checkout](observability-provisioning.md#prepare-host-tools),
follow **Local capacity dashboard** in the devcontainer developer workflow
to start the isolated development receiver. Connect the development release
verification target to it and configure a development-only contact point.

Run the library observability release smoke cases against the development
verification target. Set `PLAYWRIGHT_BASE_URL` to that target's origin.

```sh
npm run test:release-smoke -- library-observability.spec.ts
```

For the home entry, run the case matching `serves the authenticated home
entry`. It checks the root response, the saved English preference and the
browser observation for the served release. In the same window, request
`/` without a session and observe the login redirect before following it.
In Grafana Explore, query `kravhantering_library_attempts_total` with the
following filters and the served build's release label.

```promql
kravhantering_library_attempts_total{view="home",operation=~"navigation|open|render"}
```

Compare samples before and after the requests for the selected service and
environment. Expect one requested server success for the signed-in request,
one requested server rejection for the signed-out request and a browser
opening success for the signed-in visit. Check the timestamped observations
in the approved library logs. The signed-out visit has unknown browser
outcome when no observation arrives.

The controlled responses demonstrate a render failure with the served build's
release after the server completes successfully and a read failure for a
linked detail. The other cases cover an empty search, a delayed response,
an abandoned selection, a reused prefetch and a locally selected version.
They also hold standalone version routes before they mount and verify the
duration of a successful version selection, an abandoned implementing
version link and a successful opening from **Priority scale**.
Repeat the failed library opening until Grafana fires, then confirm receipt
in the configured contact point. Record the environment, release, operation,
count and UTC time from the notification. If you lower the development
threshold for this check, restore the normal rule afterward.
