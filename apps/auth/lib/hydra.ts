/**
 * Hydra admin API. Server-side only; never import from client code (no "use server",
 * so these admin calls cannot be exposed as server actions).
 */
import { upstreamFetch } from '@radar/shared/util/upstream'
import type { SessionClaims } from './claims'

const HYDRA_ADMIN_URL = process.env.HYDRA_ADMIN_URL

function adminUrl(path: string, params: Record<string, string>): URL {
  if (!HYDRA_ADMIN_URL) {
    throw new Error('HYDRA_ADMIN_URL is not configured')
  }
  const url = new URL(HYDRA_ADMIN_URL + path)
  url.search = new URLSearchParams(params).toString()
  return url
}

async function adminPut(path: string, params: Record<string, string>, body: unknown): Promise<Response> {
  return upstreamFetch(adminUrl(path, params), {
    method: 'PUT',
    cache: 'no-store',
    headers: { 'accept': 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export async function getLoginRequest(loginChallenge: string): Promise<Response> {
  return upstreamFetch(adminUrl('/oauth2/auth/requests/login', { login_challenge: loginChallenge }), {
    cache: 'no-store',
    headers: { 'accept': 'application/json' },
  })
}

export async function acceptLoginRequest(
  loginChallenge: string, subject: string, remember: boolean, assurance?: { acr: string, amr: string[] },
): Promise<Response> {
  return adminPut('/oauth2/auth/requests/login/accept', { login_challenge: loginChallenge }, { subject, remember, ...assurance })
}

export async function getConsentRequest(consentChallenge: string): Promise<Response> {
  return upstreamFetch(adminUrl('/oauth2/auth/requests/consent', { consent_challenge: consentChallenge }), {
    cache: 'no-store',
    headers: { 'accept': 'application/json' },
  })
}

export async function acceptConsentRequest(consentChallenge: string, body: {
  grant_scope: string[]
  grant_access_token_audience?: string[]
  session: SessionClaims
  remember: boolean
  remember_for?: number
}): Promise<Response> {
  return adminPut('/oauth2/auth/requests/consent/accept', { consent_challenge: consentChallenge }, body)
}

export async function rejectConsentRequest(consentChallenge: string): Promise<Response> {
  return adminPut('/oauth2/auth/requests/consent/reject', { consent_challenge: consentChallenge }, {
    error: 'access_denied',
    error_description: 'The user denied the request',
  })
}

export async function acceptLogoutRequest(logoutChallenge: string): Promise<Response> {
  return adminPut('/oauth2/auth/requests/logout/accept', { logout_challenge: logoutChallenge }, {})
}
