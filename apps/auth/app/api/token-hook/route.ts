/**
 * Hydra token hook (configured in Hydra as `oauth2.token_hook`; required). Builds the
 * claims on every token issue, including refresh_token grants, so role changes and
 * deactivated accounts take effect when a token is next refreshed. Consent stores no
 * claims, so without this hook tokens carry no roles. Hydra issues no token when this
 * returns an error.
 *
 * Internal endpoint: Hydra authenticates with TOKEN_HOOK_API_KEY.
 */
import { NextRequest, NextResponse } from "next/server"
import { timingSafeEqual } from "crypto"
import { buildClaims, clientCredentialsClaims, ClaimsError } from "@/lib/claims"

function isAuthorized(request: NextRequest): boolean {
  const apiKey = process.env.TOKEN_HOOK_API_KEY
  if (!apiKey) {
    console.error('TOKEN_HOOK_API_KEY is not configured; rejecting token hook request')
    return false
  }
  const header = request.headers.get('authorization')
  if (!header) return false
  const token = header.startsWith('Bearer ') ? header.substring(7) : header
  if (token.length !== apiKey.length) return false
  return timingSafeEqual(Buffer.from(token), Buffer.from(apiKey))
}

const error = (status: number, type: string, message: string) =>
  NextResponse.json({ error: { type, content: { message } } }, { status })

export async function POST(request: NextRequest) {
  // Headers are deliberately not logged: they carry the hook's bearer secret.
  if (!isAuthorized(request)) {
    console.error('Token hook authentication failed')
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let payload: any
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON payload' }, { status: 400 })
  }

  const grantTypes: string[] = payload?.request?.grant_types ?? []
  if (grantTypes.includes('client_credentials')) {
    return NextResponse.json({ session: clientCredentialsClaims(payload.request) })
  }

  if (typeof payload?.request?.client_id !== 'string') {
    return NextResponse.json({ error: 'Invalid payload structure: request.client_id is required' }, { status: 400 })
  }

  // Set as session.access_token.kratos_id at consent; Hydra passes it back as session.extra.
  const kratosId = payload?.session?.extra?.kratos_id
  if (!kratosId) {
    return NextResponse.json({ error: 'Missing kratos_id in session' }, { status: 400 })
  }

  let identity: any
  try {
    const kratosAdminUrl = process.env.KRATOS_ADMIN_URL
    if (!kratosAdminUrl) throw new Error('KRATOS_ADMIN_URL must be configured')
    const res = await fetch(`${kratosAdminUrl}/identities/${encodeURIComponent(kratosId)}`, { cache: 'no-store' })
    if (!res.ok) throw new Error(`Failed to fetch identity from Kratos: ${res.status}`)
    identity = await res.json()
  } catch (e) {
    console.error('Token hook: error getting identity from Kratos:', e)
    return error(403, 'authentication', 'Error getting fresh user data from Kratos')
  }

  try {
    return NextResponse.json({
      session: buildClaims(identity, {
        scopes: payload.request.granted_scopes ?? [],
        grantType: grantTypes[0],
      }),
    })
  } catch (e) {
    if (e instanceof ClaimsError) {
      return error(403, 'session', 'User session could not be converted into token, may not have required role')
    }
    console.error('Token hook error:', e)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
