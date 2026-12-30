/**
 * Single source of the token claims contract. The Hydra token hook builds every token's
 * claims with it; Hydra consent runs it only to refuse accounts that would get no token.
 *
 * The expected output is pinned by fixtures in /claims-fixtures (see claims.test.ts).
 * Keep this module free of imports so it can be tested with plain `node --test`.
 *
 * Permissions are currently read from Kratos `metadata_public`. That is a temporary
 * source: it is due to move to Keto, behind this same function signature.
 */

export interface ClaimsIdentity {
  id: string
  // Kratos account state; withdrawn or blocked participants are "inactive"
  state?: string
  traits?: { email?: string, [key: string]: unknown }
  metadata_public?: {
    roles?: unknown
    authorities?: unknown
    sources?: unknown
    mp_login?: unknown
  } | null
}

export interface ClaimsGrant {
  scopes: string[]
  grantType?: string
}

export interface SessionClaims {
  access_token: Record<string, unknown>
  id_token: Record<string, unknown>
}

export class ClaimsError extends Error {}

export function buildClaims(identity: ClaimsIdentity, grant: ClaimsGrant): SessionClaims {
  // Refuse deactivated accounts, so refreshing a token stops working once a participant is deactivated
  if (identity?.state !== undefined && identity.state !== 'active') {
    throw new ClaimsError(`Identity is ${identity.state}; refusing to build claims`)
  }
  const metadata = identity?.metadata_public
  if (!identity?.id || metadata == null) {
    // Fail closed: never issue a token without the permission claims.
    throw new ClaimsError('Identity has no permission metadata; refusing to build claims')
  }
  const accessToken: Record<string, unknown> = {
    roles: metadata.roles,
    authorities: metadata.authorities,
    sources: metadata.sources,
    user_name: metadata.mp_login,
    scope: grant.scopes,
    kratos_id: identity.id,
  }
  if (grant.grantType !== undefined) {
    accessToken.grant_type = grant.grantType
  }
  return {
    access_token: accessToken,
    id_token: {
      email: identity.traits?.email,
      roles: metadata.roles,
      authorities: metadata.authorities,
      user_name: metadata.mp_login,
    },
  }
}

export interface ClientCredentialsRequest {
  client_id?: string
  grant_types?: string[]
  granted_scopes?: string[]
  granted_audience?: string[]
}

/** client_credentials grants have no user, so they carry no user claims. */
export function clientCredentialsClaims(request: ClientCredentialsRequest): SessionClaims {
  return {
    access_token: {
      grant_type: request?.grant_types?.[0],
      scope: request?.granted_scopes ?? [],
      audience: request?.granted_audience ?? [],
      aud: request?.granted_audience ?? [],
      client_id: request?.client_id,
    },
    id_token: {},
  }
}
