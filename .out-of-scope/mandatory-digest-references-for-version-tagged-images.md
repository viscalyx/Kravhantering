# Mandatory Digests for Version-Tagged Image References

Requiring a digest in image references that deliberately use version tags is
outside the project's scope. This applies to development-only image references
and the default image references operators configure in `release.env`.

## Why This Is Out of Scope

Development profiles use specific upstream tags and accept rebuilds within
those versions. The dependency drift workflow reports changed image identities
for review. See the [development dependency policy][development-policy].

Production operators can use release-specific mirror tags or assign the
configured tags to images loaded on disconnected hosts. They verify the loaded
image IDs against the release lock before starting services or running upgrade
migrations. Sites can use digest references when their own policy requires
them. See the [production release contract][release-contract] and the
[image verification guide][verification-guide].

## Production Installation Tests

CI tests that install the production stack should use the exact vendor images
recorded in the applicable locks and verify their image IDs. A rebuild under
an upstream tag should surface through dependency drift. The CI installation
should continue to use the reviewed image.

[development-policy]: ../docs/adr/0045-rullande-utvecklingsberoenden-och-utvecklarautentisering.md
[release-contract]: ../docs/adr/0001-produktionsdriftsattning-fran-releaseartefakt.md
[verification-guide]: ../docs/operations/release-artifact-and-image-verification.md
