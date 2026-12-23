# Trusted Container Publishing

This guide is for maintainers who publish container releases, investigate
failed gates, and manage release vulnerability tracking and publishing access.
For deployment and verification of a published release, use
[Release Artifact And Image Verification](../operations/release-artifact-and-image-verification.md).

The trusted container flow runs from `.github/workflows/container-release.yml`
for `main`, stable `vX.Y.Z` tags, and manual workflow runs. Preview release
tags such as `vX.Y.Z-preview.N` are created by the `main` run and are excluded
from the tag trigger so the preview tag push does not start a second container
release workflow.

Pull requests report five independent candidate build and vulnerability results
and `Production Assembly Acceptance`. Assembly consumes only successful
app-runtime and db-job artifacts on a separate Ubuntu runner. It inspects core
containment and runs one author browser journey through HTTPS. Trusted release
retains deep lifecycle, recovery, boundary, concurrency, cleanup, and HSA
qualification, including the mTLS provisioner candidate. See
[CI integration ownership](ci-integration-ownership.md) for exact check names,
artifact relationships, and the owner-managed branch-protection update.

The workflow builds the production `app-runtime` and `db-job` images, the
optional `kravhantering-demo-seed` image, the HSA person lookup adapter and the
one-shot strict-PKI provisioner, and the test-only `hsa-directory-mock` image
once each as local OCI candidate archives.
Buildx metadata and the OCI layout must agree on the candidate manifest digest.
Release metadata also records every platform manifest represented by an OCI
index.

## Application UBI Inputs

The application dependency, application build, transient-cleanup compiler
and runtime stages use the same public UBI 10 Node.js 26 minimal pin.
The `ubi-node-runtime` dependency lane owns the selection. Public builds
require no Red Hat account, subscription, credentials, or private package source.

See [shared UBI runtime packaging](../../containers/node/README.md) for the
complete image scope, build network access, and retained license files. Build
and test hosts must meet the UBI 10 CPU requirements documented there.

For focused local image checks, build the application image and run:

```bash
npm run container:build:app-runtime
KRAVHANTERING_APP_RUNTIME_IMAGE=localhost/kravhantering/app-runtime:local \
  npx vitest run tests/container-integration/app-runtime.test.mjs
```

These checks exercise the selected local image's identity, commands, native
processing, standalone assets, filesystem containment, and startup rejection.
They do not replace the exact-candidate SBOM, policy, or production smoke gates.

## Database Job UBI Inputs

The database dependency stage uses the same public UBI minimal pin and npm
policy. It installs only the locked `mssql`, `reflect-metadata`, and `typeorm`
subset with development and optional packages omitted and install scripts
disabled. The separate demo image reuses this dependency stage.

The production `db-job` uses the same pin and shared compatibility
adaptation. Demo-only seed and clear commands remain restricted to the separate
demo image.

For focused local image checks:

```bash
npm run container:build:db-job
KRAVHANTERING_DB_JOB_IMAGE=localhost/kravhantering/db-job:local \
  npx vitest run tests/container-integration/db-job.test.mjs
```

These checks exercise identity, the database package subset, filesystem
containment, the compiled cleanup command, and rejected administrative
commands. Verify database connectivity, migration and permission outcomes with
a disposable SQL Server database using the
[SQL Server developer workflow](./sql-server-developer-workflow.md).
The production smoke gate supplies the integrated deployment evidence.

## Candidate Verification

Syft generates an SBOM directly from each candidate archive. Grype scans every
SBOM with an updated vulnerability database, and the committed exception policy
evaluates the complete reports. Trivy scans the same candidate archives and
supplies a separate report. The release smoke job stages the real production
deployment archive, installs it for a dedicated rootless user on Ubuntu 24.04,
and loads those same candidate archives into that user's Podman store without
rebuilding. GHCR authentication, release tag publication and final attestations
occur only after every candidate passes both the vulnerability and smoke gates.
Promotion first copies every candidate to a content-addressed, non-promoted
`candidate-sha256-*` GHCR tag and verifies all remote manifest digests. It then
applies the planned release tags from the verified remote identities and
verifies every published tag against the candidate manifest digest.

The production image identities are recorded in
`container-stack.lock.json`. The `manifestDigest` is the candidate and verified
registry manifest digest used for GitHub Artifact Attestations and SBOM
subjects. The `imageId` is the container image ID used by production operators
to verify runtime equivalence after tag-based pulls, internal-registry
mirroring or disconnected image transport.
The test support identities are recorded separately in
`container-test-support.lock.json`.
The optional demo seed image is recorded in release metadata and release notes,
not in the production or test-support lock files.
The release smoke test uses the production archive's single-node Quadlet
topology and a separate CI-only HSA overlay. Production deployment and upgrade
guides use tag-style runtime refs by default and verify them against locked image
IDs. The production helper also accepts tag-and-digest refs when a site
explicitly chooses pull-time digest pinning.

The Buildx candidate steps disable BuildKit's default registry provenance
attestations with `--provenance=false`. The workflow publishes provenance and
SBOM evidence explicitly through GitHub Artifact Attestations without pushing
the attestation OCI artifacts back into GHCR. This keeps GitHub Packages from
treating digest-derived attestation tags as the newest installable package
version while keeping the Buildx metadata shape stable enough to record both
`manifestDigest` and `imageId`.

Attestation creation uses up to three attempts, with 10- and 30-second waits,
to tolerate temporary identity-token or signing-service failures. Retries keep
the same subject and predicate inputs and stop on cancellation. The workflow
requires a successful attempt and its bundle, then performs the existing
independent attestation verification before release publication. Exhausted
retries fail the release; completed image promotion can remain visible while
the GitHub Release is unpublished. Inspect the failed attempt logs and delivery
summary before recovery. Rerunning an existing tag uses that tag's workflow
revision, so changes merged later into main do not change its retry behavior.

After creating each production deployment archive, the workflow creates a
separate file attestation with the Kravhantering-owned
`attestations/deployment-release/v1` predicate. The signed predicate records
the repository, release version and tag, and source commit and ref. The
predicate-type URI identifies this repository-owned contract; neither the
workflow nor the verifier fetches executable code or trust material from that
URI. Cryptographic trust comes from the GitHub OIDC certificate, Sigstore
bundle, and trusted roots. The
workflow does not push this evidence or any signature helper artifact to GHCR.
It publishes the Sigstore bundle and current trusted-root material beside the
archive instead.

## Release Identity And Remediation Evidence

Each preview and stable run builds and verifies its own candidates. Digest
preservation applies within that run, not across preview and stable runs.
For observed remediation, retain the affected artifact, advisory and fixed
package, public fixed-base digest and availability timestamp, project image
digest, and stable publication timestamp. Record unavailable timestamps as
unknown. Detection does not establish public availability; preview publication
does not establish stable delivery, and publication does not establish operator
installation.

## Reproducibility

The workflow uses the Node version from `.nvmrc`, installs the exact npm
version declared by root `package.json`, and then installs dependencies with
`npm ci`. Change that canonical npm pin only through the reviewed dependency
maintenance workflow.

Stable and preview releases use the semantic version as the primary
`app-runtime` and `db-job` image tag recorded in `container-stack.lock.json`.
Preview releases also publish `main-<short-sha>` and `sha-<full-sha>` image
tag aliases for commit traceability. Preview releases use GitVersion's
`FullSemVer` or `SemVer` value, but Docker image tags and GitHub preview tag
names strip SemVer build metadata from the first `+` onward. For example,
`1.2.0-preview.4+Branch.main.Sha.abcdef` becomes `1.2.0-preview.4`.

## Vendor package layers

The upstream nginx and Kong locks select the Linux AMD64 base images. PR
and trusted builds gate each complete patched OCI archive separately. Kong
remains limited to the HSA test topology and demo. Release builds include
the SBOM and policy decision alongside each patch in `vendor-patches/`.
The signed deployment archive carries the config, manifest and one new
package layer for each image. The upstream layers stay in the vendor registry.

Generate and check the release locks with the same `--vendor-patches`
directory. The service source records the immutable upstream reference.
The service image ID, manifest digest and local tag identify the patched
build. The connected preparation helper uses Skopeo to retrieve the base
layers, checks the locked manifest and reconstructs the OCI archive without
running a package manager. Smoke tests exercise this path before promotion.

When the vendor includes a fix, remove the redundant package pins and repeat
the gate and runtime checks. When the last patch for a service goes away,
restore direct pulls for that service throughout assembly and smoke tests.

## Vulnerability Promotion Policy

Fixable High and Critical Grype findings block promotion unless an exact,
active reviewed exception applies. Trivy findings are supplemental. Both
scans must complete before promotion.

The PR and release workflows run the same command as local verification.
For a built image, pass the OCI archive and its manifest digest. For an
upstream image, pass the registry reference with `--image`. Both scanners
read the same resolved platform image. Use `--platform` to select a platform
other than the default `linux/amd64`.

```sh
digest=$(jq -er '."containerimage.digest"' /path/to/db-job-buildx.json)
npm run container:vulnerability:check -- \
  --candidate db-job --archive /path/to/db-job.oci.tar \
  --manifest-digest "$digest" --output /path/to/evidence
```

For example, scan the Kong image selected by its lock:

```sh
image=$(jq -er '.image + ":" + .tag + "@" + .manifestDigest' \
  containers/kong/image.lock.json)
npm run container:vulnerability:check -- \
  --candidate kong --image "$image" --output /path/to/evidence
```

Pin the registry digest when checking a maintenance candidate. When you pass
a tag, the report records the resolved digest and platform so you can repeat
the scan. For private registries, pass a Regclient configuration file with
`--registry-config`, or scan a previously exported OCI archive.

For a batch, use `--inputs` with a JSON array of uniquely named images. Each
entry has `name` and either `image` with optional `platform` or `archive` with
`manifestDigest`. Run from the repository root so relative archive paths
resolve as expected. The release workflows use `--scope release` for a named
release archive and `--metadata` for the complete release set. Use
`--scope release` when checking a release exception locally. Standalone and
batch scans use the same severity rules. They accept overrides bound to the
exact upstream repository and manifest digest or the exact local archive
digest and scan name. Release-role exceptions stay in the release scope.

The command uses Docker and pinned scanner images. It reuses scanner caches
under `${XDG_CACHE_HOME:-$HOME/.cache}/krav-container-vulnerability` and needs
registry access to refresh scanner databases. The command checks that these
cache directories are writable before starting the database refresh. If your
environment has a read-only home directory, set `XDG_CACHE_HOME` to a writable
directory that Docker can bind-mount. Use a fresh evidence directory
for each candidate change. The report at
`metadata/vulnerability-scan-summary.json` groups Grype and Trivy findings,
marks which Grype findings block promotion, and flags every High or Critical
finding from either scanner with `remediationReview` for assessment. The
complete scanner reports and the Grype policy decision remain available
separately.

`.github/container-vulnerability-exceptions.json` is the reviewed,
machine-readable override source. Each record identifies one advisory,
image scope, package name and installed version exactly. It also requires:

- a unique exception ID, owner and rationale;
- creation, next-review and hard-expiry dates;
- authoritative HTTPS references; and
- expected-fix status and details, with a tracking reference when a fix or
  upstream tracking item is known.

For a new override, set `scope.kind` to `upstream`, `archive`, or `release`
and `scope.manifestDigest` to the exact scanned manifest digest. Set `image`
to the canonical registry repository for upstream images, the scan name for
archives, or the project role for release images. Set `package.type` to the
package ecosystem and `package.location` when multiple copies match. Include
only independently verified advisory identifiers in `aliases`. Record
`residualRisk` and `removalCondition`. Legacy records without `scope` match
only fixable High or Critical findings in the release role they name.

Applicable invalid, expired, stale, and overlapping records fail the policy
without exempting a finding. Scoped overrides can match High or Critical
Grype or Trivy findings, including findings without a reported fix. Trivy
findings remain supplemental. The decision lists matching scoped overrides
in `overrides`, and the grouped summary shows the `overrideId` on each
matching scanner entry. A scoped override must identify a single Trivy finding
when Trivy reports multiple targets or package IDs for the same advisory and
component. Complete scanner evidence stays unchanged.

The policy decision suppresses a matching finding only from the blocking
decision. It does not filter the Grype report. Each decision records hashes of
the complete report and SBOM plus the candidate manifest digest. A failed gate
retains Buildx metadata, candidate identities, SBOMs, full Grype reports,
database status, the policy decision and smoke diagnostics as workflow
artifacts. It does not authenticate to GHCR, apply an OCI release tag, create a
final image or SBOM attestation, or publish a GitHub Release.

### Remediation And Last-Resort Exceptions

Maintainers can run `$resolve-dependency-drift` with a drift ticket, scan
results, a PR or release job URL, or an existing labeled remediation ticket.
The skill recommends an action for each High or Critical finding, including
supplemental findings and findings without a published fix. Select the
findings you want to remediate. The skill creates or updates tracking tickets
when publishing the fix PR. Scoped overrides require approval for the record and
its tracking ticket. See the
[container maintenance workflow](dependency-workflow.md#container-image-maintenance-workflow)
for the tracking label and closure rules. Published-release monitoring
maintains separate scan records.

The remediation sequence is:

1. Check for a newer compatible upstream image. If one is available beyond
   the version named by the user or ticket, ask which image to check. Verify
   the selected image.
2. Install a verified compatible fixed package for any remaining finding.
3. Build the actual fixes from authenticated, pinned vendor or upstream source.
4. Inspect production use and remove the package and its full dependency
   closure only when the supported workloads do not need them.
5. If the earlier actions leave the component affected, propose a scoped
   override for accepted risk. If authoritative evidence shows the exact
   installed component is unaffected or already mitigated, propose an
   evidence-backed override directly.

Source patches need build provenance, truthful package identities, license
notices, compatibility tests, and passing final-image scan evidence. Removal
needs a report of every removed dependency and evidence that production does
not use it. Preserve package inventory for external SBOM tools. Treat unknown
production use as a reason to keep the package. Installing a package-list entry
or changing a version without the fix does not establish remediation.

The approval includes the advisory and verified aliases, exact package and
image scope, evidence, rationale, residual risk, accountable owner, review
date, expiry, and removal condition. Ask once to apply the record and create
or reuse its ticket. Keep approval data and raw evidence outside Git.

After approval, save a JSON document with `approved: true` and the exact
exceptions entry in `override`. Run the following from the repository root:

```sh
npm run container:vulnerability:override -- \
  --approval /path/to/approved.json --evidence /path/to/scan-output \
  --repository viscalyx/Kravhantering --evidence-url '<retained-scan-url>'
```

The command creates or reuses one ticket for the advisory and scope, applies
the record locally, and evaluates the full approved set against the complete
scan output. It updates every linked override ticket for that exact image with
its individual match and the shared gate result. An unrelated blocker still
fails the gate. If verification fails, the ticket stays open with the next
check. The skill publishes the local record in a PR linked to the ticket.

Use an HTTPS link to the exact evidence retained in a CI run or an approved
artifact store. The command records the link and a digest of the saved policy
decision. If the link is pending, omit `--evidence-url` when applying the
record. Once the evidence is retained, or to retry ticket updates for an
already approved set, reconcile the scan in one command:

```sh
npm run container:vulnerability:override -- reconcile \
  --evidence /path/to/scan-output --repository viscalyx/Kravhantering \
  --evidence-url '<retained-scan-url>'
```

For a multi-image release scan, add `--release-metadata` to either command
when the release metadata file is outside
`<evidence>/metadata/release-metadata.json`:

```sh
npm run container:vulnerability:override -- \
  --approval /path/to/approved.json --evidence /path/to/scan-output \
  --repository viscalyx/Kravhantering --evidence-url '<retained-scan-url>' \
  --release-metadata /path/to/release-metadata.json

npm run container:vulnerability:override -- reconcile \
  --evidence /path/to/scan-output --repository viscalyx/Kravhantering \
  --evidence-url '<retained-scan-url>' \
  --release-metadata /path/to/release-metadata.json
```

Reconciliation reruns the evaluator once for the supplied scan and updates
its linked scoped override tickets. It reports the shared gate result, each
ticket's match and state, and any failed ticket updates.

The package issue records current evidence, temporary code and exceptions,
upstream sources to watch, exact fix criteria, and repeatable next checks. Give
that issue to the skill to recheck whether a fix is now available or an existing
workaround can be removed. Keep the issue open after an initial successful
workaround. The cleanup PR can close it only after the original image contains
the fix, the workaround is removed, and all affected final images pass their
required checks.

## Continuous Published-Release Scanning

`.github/workflows/container-vulnerability-monitor.yml` runs daily from
`main` in the canonical repository and supports manual dispatch as an earlier
retry. Both triggers perform the same complete reconciliation. There is no
release-publication, targeted, cross-workflow, or payload-driven path. One
fixed, non-cancelling concurrency group lets an active run finish and accepts
GitHub's normal coalescing of pending full-state runs.

The committed
`.github/container-release-support.json` selector defines the supported
release channels. The current policy scans the newest stable release and the
newest preview release whose version is ahead of every published stable
release. A stable `v0.7.0` supersedes `v0.7.0-preview.80` and previews of older
versions, while `v0.8.0-preview.1` remains eligible. Version comparison uses
numeric major, minor, and patch components, independent of publication time.
Preview identifiers allow hyphens, including repeated or trailing hyphens;
dot-separated identifiers must remain non-empty.
Superseded previews are excluded before applying the preview count; the
preview window can be empty. Unrecognized version formats remain eligible
because supersession cannot be established safely.

Stable means supported and monitored. Preview means
monitored, not supported. Change those bounded counts through normal review
when the product support policy changes.

### Trusted Input And Public Classification

For each selected release, the monitor downloads `release-metadata.json` and
every project-owned SPDX asset declared by that release. The monitor requires
the metadata and release assets to declare the same image set.
It verifies every GitHub Release asset against the SHA-256 digest returned by
the GitHub Releases API, requires the metadata to name the expected
`ghcr.io/viscalyx` image and immutable manifest digest, and verifies the SBOM
attestation against the trusted container release workflow and source commit.
The scan uses the release asset only when its JSON content exactly matches a
verified SPDX attestation predicate.

The monitor updates the Grype database once and scans every verified SBOM
without pulling or rebuilding an image. It evaluates all supported releases
together through `container-vulnerability-policy.mjs` and the same committed
exception file used by pull-request and release gates. The scheduled monitor
records both excepted and unexcepted fixable High or Critical findings.

New Grype database providers need no configuration change. Before updating
public issues, the monitor checks that every report lists the same providers
with matching capture timestamps and input identifiers. The Debian, GitHub,
and Red Hat feeds (`debian`, `github`, and `rhel`) must be present so a missing
feed cannot cause the monitor to close an issue as fixed.

Classification happens independently for every observation before
aggregation. Public observations are limited to version-guarded Debian DSA or
CVE evidence for `deb` packages, GitHub GHSA evidence for `npm` packages, and
the reviewed UBI 10 RPM contract below.
The namespace, match type, identifier, and exact canonical source must agree.
Public URLs are reconstructed from the validated identifier without fetching
advisory content. Generic URLs, aliases, CPE matches, unknown authorities,
malformed producer or database metadata, and public-looking siblings do not
qualify.

UBI RPM reporting requires Grype 0.110.0 exact direct or indirect matches
from `rpm-matcher`, namespace `redhat:distro:redhat:10`, and Red Hat distro
search evidence for major version 10. The distro search may include a minor
version. Package names and installed, searched, and fixed RPM versions must
pass the reviewed bounded syntax: an optional numeric epoch followed by
version and release, including RPM separators and pre/post-release markers.
Direct evidence must match the installed package; the scanner's explicit zero
epoch is accepted only for an installed version without an epoch and without
contradictory RPM epoch metadata. Indirect evidence must exactly match a
declared source package and its version. Found CVE and suggested fixed version
must agree with the observation.

The CVE identifier must match its exact
`https://access.redhat.com/security/cve/<CVE>` data source. Only RHSA identities
with an exact `https://access.redhat.com/errata/<RHSA>` link from that
observation's fix advisories replace the CVE link. Otherwise the validated
CVE link is used. Query strings, fragments, alternate hosts, credentials,
encoded paths, mismatched identifiers, and generic scanner URLs cannot become
public advisory links. A valid-looking RHSA cannot make an unverified CVE
source eligible. No advisory content is fetched during classification.

Other RPM namespaces, unknown shapes, and contradictory evidence remain
confidential. This affects public eligibility only: all fixable High/Critical
findings still enter the full Grype policy and reviewed-exception gate,
including confidential observations. Their content, existence, and count cannot
change public tracker
output.

### Identity, Current State, And Journal

Public tracking uses one issue for each release image version: one exact image
role plus one immutable published release tag. Automation owns this identity
only while the issue carries `automation:container-vulnerability-release` and
one valid versioned identity marker. Titles are display text. Removing the
label relinquishes ownership. The separate legacy
`automation:container-vulnerability` namespace is never used for lifecycle
state or mutated by this reconciliation.

The issue body is the complete current trusted public state. It includes the
role, release tag, immutable manifest digest, reconciliation time, and public
observations grouped by vulnerability. Human analysis belongs in ordinary
comments. A material change first receives one immutable reconciliation
journal with Added, Changed, and Removed sections, then the current state is
activated. Initial creation has no journal, and a timestamp-only refresh does
not create one. A journal root links the canonical workflow run and names the
restricted evidence artifact and its 30-day retention without copying any
restricted content.

Large issue states and journals can continue in linked comments. Treat the
body and its active continuation links as the current state; leave automation
markers and linked comments intact so reconciliation can verify them.

### Lifecycle And Recovery

An issue is created only after the first public affected observation. While the
identity remains monitored, a trusted zero-finding state replaces the body and
closes the issue as completed. A later recurrence activates the affected state
before reopening the same issue.

When a complete trusted replacement window advances, each leaving identity is
terminalized once. The issue receives `monitoring-ended`, preserves its last
trusted state, and freezes. An open issue closes as not planned; an issue
already closed as completed stays completed. Last-known affected observations
are explicitly not confirmed fixed and may still affect users. A last-known
clean scan does not establish current safety after monitoring ends.

The monitor rereads complete tracker state and converges committed partial work
on retry. Journal publication precedes body, label, issue-state, and duplicate
changes. Failure before body cutover leaves the previous state active. Failure
after cutover during cleanup preserves the new state and is retried. One
identity failure does not roll back successful identities; the run collects
sanitized errors, attempts every independent identity, uploads evidence, and
then fails. The next daily run is automatic recovery, and manual dispatch is
the earlier operator recovery path.

### Private Reporting, Permissions, And Evidence

A finding without an authoritative public advisory URL is confidential. The
monitor never creates a public fallback issue or prints its identifying
details. When private vulnerability reporting is enabled, configure
`CONTAINER_VULNERABILITY_ADVISORY_TOKEN` as a narrowly scoped GitHub App or
fine-grained token with only Repository security advisories write access. The
credential is available only to the synchronization step. The monitor creates
or updates a draft private repository security advisory.
Published or otherwise human-resolved advisories remain under human control.
Without that configuration, the workflow reports only the count of skipped
confidential findings in restricted workflow output. Automated public issues
are not a vulnerability-reporting channel.

The normal workflow token has only `contents: read`, `packages: read`,
`attestations: read` and `issues: write`. Complete selection metadata, verified
attestation output, SBOMs, current database status, unfiltered Grype reports and
classification and policy results are retained together with the
reconciliation plan, tracker reads and operations, sanitized errors, and step
outcomes. The restricted artifact is uploaded on success or failure and kept
for 30 days. The workflow's only final failing step runs after the upload
attempt, so normal GitHub failed-run status and notifications remain the alert.

## Dependency Drift Detection

`.github/workflows/dependency-drift.yml` checks the npm and Lychee toolchains,
devcontainer base, shared UBI Node.js minimal base, nginx, SQL Server, Keycloak,
and Kong weekly from `main`. A manual run can select one maintenance unit or
all units. Image scans follow each lane's supported-tag and immutable-identity
policy; a selected UBI
`latest` channel reports digest drift within that channel.

The workflow completes registry validation and all selected remote detection
before changing any issue. A failure leaves existing detector-owned issues
untouched and fails the workflow.

Follow the [dependency workflow](dependency-workflow.md) for maintenance
units, synchronized image references, and verification. UBI minimal updates
must include all build and runtime consumers, including the HSA topology helper.

Detector-created issues carry `automation:dependency-drift`, `dependencies`,
and `ready-for-agent`. A stable hidden marker owns deduplication. A successful
scan updates changed drift, closes resolved drift, and reopens unresolved drift
after manual closure. Active reviewed deferrals live in
`.github/dependency-maintenance.json` with the exact available version or tag,
a rationale, and an expiry date. A deferral applies only to that target, so a
same-lane patch or digest refresh remains actionable.

Use the exact skill named in the issue. The skill discovers all synchronized
repository surfaces dynamically, resolves compatibility work and immutable
identity, and runs the relevant verification. The detector never edits a
branch or pull request.

## Release Evidence

The GitHub Release page already shows the release tag, commit and workflow
provenance. The generated release body therefore focuses on the `Container
Images` section with semantic GHCR tags for normal pulls, the immutable GHCR
manifest digest references for `app-runtime` and `db-job` verification, and
the production deployment bundle assets. It also includes
`Deployment archive provenance verification` with the exact archive attestation
page, source identity, and downloadable bundle and trusted roots. Stable
releases use normal GitHub Releases; preview releases are marked as pre-releases
and are kept as part of the release evidence.

The `Container Images` section groups entries by container package, adds a
short purpose description for each image, and lists every published tag for
that release. Those tag entries link to the repository package version URL for
the exact tag when the GitHub Packages API is available during release-note
generation, for example
`https://github.com/<owner>/<repo>/pkgs/container/<package>/<version-id>?tag=<tag>`.
If the package-version lookup is unavailable, the notes fall back to the
repository package page.

When a release includes test support metadata, the generated notes also include
`Test Support Container Images`. That section lists
`kravhantering-hsa-directory-mock` separately from the production runtime
images so operators do not mistake it for a required production service.

When a release includes demo seed metadata, the generated notes include
`Demonstration Container Images`. That section lists
`kravhantering-demo-seed` as an explicit opt-in image for disposable demo and
test environments. The image defaults to `seed:demo` and also owns
`demo:clear --confirm-clear-non-required-data`, so applying and clearing demo
data use the same opt-in container boundary. It is not part of the production
deployment bundle or the standard `release.env.template`.

Release notes also include automatic change notes. Stable releases compare
against the previous published stable GitHub Release. Preview releases compare
against the previous published pre-release GitHub Release. When no previous
release of the same kind exists, the workflow does not let GitHub pick another
release kind as the changelog boundary.

The workflow asks GitHub to generate the `What's Changed` section with
`.github/release.yml`. That file groups pull requests by repository labels and
uses `Other Changes` as a catch-all so unlabeled merged work still appears.
Only pull requests labeled `ignore-for-release` are excluded from the generated
section. If GitHub-generated notes are unavailable, the release still publishes
with the runtime evidence below.

Contributors commit operator upgrade guidance under `## Unreleased` in
`docs/operations/operator-upgrade-notes.md` with the source changes. Every PR
except Dependabot PRs selects exactly one declaration: **Operator notes updated**
or **No operator notes needed**. The Operator Upgrade Gate skips PRs authored by
`dependabot[bot]`, regardless of their title. Other automated PRs still require
a declaration. Updated notes require a meaningful addition or correction;
formatting alone is insufficient. No-notes requires no justification. Reviewers
assess semantic adequacy.

Both publishers validate notes from the exact release source before writes.
The GitHub Release page contains the complete applicable Unreleased guidance,
including entries shown in earlier previews. The deployment archive contains
the full committed document, including release history. An empty Unreleased
section is valid. Preview publication leaves the document intact.

Stable archival uses the tagged document as its membership boundary. It removes
only those exact delivered blocks from main and preserves newer entries and
history. Changed shipped guidance requires manual reconciliation. Stable
archive PRs retain the `OPERATOR_UPGRADE_NOTES_TOKEN` credential and existing
protected-branch and auto-merge process. Maintain that credential for archival.

```mermaid
sequenceDiagram
    participant Contributor
    participant PR as Pull request
    participant Main
    participant CI as Container release run
    participant Registry
    participant GitHub as GitHub Release
    Contributor->>PR: Commit source and required Unreleased guidance
    PR->>PR: Check declaration and committed document
    PR->>Main: Merge source and notes together
    Main->>CI: Select event paths and pin source SHA
    CI->>CI: Run fresh applicable validation
    CI->>CI: Validate exact committed notes and publication evidence
    CI->>Registry: Preserve matching images or publish missing images
    CI->>GitHub: Create or resume a draft release
    CI->>GitHub: Upload and verify all required assets
    CI->>GitHub: Publish the verified draft
    Note over CI,GitHub: Complete Unreleased page; full history in archive
    opt Stable tag
        CI->>PR: Open archive PR for tagged notes only
        PR->>Main: Retain newer notes and existing history
    end
```

Automatic previews require a main event with release-relevant inputs. A
previous failed run does not make a documentation-only or test-only merge
eligible. To publish current main explicitly, dispatch **Container Release**
from main with **preview** enabled. The dispatch event SHA remains fixed even
if main advances. Dispatch without preview requests validation. New previews
have no alternate branch or historical-source selector.

Both publishers inspect successful validation in the same trusted workflow
run, verify source and content identities, and preserve matching remote
content. New release pages remain drafts until all required assets have verified
content digests and the source tag and release identity pass a final check.
The stable latest-release designation is applied only at publication. Image
publication and source tags are separate stages and can be visible while the
release remains a draft.

The publisher retains the release ID returned by creation and uses that ID
for subsequent release checks, including after publication. It does not depend
on tag or list discovery seeing a newly created draft. Missing reads and reads
that still show a draft after publication have at most three attempts, with
one- and two-second delays. A lost creation response uses bounded discovery
reads; it never automatically repeats creation. Conflicting release content
or identity stops publication immediately.

Missing stages can be completed only when existing tags, pages, images and
assets are consistent. Matching drafts can resume; already published releases
retain their visibility while missing assets are completed. An unfinished
GitHub asset in `starter` state with no digest is rechecked and removed before
retry. Each asset upload has at most three attempts, with one- and two-second
delays. Completed assets are never replaced automatically. Upload errors remain
in failure diagnostics even when subsequent verification also fails. Conflicts
and unverifiable state stop writes and leave a new release unpublished.

After an uncertain response, inspect remote state before recovery. A failed-job
rerun rebuilds candidates; it does not resume only the failed publication step.
Once versioned images exist, rebuilt bytes can conflict with their immutable
tags even for the same source commit. Do not move those tags or overwrite
successful assets. Recovery of that version requires the original artifacts
and verified publication evidence. Otherwise, merge the fix and publish a new
version. A new preview does not complete an earlier draft automatically.

The workflow/ref concurrency groups and pending-run replacement remain in
force. An ineligible event can replace a pending eligible run. Publication is
not guaranteed for every merge. Summaries distinguish candidate building,
validation, image publication, release-page publication and asset delivery.
Environment deployment requires separately observed evidence.

Each trusted run also writes runtime evidence:

- `container-stack.lock.json` lists the exact image name, tag,
  `manifestDigest`, `imageId`, source and role for `app-runtime`, `db-job`,
  nginx, SQL Server and Keycloak.
- `container-hsa-integration-support.lock.json` lists the exact image name,
  tag, `manifestDigest`, `imageId`, source and role for Kong and the HSA
  person lookup adapter and strict-PKI provisioner.
- `container-test-support.lock.json` lists the exact image name, tag,
  `manifestDigest`, `imageId`, source and role for the test-only HSA directory
  mock support image.
- `release-metadata.json` records candidate and verified published project
  image identities, OCI archive paths, platform manifests, the expected
  database schema migration `name` and the optional
  `kravhantering-demo-seed` image. The production deployment bundle writes a
  filtered copy that excludes that optional demo image.
- `grype-db-status.json`, the complete per-image Grype and Trivy reports,
  `vulnerability-scan-summary.json`, and `vulnerability-policy-decision.json`
  record the vulnerability gate inputs and outcome.
- `promotion-result.json` records each verified non-promoted staging identity
  and final GHCR tag with its manifest digest after successful validation.
- `production-smoke-evidence/` contains redacted systemd, journal, Podman
  inspect, network, database-job, restart, reinstall, and removal evidence from
  the installed production archive.
- `hashes.sha256` contains checksums for saved runtime evidence.
- `public/build.json` contains the app version, commit SHA, build time, image
  tag and expected database schema migration `name` embedded in the tested app
  image. The name comes from the exported migration class's leading `name`
  field, falling back to the class name; SQL object names are not schema
  version identifiers.
- `api-docs/hsa-person-lookup/` contains the static Swagger UI for the
  HSA-person lookup REST contract. Its generated initializer and override
  stylesheet keep the UI compatible with the strict documentation CSP.

The workflow uploads these artifact groups:

- `container-release-runtime-*` for production Quadlet smoke evidence, stack
  lock, build metadata and hashes.
- `container-release-metadata-*` for GitVersion, release metadata, release
  notes, Grype database status, grouped and complete scanner reports, the
  policy decision and SBOM files, including optional demonstration image SBOMs.
- `container-release-playwright-*` for the release-smoke report,
  screenshots, traces and test results.
- `container-release-deployment-*` for the production deployment bundle and
  its flat checksum, Sigstore bundle and trusted-root material.

The deployment bundle contains operator image-verification and Quadlet
helpers, topology templates, and the static HSA API documentation. Changes to
its API documentation serving contract must preserve the bundled
[API Documentation Edge Verification](../operations/api-docs-edge-verification.md)
procedure, including security headers on success, redirect and error responses.

The production deployment bundle is also uploaded to GitHub Releases as:

- `kravhantering-production-deploy-<version>.tar.gz`
- `kravhantering-production-deploy-<version>.tar.gz.sha256`
- `kravhantering-production-deploy-<version>.tar.gz.sigstore.json`
- `kravhantering-production-deploy-<version>.tar.gz.trusted-root.jsonl`

Markdown files in the deployment bundle bring along local image links. Keep
release-guide diagrams under `docs/images/`. Use `public/` only for content
that the deployed Next.js application intentionally serves at runtime, because
the app-runtime image copies that directory into the container.

See
[rhel10-production-deploy.md](../operations/rhel10-production-deploy.md) for
the enterprise app-node workflow with external SQL Server and external IdP.
See
[rhel10-production-single-node-self-contained-deploy.md](../operations/rhel10-production-single-node-self-contained-deploy.md)
for the self-contained single-node workflow with bundled SQL Server and
Keycloak.
The bundle also includes the matching topology-specific disconnected guides,
upgrade guides and uninstall guides.

## Public GHCR Packages

The packages should be public if users must be able to pull the release
artifacts anonymously:

- `ghcr.io/<owner>/kravhantering-app-runtime`
- `ghcr.io/<owner>/kravhantering-db-job`
- `ghcr.io/<owner>/kravhantering-demo-seed` for opt-in demonstration data
- `ghcr.io/<owner>/kravhantering-hsa-person-lookup-adapter` for optional HSA
  integration support
- `ghcr.io/<owner>/kravhantering-hsa-mtls-provisioner` for one-shot test-only
  strict-PKI provisioning
- `ghcr.io/<owner>/kravhantering-hsa-directory-mock` for test-only CI and
  developer support
<!-- cSpell:ignore opencontainers -->
The publish steps attach `org.opencontainers.image.description` as both an
image label and a manifest annotation. GHCR reads labels for normal image
metadata, and its package UI needs the annotation form for images published
through manifest/index-style Buildx outputs.

GHCR visibility is managed outside the workflow through package settings or the
organization defaults for new packages. The workflow does not change package
visibility or verify anonymous pull access. Release-note generation does query
the GitHub Packages API for package-version links. Verify anonymous access
separately when preparing packages for public consumption.

GHCR can also show digest-derived `sha256-*` entries for release evidence, such
as registry-pushed attestations or Cosign signature helper artifacts. Those
entries are evidence for the image manifest digest, not runnable `app-runtime`
or `db-job` release images. GitHub Packages sorts package versions by publish
time, so an evidence entry created after the image push can appear above the
semantic version tag and be suggested by the package UI as the latest
command-line install target. The workflow keeps GitHub Artifact Attestations
out of GHCR and does not push Cosign image signatures to GHCR for that reason.
Treat the GitHub Release notes, `container-stack.lock.json`, and the semantic
image tags as the release source of truth; do not use `sha256-*` evidence
entries as production image tags.

GitHub warns that a package made public cannot be made private again. Only make
the packages public when anonymous pulls and review without GitHub
authentication are intentional.

## Tokens and Keys

Image and GitHub Release publishing use the built-in `GITHUB_TOKEN` that GitHub
Actions creates for the run. Normal publishing does not require private deploy
keys or signing keys. Stable operator upgrade note archiving is the exception:
it uses the separately configured `OPERATOR_UPGRADE_NOTES_TOKEN` described
above so its protected-branch PR triggers the required checks.

The repository or organization GitHub Actions setting must allow `GITHUB_TOKEN`
to have write permissions. The workflow requests these permissions:

- `actions: read` to verify validation evidence from the trusted workflow run.
- `packages: write` to log in to GHCR and push all six project-owned images.
- `contents: write` to create preview tags and create or update the GitHub
  Release with artifacts.
- `id-token: write` for GitHub Artifact Attestations.
- `attestations: write` to publish provenance and SBOM attestations.

The GHCR packages must also allow the workflow in this repository to write to
the packages. For new packages, the first publication from the workflow is
usually enough. For packages that already exist, the package's **Manage Actions
access** settings may need to grant this repository write or admin access.

Do not add a registry-pushed `cosign sign` step to this flow unless the
signatures are deliberately stored outside the runnable image packages. Cosign's
default registry storage creates digest-derived signature tags that GHCR can
display as recent package versions.
