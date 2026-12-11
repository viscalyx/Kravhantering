# Application access monitoring

Open **Kravhantering access** in Grafana and select the environment,
application service and time range. Each access path has its own count and
technical failure rate. A REST request that passes a session check may
contribute once to each path. Use the individual denominator for each
technical failure rate. Recent delivery and an observed attempt are needed
for the rate. Missing or stale delivery appears as unknown.

- **Interactive sign-in** links to the interactive login dashboard for
  detailed application, provider, callback and MFA intervals.
- **Logout** records the terminal local and provider handoff result. The
  local session is cleared for both `logout_redirect_issued` and
  `logout_handoff_failed`. The issued redirect is the handoff. Use the
  identity provider's protected evidence to confirm its completed logout.
- **Session check** measures the actual session decision. An expired browser
  session, an invalid cookie and an absent session are expected rejections.
  The public auth probe can return HTTP 200 with an expired or absent session.
- **REST access** includes rejection at ingress and the protected route's
  permission decision. An authorization dependency failure is technical.
  Requests that end before a decision, such as early input validation, can
  have no REST observation.
- **MCP service token** distinguishes token rejection from a configuration,
  discovery or signing-key service failure. The protected Security audit log
  provides more precise reason codes for an individual attempt.

Use Loki in Grafana Explore to find the terminal `access.observed` records for
the affected service, environment, operation and UTC range. Sampled attempts
include a link to Tempo for the dependency stage. Use an authorized Security
audit log reader for individual events. Look up the request reference and UTC
time in the protected source. Shared dashboard panels contain only aggregate
counts and bounded categories.

## Route access alerts

Provision the **Repeated technical failures blocking access** rule. It
starts enabled. Route `area=application_access` to the application on-call
destination. The default evaluates each minute and requires at least three
blocking technical failures on an access path in a 15-minute window for
five minutes. The threshold includes all blocking stages on that path. Choose
limits and windows for each environment. An administrator or operator can
pause the rule through `isPaused` and reload the provisioning. No
application redeploy is needed.

Include the path and reported stage in notifications. For `signing_keys`,
start with the identity provider's signing-key endpoint. For
`provider_discovery`, check provider metadata retrieval. For
`session_validation` or `local_session`, check application session
configuration and processing. For `permission`, check the assignment
lookup and SQL Server availability. For `configuration` or
`token_validation`, check MCP verification configuration and the protected
Security audit log. The notification describes the most frequent failing
stage for the access path. When that stage changes, the rule keeps the same
pending period or active alert for the path. Coordinate routing with broader
availability rules so the same incident reaches on-call once.

An expected denial, session expiry or an unconfirmed provider logout
never triggers this rule alone. A failure in the first session gate can
appear in both the session and REST metrics. The session check owns the
notification for that failure. Verify the rule by simulating unavailability
of a development signing-key endpoint after discovery. Record the intended
notification destination, UTC receipt time, access path and stage, and
recovery. Keep the path above the threshold while changing its leading
failure stage. Confirm that the first notification arrives after the original
pending period. Check that normal authentication and a valid MCP credential
work after restoring the development dependency.
