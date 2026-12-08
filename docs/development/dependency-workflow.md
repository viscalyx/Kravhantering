# Dependency Workflow

This guide is for developers installing or recovering dependencies and
maintainers updating npm packages, toolchains, and container inputs. Run the
commands from the repository root unless a command specifies a package prefix.

## Toolchain and Lifecycle Policy

Root `package.json` is canonical for the exact reviewed npm version. The
devcontainers, CI jobs, production Dockerfiles, nested HSA packages, and Azure
bootstrap install that same version before running repository installs.

Every npm project enables `strict-allow-scripts` in its project `.npmrc`.
`allowScripts` in the matching `package.json` records version-pinned approvals
and explicit denials. Review pending scripts with:

```sh
npm approve-scripts --allow-scripts-pending
npm --prefix containers/hsa-directory-mock approve-scripts --allow-scripts-pending
npm --prefix containers/hsa-person-lookup-adapter approve-scripts --allow-scripts-pending
npm --prefix containers/hsa-mtls-provisioner approve-scripts --allow-scripts-pending
```

Do not approve all scripts. A new unreviewed lifecycle script fails a clean
install where scripts are enabled and the normal dependency-maintenance quality
gate. After reviewing a script, record `"package@exact-version": true` or an
explicit denial in that project's `allowScripts`, then retry the install. An
approval for an older version does not approve a new version. The HSA mTLS
provisioner also sets `ignore-scripts=true`; keep that setting when updating its
dependencies.

## Normal Install

Use the Node major declared in `.nvmrc` and `package.json` (currently Node 26).
With nvm, run `nvm install` and `nvm use` first. Bootstrap the repository npm
version after cloning or when the canonical npm version changes:

```sh
node scripts/install-repository-npm.mjs
```

The bootstrap installs npm globally in the active Node installation and verifies
the selected version. That installation's global npm prefix must be writable.

For everyday local development and intentional dependency updates, run:

```sh
npm install
```

Alternatively, for a clean, lockfile-exact install such as CI or disposable
local validation, run:

```sh
npm ci
```

Do not run both install alternatives sequentially.

Review and commit `package.json` and `package-lock.json` changes together for
intentional updates. Nested HSA projects have their own manifests and lockfiles;
install in the affected project with `npm --prefix <project-directory> install`.

## Modern Web Guidance

Follow the [skill instructions](../../.agents/skills/modern-web-guidance/SKILL.md)
to run the CLI on demand. The first run needs registry access to download the
tool. Set `DISABLE_TELEMETRY=1` in your environment to disable CLI telemetry.

## Purge Install

Use `npm run purge:install` when `node_modules` or `package-lock.json` appears
corrupt, after difficult dependency updates, or when Codespaces reports failed
dependency installation.

The script uses a two-phase install:

1. Delete `node_modules`, clean cache, run `npm install`. This rebuilds the
   dependency tree but may produce a corrupt lockfile.
2. Delete `package-lock.json`, run `npm install` again. This regenerates a clean
   lockfile with `node_modules` present.

<!-- cSpell:ignore EBADPLATFORM -->

This works around an npm bug where platform-specific optional dependencies are
written to the lockfile as `"extraneous"` instead of `"optional"` when
`node_modules` is absent during resolution. A corrupt lockfile causes `npm ci`
in CI to fail with `EBADPLATFORM`.

Do not simplify `purge:install` into a single command such as
`rm -rf node_modules package-lock.json && npm install`; that reproduces the
bug.

This recovery regenerates the root lockfile and can change resolved versions
within the declared ranges. Review its diff and run the dependency checks below
before committing it.

## Package Maintenance

For package upgrades, overrides, and vulnerability-related dependency work,
follow the repository package-update instructions and keep changes scoped:

- [.github/instructions/package-updates.instructions.md](../../.github/instructions/package-updates.instructions.md)
- [.github/instructions/node-version.instructions.md](../../.github/instructions/node-version.instructions.md)

`.github/dependency-maintenance.json` routes each active package and image
input to either native Dependabot or a detector-created issue. Run its
discovery and policy invariant after changing package, image, CI, or install
surfaces:

```sh
npm run dependency-maintenance:check
```

Native npm Dependabot lanes update one dependency per pull request. Coordinated
npm toolchain, Lychee toolchain, devcontainer base image, and production image
drift creates issues labeled `automation:dependency-drift`, `dependencies`,
and `ready-for-agent`.

The weekly Dependabot check for Dev Container Features covers the default and
elevated profiles. Keep `devcontainer-lock.json` in Git beside each profile's
`devcontainer.json`. Dependabot can then propose patch updates to the locked
installer versions even when the major tags in the configuration stay the same.
The lockfile diff in the pull request shows the exact Feature versions and
digests that the next rebuild will use.

The workflow also checks Schemathesis and Hypothesis against stable PyPI
releases. The Security API workflow installs both from
`scripts/security/schemathesis-requirements.in`. Verify that the two versions
work together against the full API contract before merging an update.

### TypeScript updates

The root project uses a caret range for TypeScript. The lockfile selects the
exact version used by the compiler and both source linters. Keep the optional
native package for each supported platform in the lockfile. After a clean
`npm ci`, run `npm exec -- tsc --version` to verify that the native compiler
starts on the build host.

`npm run type-check` clears stale development route types, regenerates them
with `next typegen`, and runs `tsc --noEmit`. Both production build commands
clear the Next.js output directory and use Next.js's default CLI type checker.
The Tailwind and target-size linters share one `typescript/sync` client per
scan. They parse in-memory source, visit nodes with the public AST guards,
and release each retained file after inspection.

For a compiler update, run both lint commands and their focused tests, the
full dependency checks, and `npm run transient-cleanup:build`. Verify
`npm run build` and `npm run build:local-prod` after development route
generation. Build the standalone app image twice with
`npm run container:build:app-runtime:no-cache` to exercise clean installs.
On compiler-update pull requests, Quality Checks records elapsed time and
peak memory for both compilers against the same generated route types.
Before merging a release candidate, update the caret range and lockfile to the
published stable release, rerun these checks, and record the exact version and
results in the pull request.

### Dependency Drift Issue Lifecycle

Each actionable available target has its own Dependency Drift issue. A new
version or changed image digest can replace an earlier issue for the same
maintenance unit. Use the current issue's target and linked replacement when
planning an update.

The workflow runs weekly and can be started manually from the **Dependency
Drift** Actions workflow on `main`, for all units or one selected unit. It
comments when the repository's current state changes, closes superseded issues
as not planned, and closes resolved issues as completed. Manually closing
unresolved drift does not suppress detection; the next scan creates a fresh
issue.

The dependency-maintenance deferral registry is the only supported suppression
mechanism. An active reviewed deferral that matches the available version or tag
adds the rationale, expiry, and target to a comment before closing the active
issue as not planned. If drift remains after the deferral expires, the workflow
creates a fresh issue instead of reopening the deferred issue.

Record a reviewed deferral in the `deferrals` array in
`.github/dependency-maintenance.json` with `unit` (the registry unit ID),
`available` (the exact available version or tag), `rationale`, and `expiresOn`
(`YYYY-MM-DD`). Matching uses the version or tag, so an image deferral also
covers digest changes under that tag. Run `npm run dependency-maintenance:check`
after editing the registry; expired entries fail that check and must be removed
or reviewed again.

The scheduled Lychee detector reads the aligned version and AMD64 and ARM64
asset checksums from the devcontainer and Azure bootstrap installers.
It compares that state with the latest supported stable GitHub release and its
published asset digests. A generated issue lists every synchronized surface
and requires both installer versions, the workflow `lycheeVersion`, and both
architecture checksums to be updated together. The Lychee action remains
commit-SHA pinned and continues through the GitHub Actions Dependabot lane.

Workflow YAML contents are reviewed with workflow changes and verified by CI
execution. Unit tests and dependency checks do not assert job definitions,
runner labels, npm setup or cache ordering, or synchronized versions inside
workflow files. The Lychee issue still lists the quality workflow for the
maintainer to update. Dependency policy continues to validate package,
installer, image-lock, and Dependabot configuration; it does not infer active
GitHub Actions dependencies from workflow source when reviewing exclusions.

## Container Image Maintenance Workflow

Start a container update by giving the Dependency Drift issue to
[$resolve-dependency-drift](../../.agents/skills/resolve-dependency-drift/SKILL.md).
The skill checks for a newer compatible upstream image before scanning. If
one is available beyond the version you named or the ticket specifies, it
asks which image to check. It checks open remediation issues against the
unmodified candidate and verifies the selected image and consumers with
`npm run container:vulnerability:check`. It also reports the read-only
detector result.

To review an existing finding or exception, give the same skill the labeled
remediation ticket, scan results, or PR or release job. The skill follows
the [remediation sequence](trusted-container-publishing.md#remediation-and-last-resort-exceptions)
for affected components. Verified evidence that the installed copy is
unaffected or already mitigated can support an override directly. Approve
the exact override and its tracking ticket together. See
the [override workflow](trusted-container-publishing.md#remediation-and-last-resort-exceptions).

The scan summary gives counts by severity for each scanner, including
findings below High, and reports the promotion decision separately. The
remediation report recommends fixes for High and Critical findings and cites
prior tickets when a remedy may apply again. Select the findings you want
remediated. The skill gives the recommendation, gate and test results, next
decision, and complete finding report in chat. An explicit request for a
summary gives a shorter reply with a link to the full findings. The skill
publishes the approved fix and creates or updates its remediation tickets
in the same run. It links the PR and tickets in both directions.

Track every vulnerability-driven change to the base image's packages in a
ticket labeled `remediation:container-vulnerability` after applying it. Record
what changed, which images and advisories it affects, and what evidence would
permit cleanup. Use `Relates to #<ticket>` when the PR adds or keeps a
workaround or covers only part of the case. Use `Closes #<ticket>` once the
cleanup PR's exact commit passes checks for every affected image and advisory.
Keep the ticket open while any workaround or check remains.

### Validate a production smoke image update

PR production assembly and release smoke use `container-stack.lock.json`
from the deployment archive for nginx, SQL Server, and Keycloak. Release smoke
also uses `container-hsa-integration-support.lock.json` from the archive for
Kong. CI generates these locks from the reviewed
`containers/<service>/image.lock.json` inputs and candidate build metadata.
Keep the nginx and Kong Dockerfile bases synchronized with their upstream
locks. The installer pulls SQL Server and Keycloak by digest, reconstructs
the [patched images](./trusted-container-publishing.md#vendor-package-layers)
and verifies the locked image IDs before starting services.

For a deliberate update, verify the new platform manifest digest and image ID,
review the vulnerability gate result, and update the vendor lock and any
synchronized tag references. Run `npm run dependency-maintenance:check` and
check that PR production assembly passes with the regenerated stack lock.
For Kong, verify the release smoke HSA overlay with the regenerated HSA
integration support lock. To reproduce PR assembly in an isolated local host,
use a run that includes the updated lock.
[Local production smoke reproduction](production-smoke-debug.md)

## Development Service Image References

The image locks under `containers/` are canonical for both the reviewed tag and
the recorded manifest and image identities. Supported devcontainer compose
files and Azure development Quadlets repeat only the canonical tag for SQL
Server, Keycloak, and Kong. They do not append a manifest digest to the runtime
reference. Production, release-smoke, and operator-controlled references keep
their separate immutable identity policy.

A coordinated image update changes the lock and every supported development
reference in one change. Same-tag digest drift remains reportable; review the
upstream change before updating the evidence recorded in the lock.

The non-`latest`, tag-only rule applies only to locks that feed supported
devcontainer or personal Azure development references. Production-only locks
and runtime references retain their separate release and operator policies.
The devcontainer base image follows the same development rule. Its Dockerfile
uses the exact semantic version tag recorded in
`containers/devcontainer-base/image.lock.json` without appending a digest. The
scheduled detector compares that lock with upstream so a newer exact tag or a
new digest under the current tag creates a coordinated drift issue.

The HSA support Dockerfiles are shared by development and release builds. Their
Node base references retain the production tag-and-digest identity in both
contexts so local HSA support uses the same build inputs as release artifacts.
The HSA topology helper uses the same minimal base. Dependency maintenance
discovers direct references and ARG defaults. Each input must have exactly
one maintenance owner and match its selected identity.

## Shared UBI Node Image Maintenance

The `ubi-node-runtime` unit selects the public UBI 10 Node.js 26 minimal image
for build and runtime stages. Its `selectedReference` in
`.github/dependency-maintenance.json` is the immutable build selection.

Update the `selectedReference`, the Dockerfile references and ARG defaults,
and the provisioner's `containers/hsa-mtls-provisioner/toolchain.lock.json`
together. Inspect the selected image's exact Node version and RPM headers
before changing locked values.
Then prune the shared helper's security package list as described in
[runtime security packages](../../containers/node/README.md#runtime-security-packages).
Dependency maintenance rejects ambiguous ownership, unresolved ARG references,
and Dockerfile or provisioner lock references that differ from the selection.
Vendor images keep their independent maintenance lanes and lock format.

The weekly Dependency Drift workflow and its manual unit choices query
`registry.access.redhat.com` anonymously. Numeric UBI 10 version/revision tags
advance within the selected Node 26 repository; source tags and other major
versions are excluded. A selected `latest` channel stays on that channel and
reports changed digests. Every selected reference includes a SHA-256 digest;
`latest` alone is never a build or deployment identity. When the registry
publishes an index, the selected digest identifies that index.

Use the
[resolve-dependency-drift skill](../../.agents/skills/resolve-dependency-drift/SKILL.md)
for reviewed updates. Verify the exact replacement input through existing
image and release checks, then deliver a new immutable project release through
the normal publishing path. Installed releases do not follow moving base tags.
The requirement is no-cost anonymous Node 26 update eligibility through at least
April 2029; current anonymous access does not guarantee future availability.

## Rolling Development Tool Integrity

Development tools remain rolling. A rebuild resolves current upstream state;
routine tool versions and Git commit IDs are not committed to the repository.
The installation channel determines the integrity check:

- Codex and dotenv-linter require the SHA-256 digest published for the selected
  GitHub release asset before any downloaded code runs.
- NodeSource, Docker, GitHub CLI, and Tailscale repository keys must match the
  reviewed primary fingerprints in the Azure bootstrap. APT then verifies
  signed repository metadata and package hashes while package versions roll.
- npm registry SRI and OCI manifest digests provide content integrity for the
  rolling Copilot CLI and Dev Container Features.
- Azure resolves each rolling Oh My Zsh, plugin, and theme branch to an exact
  Git object during setup and verifies the checkout. ADR 0045 records the
  explicit publisher-authenticity exception for these sources and for matching
  feature-managed devcontainer clones.

Do not execute a network response directly as shell code. When a signing key
rotates, review the new primary fingerprint and update the bootstrap and its
tests deliberately. A normal tool release must not require a test-value update.

## Validate Dependency Changes

After a dependency change, run the
[project checks](testing.md#kontrollera-ändringen-inför-en-pull-request)
and `npm audit`. Run `npm --prefix <project-directory> audit` for each
changed nested npm project. After updating `@playwright/test`, install the
matching Chromium version as described in the
[Playwright setup](testing.md#kör-ett-användarflöde-med-playwright).
