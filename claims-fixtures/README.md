# Token claims fixtures

The contract for the claims RADAR access and ID tokens carry. Every implementation
that builds claims must produce exactly `expected` for each `input` (or raise the
named `expectedError`):

- `apps/auth/lib/claims.ts`: used by the token hook in this app (and by consent, to refuse accounts that would get no token)
  (`npm test`)
- any future backend implementation (e.g. a Kotlin ory-service) should run these
  same files

`kind: "user"` cases call `buildClaims(input.identity, input.grant)`.
`kind: "client_credentials"` cases call `clientCredentialsClaims(input.request)`.

Roles are project-scoped (`<project>:ROLE_X`); authorities are bare (`ROLE_X`).
Change a fixture only when you mean to change the token format for every service
that reads these tokens.
