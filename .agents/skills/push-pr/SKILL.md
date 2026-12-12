---
name: push-pr
description: Push the current branch to `my` and open a pull request against `origin`.
argument-hint: "[PR title or related issue]"
disable-model-invocation: true
---

# Push PR

Publish the current committed branch with the release documentation the
repository requires.
Do not run repository validation commands: tests, linters, type checks, or builds.
Use `gh` first for GitHub lookups and pull request operations. If Git transport
or local commit signing fails, try the relevant GitHub API operation with
`gh api` before switching to a connector or asking the user to intervene.
Run the `gh` command directly if it fails inside a shell script.

1. Resolve the current branch, both remote repositories, and `origin`'s default
   branch. Stop on a detached HEAD or the default branch.
2. Fetch the resolved default branch with `git fetch origin <default>`, then
   stop if `git status --porcelain` reports changes.
3. Before pushing, review `origin/<default>...HEAD` using the repository's
   release documentation convention.
   - If the repository uses operator upgrade notes, inspect the committed
     diff for `docs/operations/operator-upgrade-notes.md`. A meaningful
     addition under `## Unreleased` that covers the source changes being
     published, or a meaningful correction there, qualifies. Otherwise, invoke
     `operator-upgrade-notes` for the complete committed diff and relevant
     adjacent code. Review and commit any required notes, or record the skill's
     explicit no-notes result. Reassess if the source changes.
   - If the repository has a changelog, check its
     `Unreleased` section (including `## [Unreleased]`) for an entry
     covering the changes. Reuse an accurate entry. If coverage is missing
     or incomplete, add or amend the entry in the existing format, review it,
     and commit it before pushing.
4. Verify the worktree is clean and push with `git push -u my HEAD`. Populate
   the PR body from the repository's pull request template and preserve its
   markers. If the template has a changelog checkbox, mark it when the
   committed Unreleased entry covers the changes. For an Operator Upgrade
   Impact section, select `Operator notes updated` for qualifying committed
   guidance; select `No operator notes needed` only for the skill's explicit
   result when no qualifying guidance is committed.
5. Create the PR with `gh pr create --repo <origin-owner>/<origin-repo> --base
   <default> --head <my-owner>:<current-branch>`, using the validated `origin`
   repository, its default branch, and the populated template body. Use an
   argument as title or issue context when supplied.
6. Return the PR URL.
