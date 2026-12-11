---
applyTo: "{app/api/**/route.ts,lib/http/secure-mutation-route.ts,tests/unit/secure-mutation-route*.test.ts,docs/security-privacy/api-security.md,docs/security-privacy/auth-how-it-works.md}"
---

# Secure Mutation Routes

## REST Mutation Standard

- Follow `route-security-policy.instructions.md` for registry and response
  policy rules.
- Do not add `export async function POST`, `PUT`, `PATCH`, or `DELETE` for a
  REST route.

## Policies

- Declare a `policy` for every `secureMutationRoute` call.
- Use `adminMutationPolicy` for Admin Center and reference-data mutations.
- Use `requirementsMutationPolicy` for requirement, specification,
  improvement-suggestion, deviation, and AI requirement-generation mutations.
- Use `contextMutationPolicy` for role checks based on the actor and validated
  route parameters. For a requirements action derived from parameters, use
  `requirementsMutationPolicy({ fromParams })`.
- Use `customMutationPolicy` when authorization needs the validated payload,
  such as privacy self-export or assigned access-review reviewers.
- Use `authenticatedMutationPolicy` when a verified session is the route's
  only wrapper-level authorization requirement, such as for browser telemetry.
- Do not introduce an allow-all policy, an omitted policy, or a no-op custom
  policy.
- Run provider calls, throttling, DAL writes, and service mutations only inside
  the wrapped handler after authorization.

## Handler Shape

- Use wrapper-provided `context`, `params`, `body`, and `request` in handlers.
- Validate route params with `paramsSchema`. Validate JSON bodies with
  `bodySchema`. Set `maxBodyBytes` for an operation-specific limit and match
  it at ingress. Use a bounded `bodyReader` for a specialized error contract
  or optional payload.
- Do not re-create request context or re-read session state inside a wrapped
  route.
- Keep HTTP parsing, response status/content type, and REST-only shaping in the
  route layer.
- Do not move REST HTTP shaping into `RequirementsService`.

## Special Route Rules

- Wrap `POST /api/security/csp-reports` with `nativeCspReportRoute`; apply
  bounded anonymous admission before settings reads. Follow the exact native
  exception in `route-security-policy.instructions.md`.

- Preserve audit redaction on privacy and access review mutation responses.
- Build admin privileged audit from the wrapper `context`, not separate session
  reads.

## Tests

- Keep `tests/unit/secure-mutation-route.test.ts` covering auth, CSRF, param and
  body validation, policy denial, unexpected errors, success, and no work before
  auth or policy.
- Keep `tests/unit/rest-route-registry-coverage.test.ts` enforcing observable
  wrapper branding and the documented MCP exception.
- Add or update focused route tests when changing a mutation policy, validation
  schema, audit behavior, response cache header, or error contract.
