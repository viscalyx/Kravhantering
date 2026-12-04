# HSA Directory Mock Contract

This directory owns the mock for the HSA directory SOAP method `GetHsaPerson`.
The mock is used in the devcontainer and in the release test-only
`single-node-demo` topology behind `hsa-person-lookup-adapter` so
Kravhantering can verify HSA lookup through Kong before a real HSA integration
is available.

## Scope

The mock implements this SOAP 1.1 endpoint over HTTPS with client
certificates:

```text
POST /svr-hsaws2/hsaws
Content-Type: text/xml; charset=utf-8
Accept: text/xml
```

The mock does not expose REST. In devcontainer and `single-node-demo` use,
Kong exposes `https://kong:8443/hsa/person-records/lookup` and routes it to
`hsa-person-lookup-adapter`; the adapter transforms the REST request into
SOAP `GetHsaPerson` and calls `https://hsa-directory-mock:8443/svr-hsaws2/hsaws`
with mTLS.

`GET /health` is a container health endpoint only. It is not routed through
Kong.

## Authentication and Authorization

The only runtime mode is strict mTLS. The mock requires a client certificate
trusted by `HSA_MOCK_TLS_CA_PATH`, extracts caller HSA-id
from `subject.serialNumber`, and requires it to match
`HSA_MOCK_TLS_EXPECTED_CLIENT_SERIAL_NUMBER`. The devcontainer and release-smoke
paths use the repository test-PKI provisioner. Each runtime receives its
role-specific allowlisted bundle at
`/run/kravhantering/hsa-mtls`; issuer material remains ephemeral and is never
mounted into a runtime.

## Namespaces

The request parser matches namespace URI and local name, not XML prefix.

```text
SOAP 1.1 envelope:   http://schemas.xmlsoap.org/soap/envelope/
WS-Addressing:       http://www.w3.org/2005/08/addressing
HSA responder:       urn:riv:hsa:HsaWsResponder:3
```

Generated responses use deterministic prefixes:

- `soap` for the SOAP envelope
- `hsa` for `GetHsaPersonResponse`, `userInformations`, `userInformation`,
  person fields, and `HsaWsFault`
- `ns2` for the WS-Addressing namespace declaration where the HSA response or
  fault detail mirrors the source contract examples

## Request Rules

The mock requires:

- SOAP 1.1 `Envelope`, `Header`, and `Body`
- non-empty `add:MessageID`
- `add:To` equal to `SE165565594230-1000`
- `urn:GetHsaPerson`
- exactly one of `urn:hsaIdentity` and `urn:personalIdentityNumber`

`searchBase` may be omitted, empty, or `c=SE`. Other values return a SOAP
Fault with `HsaWsFault/code = 6`.

The canonical request shape is:

```xml
<soap:Envelope
    xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"
    xmlns:add="http://www.w3.org/2005/08/addressing"
    xmlns:urn="urn:riv:hsa:HsaWsResponder:3">
  <soap:Header>
    <add:MessageID>mock-001</add:MessageID>
    <add:To>SE165565594230-1000</add:To>
  </soap:Header>
  <soap:Body>
    <urn:GetHsaPerson>
      <urn:hsaIdentity>SE1000-004</urn:hsaIdentity>
      <urn:searchBase>c=SE</urn:searchBase>
    </urn:GetHsaPerson>
  </soap:Body>
</soap:Envelope>
```

## Response Rules

Successful lookups return HTTP `200` with:

```text
soap:Envelope/soap:Body/hsa:GetHsaPersonResponse/hsa:userInformations
```

No matching HSA person record is not a fault. It returns HTTP `200` and an
empty `hsa:userInformations` wrapper.

SOAP Faults return HTTP `500` with `soap:Fault` and
`detail/hsa:HsaWsFault`.

| Fault code | Meaning in the mock |
| ---: | --- |
| `3` | Invalid request shape or input, for example both identifiers supplied. |
| `6` | Unsupported `searchBase` or an unexpected mock-side lookup error. |

Other HTTP statuses:

| Status | When |
| ---: | --- |
| `200` | Health check and successful SOAP lookup. |
| `404` | Unknown path. |
| `405` | Wrong method on the SOAP path. |

## Fixture Register

The fixture source of truth is
[fixtures/hsa-personer.json](./fixtures/hsa-personer.json). It contains HSA
person records, not application users. Some records intentionally share HSA-id
values with Keycloak dev users or SQL seed data so application integration
tests can look up person and contact data for existing
Kravansvarstilldelningar.

- `SE1000-004`: Kalle Bson Karlsson, `kalle@sos.se`.
  Canonical contract example, also found by personnummer `191212121212`.
- `SE1000-005`: Anna Andersson, no e-mail.
  Optional `middleName` and `mail` omitted.
- `SE1000-MULTI`: Kalle Bson Karlsson and Kalle Karlsson.
  Multiple `userInformation` records for one lookup.
- `SE1000-NOTFOUND`: documented no-hit identity.
  Returns empty `userInformations`.
- `SE5560000001-annaj`: Anna Johansson.
  Seeded requirements package lead and requirement area lead.
- `SE5560000001-erikl`: Erik Lindberg.
  Seeded requirements package lead and requirement area lead.
- `SE5560000001-marias`: Maria Svensson.
  Seeded requirements package lead and requirement area lead.
- `SE5560000001-saraholm`: Sara Holm.
  Dogfood owner, specification lead, and co-author fixture.
- `SE5560000001-karlpersson`: Karl Persson.
  Dogfood owner and specification lead fixture.
- `SE5560000001-linneab`: Linnea Bergström.
  Requirement area lead, specification lead, and review-related seed fixture.
- `SE5560000001-oscarn`: Oscar Nilsson.
  Dogfood owner and specification lead fixture.
- `SE5560000001-emmal`: Emma Lindqvist.
  Dogfood owner and specification lead fixture.
- `SE5560000001-kalle1`: Kalle Svensson.
  Duplicate-name privacy and co-author fixture.
- `SE5560000001-kalle2`: Kalle Svensson.
  Duplicate-name privacy and co-author fixture.
- `SE5560000001-areaowner1`: Olle AreaOwner.
  Dev-auth requirement area lead fixture.
- `SE5560000001-areaco1`: Cora CoAuthor.
  Dev-auth requirement-area co-author fixture.
- `SE5560000001-specresp1`: Petra specresp.
  Dev-auth specification lead fixture.
- `SE5560000001-pkgco1`: Paul PkgCoAuthor.
  Dev-auth requirement-package co-author fixture.
- `SE5560000001-resprefresh1`: Rasmus ResponsibilityRefresh.
  Dedicated lookup target for refreshing the unassigned placeholder row in the
  demo seed.
- `SE5560000001-reviewer1`: Rita Reviewer.
  Dev-auth Kravgranskare fixture.
- `SE5560000001-admin1`: Ada Admin.
  Admin and PrivacyOfficer fixture.
- `SE5560000001-admin2`: Only Admin.
  Admin-only fixture.
- `SE5560000001-privacy1`: Disa PrivacyOfficer.
  PrivacyOfficer fixture.
- `SE5560000001-noroles1`: Noah NoRoles.
  Authenticated user with no global roles.
- `SE5560000001-2001`: Pia Paket.
  Extra requirements package lead fixture.
- `SE5560000001-2002`: Pontus Paket.
  Extra requirement-package co-author fixture.
- `SE5560000001-3001`: Beata Översyn.
  Assigned reviewer for access review scenarios.
- `SE5560000001-3002`: Diana Dataskydd.
  Assigned reviewer for privacy scenarios.
- `SE5560000001-3003`: Gunnar Gallring.
  Assigned reviewer for retention/erasure scenarios.

Any syntactically valid but unknown `hsaIdentity` also returns an empty
`hsa:userInformations` wrapper. `SE1000-NOTFOUND` exists so tests can use a
named no-hit case.

## Lifecycle

The devcontainer starts the mock automatically. To manage only this service,
run these commands from the repository root:

```sh
npm run devcontainer:hsa-mock:config
npm run devcontainer:hsa-mock:build
npm run devcontainer:hsa-mock:up
npm run devcontainer:hsa-mock:recreate
npm run devcontainer:hsa-mock:status
npm run devcontainer:hsa-mock:verify
npm run devcontainer:hsa-mock:logs
npm run devcontainer:hsa-mock:restart
npm run devcontainer:hsa-mock:down
```

`status` starts the mock and adapter if they are not already running and checks
their loopback-only `http://127.0.0.1:8081/health` endpoints from inside each
container.

`verify` activates the provisioner, recreates mock, adapter and Kong, then
posts an authenticated REST lookup through
`https://kong:8443/hsa/person-records/lookup` with the App role bundle.

Run the mock's non-Docker SOAP contract tests with:

```sh
npm run test:hsa-mock
```

## Release Test Support

The dependency and runtime stages use the same digest-pinned public UBI 10
Node.js 24 minimal base. The runtime uses the shared UBI adaptation and runs as
UID/GID `1000:1000`, with a read-only root and its role-specific certificate
bundle mounted read-only. It generates no runtime certificates. Building needs
no Red Hat account or subscription; npm dependencies retain the locked graph
and repository npm version policy.

To exercise an already loaded image through the container contract tests:

```sh
KRAVHANTERING_HSA_MOCK_IMAGE=localhost/kravhantering/hsa-directory-mock:local \
  npx vitest run tests/container-integration/hsa-directory-mock.test.mjs
```

These tests use disposable containers and a role-specific volume, verify SOAP
fixtures and rejected clients, and compare direct PID 1 shutdown with an
explicit Docker init supervisor. Without a supervisor, the current mock
requires forced termination after the stop timeout; the supervised probe exits
on SIGTERM. The image switch does not change deployment process supervision.

The container release workflow publishes this mock as
`ghcr.io/<owner>/kravhantering-hsa-directory-mock` with the same release tags
as `app-runtime` and `db-job`. The generated
`container-test-support.lock.json` records its manifest digest and image ID for
the test-only `single-node-demo` topology. Do not use this mock for production
HSA integration.
