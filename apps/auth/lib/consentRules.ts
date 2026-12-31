/**
 * Rules for accepting Hydra logins and consents, kept free of imports so they can be
 * tested with plain `node --test`.
 */
import type { ClaimsIdentity, SessionClaims } from './claims'

export interface OAuthIdentity extends ClaimsIdentity {
  schema_id?: string
  metadata_public?: ClaimsIdentity['metadata_public'] & { mp_login?: unknown }
}

const nonEmpty = (value: unknown): value is string => typeof value === 'string' && value !== ''

/**
 * The OAuth subject (the token's `sub`). Participants are their Management Portal login,
 * which Management Portal writes to metadata_public when it creates their subject; they
 * can't change it. Without it there is no subject to issue tokens for. Everyone else is
 * their Kratos ID.
 */
export function oauthSubject(identity: OAuthIdentity | undefined): string | undefined {
  if (!identity) return undefined
  const subject = identity.schema_id === 'subject' ? identity.metadata_public?.mp_login : identity.id
  return nonEmpty(subject) ? subject : undefined
}

/** The scopes to grant: only those the client asked for, whatever the browser sends. */
export function grantableScopes(requested: unknown, granted: unknown): string[] {
  const asked = new Set(Array.isArray(requested) ? requested.filter(nonEmpty) : [])
  const chosen = Array.isArray(granted) ? granted.filter(nonEmpty) : []
  return [...new Set(chosen.filter((scope) => asked.has(scope)))]
}

/**
 * The session to store with a consent. Hydra's token hook builds the claims on every
 * token, so consent only records which Kratos identity the token is for (the hook looks it
 * up as session.extra.kratos_id).
 *
 * `checkClaims` is buildClaims for the same identity: run first, so an account the hook
 * would refuse (no permission metadata, not active) is refused at consent with ClaimsError
 * instead of after the app has been sent a code.
 */
export function consentSession(identity: ClaimsIdentity, checkClaims: () => SessionClaims): SessionClaims {
  checkClaims()
  return { access_token: { kratos_id: identity.id }, id_token: {} }
}
