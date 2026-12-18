# Publish the dependency fix

1. Resolve the fix branch, its fork (`my`), the upstream repository
   (`origin`), and the upstream default branch. Fetch the default branch and
   review the intended diff against it. Assess
   [operator upgrade impact](../../operator-upgrade-notes/SKILL.md).
   Commit the fix and any required notes on the feature branch. Confirm a
   clean worktree, record its head SHA, and identify any checks that need
   the published PR.
2. For container fixes, reconcile the affected
   [remediation tickets](tracking.md) in the upstream repository. For each
   package workaround, update its matching open ticket with `gh issue edit`
   or create one with `gh issue create`. Use the
   [tracking label and body](template.md). Reuse any ticket already created
   for an approved override. For each ticket,
   [set and verify GitHub priority](template.md#github-priority).
   Record the ticket numbers before opening the PR so the first published
   description includes them.
3. Push the feature branch with `git push -u my HEAD`. Look up the open PR
   for that fork, branch, and upstream base. Update it if it exists, otherwise
   use `gh pr create` against the upstream default branch with the fork head.
   Use the repository's PR template, complete the operator and SSDLC
   declarations, and preserve unrelated content when editing an existing PR.
   In **Related Issues**, write `Closes #<number>` for the supplied drift
   issue when the PR resolves it. For remediation tickets, including one
   supplied by the caller, apply the [ticket lifecycle](tracking.md#lifecycle).
4. Link the published PR back from each affected remediation ticket and
   record the verification and next check. If closure depends on running PR
   checks, follow them and update the PR links when the exact head passes.
   Reassess the closing references after any head change.
5. Read back the PR head, body, and `closingIssuesReferences` with
   `gh pr view`. Verify that the published description contains a closing
   line for the resolved input issue and each verified cleanup, and that
   GitHub lists exactly those issues by repository and number. Correct the
   description and repeat the readback if they differ. Read back the affected
   tickets' labels, priority, state, and PR links and correct any discrepancies.
   If publication fails partway, resume from the existing branch, PR, and
   tickets and report any write or verification that remains blocked.
