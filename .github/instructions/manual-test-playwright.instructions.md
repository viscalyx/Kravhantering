---
applyTo: "{docs/manual-tests/**/*.md,docs/governance/manuella-testfall.md,tests/integration/**/*.ts,tests/support/authorization-test-helpers.ts,scripts/*manual-mapping.mjs}"
---

# Kravhantering manual test conventions

- Keep shared accounts and setup in `docs/manual-tests/forberedelser.md`.
  Preserve stable anchors and old heading and report fragments in the catalog
  at `docs/governance/manuella-testfall.md`. Update report annotations on moves.
- Record replaced IDs in the area register under `## Ersatta ID`, one entry
  per line as `- OLD-01 → NEW-01, NEW-02`. Preserve chains of successors.
- Apply Kravhantering’s many-to-many mapping to the skill’s case template.
  Keep shared IDs in generated variants and multi-case Playwright titles.
  Link back from each ID to every matching title.
- For Playwright use `runner: playwright`, `suite: integration` and the
  environment `dev`, `prodlike` or `mcp`. Use the project, group names
  and discovered title joined with ` > ` when short names repeat. Set
  `kind` to `overlap`, `api` or `technical`, `purpose` to the supported
  result and `coverage` to `partial` or `full`. Reserve `full` for a
  functional scenario that checks the whole case.
- Cite supporting Vitest cases with `runner: vitest`, suite `unit` or
  `sql-integration`, and `kind: technical`. For a documented gap, describe
  the remaining result in visible prose and `gap`. Use `manual-check` for
  a manual check that does not require a particular assistive device.
- Run `npm run test:manual-mapping` for all three environments. Follow
  `docs/development/ci-integration-ownership.md` for execution. After adding,
  moving, renaming or removing integration spec files, regenerate and include
  `tests/integration-chunks.manifest.json` with
  `npm run test:integration:chunks:generate`.
- Keep role-matrix phases in `AUTH-11` and `AUTHZ-*` and their separate
  storage states in `tests/integration/global-setup.ts`. Isolated fixtures
  must exercise the same assignments and allowed and denied actions.
  Put shared integration helpers in `tests/support/`.
