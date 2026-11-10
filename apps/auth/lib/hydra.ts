"use server"

const HYDRA_ADMIN_URL = process.env.HYDRA_ADMIN_URL

// Consent
export async function getConsentRequest(consentChallenge: string) {
  const url = new URL(HYDRA_ADMIN_URL + "/oauth2/auth/requests/consent")
  url.search = new URLSearchParams([["consent_challenge", consentChallenge]]).toString()
  return fetch(url, {
    cache: "no-store",
    headers: { accept: "application/json" },
  })
}

export async function acceptConsentRequest(
  consentChallenge: string,
  body: {
    grant_scope: string[]
    grant_access_token_audience?: string[]
    session: any
    remember?: boolean
    remember_for?: number
  },
) {
  const url = new URL(HYDRA_ADMIN_URL + "/oauth2/auth/requests/consent/accept")
  url.search = new URLSearchParams([["consent_challenge", consentChallenge]]).toString()
  const res = await fetch(url, {
    method: "PUT",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  })
  return res.json()
}

export async function rejectConsentRequest(consentChallenge: string) {
  const url = new URL(HYDRA_ADMIN_URL + "/oauth2/auth/requests/consent/reject")
  url.search = new URLSearchParams([["consent_challenge", consentChallenge]]).toString()
  return fetch(url, {
    method: "PUT",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ error: "request_denied" }),
  })
}

// Login accept
export async function acceptLoginRequest(
  loginChallenge: string,
  subject: string,
  remember?: boolean,
) {
  const url = new URL(HYDRA_ADMIN_URL + "/oauth2/auth/requests/login/accept")
  url.search = new URLSearchParams([["login_challenge", loginChallenge]]).toString()
  const res = await fetch(url, {
    method: "PUT",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ subject, remember }),
  })
  return res.json()
}
