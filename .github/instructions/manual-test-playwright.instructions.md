---
applyTo: "{docs/manual-tests/**/*.md,tests/integration/**/*.ts,tests/support/authorization-test-helpers.ts,scripts/*manual-mapping.mjs}"
---

# Kravhantering manual test conventions

- Preserve case anchors in area files and update report annotations on moves.
- For Playwright integration references, set `environment` to `dev`, `prodlike`
  or `mcp`. If using a qualified title, include the project. Use `kind: api`
  for HTTP checks. Use `coverage: partial` for a partial check and
  `coverage: full` for a functional test that verifies the whole case.
- For Vitest evidence, use `suite: unit` or `suite: sql-integration`. Describe
  a known gap in visible prose and `gap`. Use `manual-check` for a manual
  observation that requires no particular assistive device.
- Preserve the separate role sessions for `AUTH-11` and `AUTHZ-*` in
  `tests/integration/global-setup.ts`.
