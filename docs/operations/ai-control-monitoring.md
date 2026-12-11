# AI Control Monitoring

Use the **Kravhantering AI controls** dashboard to check the latest model
verification, active-profile resolution, manual health check, automatic health
probe, and controlled safety check. Select the environment and service before
comparing results. Each terminal control counts once. A retry adds a new
attempt. The technical failure rate uses all completed control attempts in
the selected group and period. The dashboard shows **Unknown** when current
evidence is absent or older than the configured freshness limit.

A model candidate check runs in Admin Center. An unsuccessful candidate
check does not change an active profile. Check the result and capability
assessments in Admin Center before changing the candidate. The profile panel
reports the current outcome observed at application entry for each fixed run
type. A configured, enabled profile can return **Blocked** when a connection
or model dependency is invalid. An unconfigured profile, a profile paused
by an administrator, and a failure to read profile data have separate results.

The automatic health panel shows the completion time and age of the last
automatic recovery probe. A user run and a manual health check have separate
observations. The automatic coordinator probes a recoverable connection
when its recovery time is due. A quiet, healthy service can have no recent
automatic probe. Use the health and active-profile observations separately.

## Active-profile alert

Provision the alert rule with the dashboard. Route
`team=ai_service_owner_and_product_administrator` to both owners. The rule
is enabled with an immediate evaluation condition. An administrator or
operator can pause it in Grafana. Set the evaluation interval, observation
window, and notification timing for the environment. Replace any existing
notification based on the application event for the same active-profile
block. Keep authentication failures and open circuits on their own rules.
Group active-profile notifications by environment, service and run type.
The same alert continues when another instance observes the same block.

When the alert fires, open the affected run type in Admin Center and check
its configured connection, model revision, and the current configuration.
After recovery, use the normal application entry and confirm that a later
profile check succeeds. Verify alert delivery at the configured contact
point. Handle operational references in their approved protected receiver.

## Controlled safety check

Use synthetic data in a verification environment. Add the exact phrase
`kravhantering synthetic safety control` to an enabled input rule as a
direct marker. An authorized import author submits the phrase as the complete
AI generation need and attaches no images. HTTP 400 and **Expected block**
confirm that the configured filter rejected the input. A filter error
reports **Failed**. If the rules allow the marker, HTTP 409 and **Unexpected
allow** identify the missing block. The controlled check completes before
provider execution.

The shared dashboard and OpenTelemetry control records show only the control,
environment, fixed run type, result, impact, and timings. To match an
individual safety event, an authorized Security log reader uses the UTC test
time and the protected Security log. If an authorized two-person forensic
capture was approved and active for the request, its parties can check the
corresponding stopped capture under the existing access rules. See
[AI-forensic evidence](ai-forensic-evidence.md).
