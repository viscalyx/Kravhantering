---
applyTo: "{docs/governance/manuella-testfall.md,tests/integration/**/*.ts}"
---

# Manual Test and Playwright Lockstep

## Coverage Contract

- Call the Skill tool with "maintain-manual-tests".
- Give this file precedence for Kravhantering's manual-test conventions.
- Maintain cases in `docs/governance/manuella-testfall.md`, the source of truth
  for Playwright scenario coverage. Use its table of contents as the case index.
- Write case prose, including steps and expected results, in Swedish. Preserve
  each case's documented product languages, exact UI text in each language,
  and other test variants.
- Keep manual cases to functional workflows and user-observable accessibility.
  Do not include CSS-pixel measurements, target geometry, or visual layout
  inspection; cover those with automated checks.
- Keep each manual test case add, change, rename, or removal synchronized with
  the matching Playwright spec in the same change.
- Synchronize functional scenario changes with the matching manual cases.
- Allow selector, flake, title, setup, and refactoring maintenance without
  production changes when expected behavior and coverage remain intact.
  Update manual cases when their instructions or references change.
- In each case's existing prose format, link to the matching Playwright spec
  and name the exact scenario title. If several scenarios cover a case, list
  them all with their spec links. Include every matching case ID in each
  Playwright scenario title.
- When moving or renaming a case, spec, or scenario, keep its case IDs and
  assertion coverage and update the affected links and title references.
- Use `docs/development/ci-integration-ownership.md` to select and run
  integration tests.
- When adding, moving, renaming, or removing Playwright spec files under
  `tests/integration`, run `npm run test:integration:chunks:generate` and
  include the updated `tests/integration-chunks.manifest.json`.
- Keep shared integration setup and assertion helpers under `tests/support/`.
- Do not change production code only to satisfy these tests. If a spec exposes
  a production defect, let the user decide the production change.

## Authorization

- Keep authorization Playwright coverage split by the documented role-matrix
  phases in `AUTH-11` and `AUTHZ-*`.
- Preserve dedicated role storage states in `tests/integration/global-setup.ts`
  when authorization tests depend on them.
- Automated Playwright scenarios may use isolated AUTHZ fixtures instead of the
  deterministic seeded objects, as long as they verify the same roles,
  assignments, and positive and negative authorization boundaries.
