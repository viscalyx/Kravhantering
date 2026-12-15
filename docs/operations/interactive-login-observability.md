# Interactive login monitoring

Select **Kravhantering interactive login** in Grafana. Choose the application
service, environment, and time window. The population contains valid
interactive login requests to `/api/auth/login`. An existing application
session adds no attempt. Single sign-on that completes a new application
login adds one attempt.

## Interpret the stages and outcomes

- **Login request** runs from receipt to the outgoing identity-provider
  redirect. **Provider round trip** ends when the callback arrives. The
  application uses this interval only after the ordinary OIDC validation.
  It includes network time, identity-provider work, and user interaction.
  The interval is still available when a required application claim is
  rejected or the application fails to save the session.
- **Callback request** includes the authorization code exchange and saving
  the encrypted application session. The dashboard shows the exchange
  separately and records the session-save duration on a successful save.
  The saved session enables the next access check.
- **Access check** ends at the requested page or resource's applicable
  authorization decision. The session gate decides for pages that only
  require sign-in.
  Administration and specification pages can have a separate permission
  gate. The initial resource read decides for a requirement detail page.
  A bookmarked PDF report uses the report's permission check. If the report
  covers several items, all required checks must pass for access to be allowed.
- **First access decision** includes both allowed and denied outcomes.
  Technical errors and incomplete attempts have separate terminal outcomes
  and contribute no duration to this distribution.

A start whose matching callback cannot be observed within the five-minute
login-state validity counts as **No callback observed**. A saved session
whose requested access decision remains unobserved for five minutes counts
as **No access decision**. Neither outcome identifies what the user did.
The observation store can receive callback or first-access bookkeeping
before the redirect timestamp. It retains a terminal outcome until it
receives that timestamp or the 20-second grace period and next sweep
complete. If the timestamp stays unavailable, the affected stage timings
remain unknown.
The technical failure percentage divides technical errors by all terminal
observed attempts in the selected window. The dashboard shows unknown when
the receiver or the observation store lacks recent evidence. Terminal
observations are counted and logged once per attempt. Only a bounded set of
attempts has a trace.

## Check MFA coverage and assign follow-up

An approved identity provider can report an aggregate histogram at the
challenge prompt and response boundaries. Grafana reads
`kravhantering_idp_mfa_response_duration_milliseconds_bucket` for the selected
environment when that approved aggregate is available. Export only bounded
dimensions approved for operations. The identity provider can separately use
the signed ID-token claim `kravhantering_mfa_challenge` with value `none` when it
knows this individual sign-in required no challenge. Without that explicit
assertion, the application challenge coverage is unknown. Existing SSO can
therefore appear in the unknown category. The application neither derives MFA
duration from the redirect round trip nor uses this observation for access.

Ask the identity-provider owner to investigate changes in their measured
intervals. Use the application request stages and a selected trace when the
application work is slow. Use the protected Security log and UTC window when
an authorized reader must confirm session creation or an authentication
failure. Application observation metrics, terminal logs, and traces exclude
identities, resource paths, and authentication values.

## Verify in development

1. Use the regular browser sign-in with a development account allowed to open
   the requirements library. Sign in again for a protected page the same
   account is denied. Verify the resulting pages and one count per access
   outcome in the same environment and time window.
2. In two fresh browser sessions, open the same bookmarked requirement
   history PDF. Sign in first with a development account that can read the
   history and then with an account that lacks that permission. Verify the
   PDF download, the HTTP 403 denial, and one terminal outcome per sign-in
   in the same environment and time window. Both outcomes should contribute
   to the first-access duration.
3. Use a development identity provider with MFA enabled. Repeat the sign-in
   with an additional 20 seconds at the same challenge. Compare sampled
   provider round-trip and first-access durations. Examine the application
   stages independently.
4. Start a new sign-in using the existing identity-provider session. Confirm
   whether a challenge was shown. Check the MFA coverage panel for the
   available provider evidence.
5. Close a new sign-in at the identity provider before the callback. After
   the login-state validity and the observation sweep, verify that the
   missing callback counted once and added no first-access duration sample.
6. Interrupt only the observation store in an isolated development database.
   Verify that normal sign-in still gives the same allowed or denied access
   decision. Check the dashboard freshness, restore the observation store,
   and verify a fresh attempt.
7. Complete more than three successful sign-ins within one minute on the
   same development instance. Check that the approved application log
   receiver has one `auth.interactive_login.observed` record per attempt.
   Open a trace from a record that has a trace reference.

Use the dedicated protected reader for individual Security log records.
The approved read credentials, routing, and verification procedure are in
[platform logging](platform-logging.md).
