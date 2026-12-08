# Agent Instructions

For terminology, read [./GLOSSARY-MAP.md](./GLOSSARY-MAP.md) and load only the
glossary that applies to the work. Load both glossaries when work crosses their
boundary.

Follow the rules in @.github/copilot-instructions.md and the instructions in `.github/instructions/*.md`

Run builds and tests through the repository's npm scripts to use the
shared process lock.

- When every changed path is under `.agents/`, limit local validation to the
  changed instructions, supporting files, and any affected skill scripts.
- Use quoted paths to avoid issues with brackets, e.g `app/[locale]/admin/audit-log/page.tsx`.
- Never use `git stash` to see if you caused the error when linting or testing, help fix the error regardless.
- Never use `git checkout`, `git revert` or other Git commands to undo your changes unless you are confident that you won't lose uncommitted work. If you need to undo changes, use `git diff` to compare with the last committed version then use edit tools to implement the necessary fixes.
- Create Git worktrees under `/mnt/krav-azure-dev-data/.worktrees/` when the
  `/mnt/krav-azure-dev-data` mount exists. Otherwise, use a writable temporary
  worktree root outside the repository checkout.
- Treat `.env.sqlserver` and `.env.development.local`, as read-only unless
  the user explicitly approves changing them. Use command-scoped environment
  overrides for temporary settings.
- Prefer the existing integration test workflow and SQL Server/Keycloak services.
  When separate test containers are needed, use isolated names, networks, volumes,
  and unused host ports outside the normal development environment's ports.
  Keep development services undisturbed. Ask for explicit user permission before
  making any exception.

## Container image vulnerability gate

For built or upstream image checks, use `npm run container:vulnerability:check`.
See the [Vulnerability Promotion Policy](docs/development/trusted-container-publishing.md#vulnerability-promotion-policy)
for inputs, evidence, and remediation review.

## Spelling

- If cSpell reports a misspelling in a Markdown file, add the word to the
  project dictionary if
  - the word is a correctly spelled technical term
  - the word or term is linguistically correct for the language the text is written in
  - the word is a proper noun (e.g. product name, company name, person's name)
  - the word is a common abbreviation or acronym that is widely recognized in the
    context of the project
- If the word is a misspelling, correct the spelling in the text.

### Issue tracker

Issues (tickets) are tracked as GitHub issues in repository `viscalyx/Kravhantering`.

- For multiline GitHub Markdown, write the exact text to a temporary file
  with a file-editing tool, then run `gh ... --body-file /absolute/path`
  as a separate command with literal arguments. Verify real line breaks
  with `gh ... view --json body --jq .body` before finishing.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
