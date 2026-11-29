---
applyTo: "{docs/manual-tests/**/*.md,scripts/*manual-mapping.mjs}"
---

# Kravhantering manual test conventions

- For Vitest evidence, use `suite: unit` or `suite: sql-integration`. Describe
  a known gap in visible prose and `gap`. Use `manual-check` for a manual
  observation that requires no particular assistive device.
