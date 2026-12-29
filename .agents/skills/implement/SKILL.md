---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it (and its spec, if any) from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single unit test files regularly.

Follow the project's integration test workflow.

- For local runs, use `select-integration-tests` when available to identify
  required tests and reassess prior results after changes and before each run.
  Otherwise, select tests using the project's guidance and the affected behavior.
  Run the selected tests at the end. If you used the skill, pass it the results
  to update verification evidence, even if no code changed.
- If integration tests can run only in CI, check the project's CI configuration
  for supported triggers. Name the workflow and target branch or commit.
  Explain how you would start the run, such as by pushing a branch, opening
  or updating a pull request, or triggering the workflow manually. Include
  any required push. Ask whether the user wants you to take those steps or
  prefers to run CI themselves. Act only with their approval.

Once done, commit your work to the current branch.

Then call the Skill tool with "code-review" to review all commits made in this session. Commit any fixes on top.
