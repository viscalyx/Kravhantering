---
name: resolve-dependency-drift
description: >-
  Resolve a dependency drift ticket for a toolchain or container image.
  Assess container scan results, recheck remediation tickets, and verify
  selected fixes or scoped exceptions. Publish the fix PR and tracking tickets.
argument-hint: "[drift ticket | remediation ticket | scan or CI evidence]"
disable-model-invocation: true
---

# Resolve Dependency Drift

## Choose the path

When the caller supplies an issue, assign it to the authenticated GitHub
user with `gh issue edit <issue-url> --add-assignee @me`. Verify that the
issue's assignees include the login returned by `gh api user --jq .login`.

- **Drift ticket:** Read its maintenance unit, current and available state,
  and completion checklist. Find the unit in the repository's dependency
  maintenance configuration. Read the [toolchain update](references/toolchain-update.md)
  or [container image update](references/image-update.md) for that unit.
- **Remediation ticket:** [Recheck the ticket](references/remediation.md#recheck-existing-tickets)
  against the relevant upstream image. Assess scan findings when a fix is
  still needed. Read [exception maintenance](references/exceptions.md) for
  a scoped exception review or change.
- **Scan evidence or CI job:** Bind the supplied evidence to its exact image
  and source commit. [Assess the selected image](references/remediation.md#assess-scanned-findings)
  whether the gate passes or blocks.

Discover the affected surfaces and change only the requested maintenance unit
or remediation scope. For container work, use the canonical gate supplied by
the caller or declared by the repository. If neither identifies it, find the
likely command or workflow, show it to the user, and wait for confirmation
before using it.

## Verify and decide

- For containers, [resolve the image to check](references/image-update.md#resolve-the-upstream-candidate)
  before running a scan or testing fixes. Test available fixes in isolation
  before presenting a remediation decision. Get approval for the exact
  remediation before changing release packaging. For an override, get one
  approval for the record and its tracking ticket using the
  [override criteria](references/exceptions.md#change-the-record).
- Apply selected changes locally. After changing a package or image, use
  [remediation verification](references/remediation.md#verify-and-record).
- For a drift ticket, run the detector's read-only check and report any
  remaining drift. Use the repository's documented entry point or lookup
  functions when its detector also writes issues. Keep detector reconciliation
  separate from remediation ticket closure.

## Publish the fix

For an approved fix, [publish the branch, PR, and tracking tickets](references/publication.md)
in this invocation. Honor an assessment-only or local-only request. When
asking for approval to apply a fix, include publication and the proposed
ticket actions in the decision. Return the verified PR and ticket links.

## Deliver the result

For every container path, use this step before sending the final chat reply,
including when the workflow stops for approval.

1. Lead with the recommended remediation and why. Give the gate and runtime
   results for the candidate and any test build separately. Say which
   blockers the change clears or leaves, whether an exception is needed,
   and what to check next. Report the detector result for a drift ticket.
   Say `Evidence is missing or inconclusive` when it prevents a conclusion.
   Mark any production digest unverified unless deployment evidence
   confirms it.
2. Include the complete finding report in the final reply unless the user
   explicitly requests a summary. Use the [finding report](references/finding-report.md)
   for scope, field and entry order, and scanner totals. Link the retained
   report and scanner evidence after the entries when available.
3. When approval is needed, name the exact change and ask the user directly
   whether to apply it. Wait for the decision before adopting it.
4. Before sending, check the actual reply against the reviewed checklist.
   Unless the user explicitly requested a summary, match every in-scope
   finding by image, advisory, and affected package copy to a reply entry
   with all five fields in order. Confirm the reply includes the recommendation
   and reason, gate and runtime results, exception need, next check, and
   approval question when applicable. Add missing entries or details before
   sending.
