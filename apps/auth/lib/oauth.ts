/**
 * Hydra login/consent handling and first-party token issuance.
 *
 * Hydra's token hook builds every token's claims (buildClaims, ./claims); consent only
 * stores which Kratos identity a token is for (./consentRules). Permissions come from
 * Kratos metadata for now; Keto (./keto) replaces that behind buildClaims.
 */
import { NextRequest, NextResponse } from "next/server"
import { whoAmI } from "./kratos"
import {
  acceptConsentRequest,
  acceptLoginRequest,
  getConsentRequest,
  rejectConsentRequest,
} from "./hydra"
import { buildClaims, ClaimsError } from "./claims"
import { consentSession, grantableScopes, oauthSubject as subjectOf, type OAuthIdentity } from "./consentRules"

// --- Session helpers --------------------------------------------------------

type OrySession = {
  identity: OAuthIdentity
}

export async function currentSession(): Promise<OrySession | null> {
  try {
    const resp = await whoAmI()
    if (resp.status !== 200) return null
    return await resp.json() as OrySession
  } catch {
    return null
  }
}

const oauthSubject = (session: OrySession) => subjectOf(session.identity)

/** The session to store with a consent; throws ClaimsError for accounts that get no token. */
const sessionFor = (session: OrySession, scopes: string[]) =>
  consentSession(session.identity, () => buildClaims(session.identity, { scopes }))

const noSession = () => NextResponse.json(
  { error: { type: "authentication", content: { message: "No user session" } } },
  { status: 403 },
)

/**
 * No session at all, or a participant Management Portal hasn't set up yet (no login in
 * metadata_public), so there is no subject to issue tokens for.
 */
const noSubject = (session: OrySession | null) => session?.identity?.schema_id === "subject"
  ? NextResponse.json(
    { error: { type: "account_not_ready", content: { message: "Your account is still being set up. Try again in a few minutes, or contact the study team if this keeps happening." } } },
    { status: 403 },
  )
  : noSession()

const claimsRefused = () => NextResponse.json(
  { error: { type: "session", content: { message: "User session could not be converted into token, may not have required role" } } },
  { status: 403 },
)

// --- Login & consent (Hydra login/consent app) -------------------------------

export async function handleLoginAccept(request: NextRequest): Promise<Response> {
  const loginChallenge = request.nextUrl.searchParams.get("login_challenge")
  if (!loginChallenge) {
    return NextResponse.json({ error: "No login_challenge param provided" }, { status: 400 })
  }
  const session = await currentSession()
  const subject = session && oauthSubject(session)
  if (!subject) return noSubject(session)

  let remember = false
  try {
    remember = Boolean((await request.json())?.remember)
  } catch { /* no body: do not remember */ }

  const resp = await acceptLoginRequest(loginChallenge, subject, remember)
  return NextResponse.json(await resp.json(), { status: resp.status })
}

export async function handleConsentGet(request: NextRequest): Promise<Response> {
  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent challenge provided" }, { status: 400 })
  }
  if (!(await currentSession())) return noSession()
  const resp = await getConsentRequest(consentChallenge)
  return NextResponse.json(await resp.json(), { status: resp.status })
}

export async function handleConsentPost(request: NextRequest): Promise<Response> {
  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent_challenge param provided" }, { status: 400 })
  }
  const session = await currentSession()
  if (!session) return noSession()

  const { consentAction, grantScope, remember } = await request.json()
  if (!consentAction) {
    return NextResponse.json({ error: "Missing consentAction" }, { status: 400 })
  }

  if (consentAction !== "accept") {
    const resp = await rejectConsentRequest(consentChallenge)
    return NextResponse.json(await resp.json(), { status: resp.status })
  }

  const consentResp = await getConsentRequest(consentChallenge)
  if (!consentResp.ok) {
    return NextResponse.json({ error: "Unknown consent challenge" }, { status: consentResp.status })
  }
  const consent = await consentResp.json()

  // Hydra logged in consent.subject; the browser's session may have changed since (another
  // account signed in, in another tab). Never attach one account's identity to another's token.
  if (!consent.subject || consent.subject !== oauthSubject(session)) {
    return NextResponse.json(
      { error: { type: "session", content: { message: "You're signed in with a different account than the one this app asked for. Go back to the app and sign in again." } } },
      { status: 403 },
    )
  }

  const scopes = grantableScopes(consent.requested_scope, grantScope)
  let claims
  try {
    claims = sessionFor(session, scopes)
  } catch (e) {
    if (e instanceof ClaimsError) return claimsRefused()
    throw e
  }

  const resp = await acceptConsentRequest(consentChallenge, {
    grant_scope: scopes,
    grant_access_token_audience: consent.requested_access_token_audience,
    session: claims,
    remember: Boolean(remember),
    remember_for: 3600,
  })
  return NextResponse.json(await resp.json(), { status: resp.status })
}

// --- First-party token issuance (server-side authorization-code flow) ---------

type ClientKey = "sep" | "armt" | "prmt"

interface ClientConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
  audience: string[]
  defaultScopes: string[]
}

const ARMT_CLIENT_ID = process.env.ARMT_CLIENT_ID ?? "aRMT"
const DEFAULT_SCOPES = ["SOURCETYPE.READ", "PROJECT.READ", "SUBJECT.READ", "SUBJECT.UPDATE", "SUBJECT.CREATE"]

// Audiences are those origin/dev's browser flow requested for each client.
function clientConfig(key: ClientKey): ClientConfig {
  switch (key) {
    case "sep":
      return {
        clientId: process.env.SEP_CLIENT_ID ?? "SEP",
        clientSecret: process.env.SEP_CLIENT_SECRET ?? "",
        redirectUri: process.env.NEXT_PUBLIC_SEP_REDIRECT_URI ?? "",
        audience: ["res_restAuthorizer"],
        defaultScopes: DEFAULT_SCOPES,
      }
    case "armt":
      return {
        clientId: ARMT_CLIENT_ID,
        clientSecret: process.env.ARMT_CLIENT_SECRET ?? "",
        redirectUri: process.env.NEXT_PUBLIC_ARMT_REDIRECT_URI ?? "",
        audience: ["res_ManagementPortal", "res_gateway", "res_AppServer"],
        defaultScopes: DEFAULT_SCOPES,
      }
    case "prmt":
      return {
        clientId: process.env.PRMT_CLIENT_ID ?? "pRMT",
        clientSecret: process.env.PRMT_CLIENT_SECRET ?? "",
        redirectUri: process.env.NEXT_PUBLIC_PRMT_REDIRECT_URI ?? "",
        audience: ["res_ManagementPortal", "res_gateway", "res_appconfig"],
        defaultScopes: DEFAULT_SCOPES,
      }
  }
}

export function isClientKey(value: string): value is ClientKey {
  return value === "sep" || value === "armt" || value === "prmt"
}

class AuthorizeError extends Error {}

/**
 * Hydra redirects to its public (external) URL. Follow those through the internal
 * URL instead, and refuse anything that is not Hydra (no open fetches).
 */
function toInternalHydraUrl(location: string): URL {
  const internal = process.env.HYDRA_PUBLIC_URL
  const external = process.env.NEXT_PUBLIC_HYDRA_PUBLIC_URL
  if (!internal) throw new AuthorizeError("HYDRA_PUBLIC_URL is not configured")
  const strip = (u: string) => u.replace(/\/+$/, "")
  if (external && location.startsWith(strip(external) + "/")) {
    return new URL(strip(internal) + location.slice(strip(external).length))
  }
  if (location.startsWith(strip(internal) + "/")) {
    return new URL(location)
  }
  throw new AuthorizeError(`Refusing to follow a redirect outside Hydra: ${new URL(location).origin}`)
}

/** Minimal cookie jar for Hydra's CSRF cookies across the redirect chain. */
class CookieJar {
  private jar = new Map<string, string>()
  store(res: Response) {
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";")
      const eq = pair.indexOf("=")
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }
  header(): string {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ")
  }
}

/** Fetches a Hydra public URL without following the redirect; returns its Location. */
async function hydraRedirect(url: URL, jar: CookieJar): Promise<URL> {
  const res = await fetch(url, {
    redirect: "manual",
    cache: "no-store",
    headers: { Cookie: jar.header() },
  })
  jar.store(res)
  const location = res.headers.get("location")
  if (res.status < 300 || res.status >= 400 || !location) {
    throw new AuthorizeError(`Expected a redirect from Hydra, got ${res.status}`)
  }
  const target = new URL(location, url)
  const error = target.searchParams.get("error")
  if (error) {
    throw new AuthorizeError(`Hydra returned ${error}: ${target.searchParams.get("error_description") ?? ""}`)
  }
  return target
}

async function exchangeCode(client: ClientConfig, code: string): Promise<any> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: client.redirectUri,
  })
  const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded" }
  // aRMT is a public client; the others authenticate with their secret (as in origin/dev).
  if (client.clientId === ARMT_CLIENT_ID) {
    body.append("client_id", client.clientId)
  } else {
    headers["Authorization"] = `Basic ${Buffer.from(`${client.clientId}:${client.clientSecret}`).toString("base64")}`
  }
  const res = await fetch(`${process.env.HYDRA_PUBLIC_URL}/oauth2/token`, {
    method: "POST",
    cache: "no-store",
    headers,
    body,
  })
  if (!res.ok) {
    throw new AuthorizeError(`Token exchange failed: ${res.status} ${await res.text()}`)
  }
  return res.json()
}

/**
 * Issues a token for the logged-in user without a browser round trip:
 * authorize -> accept login -> accept consent (with claims) -> exchange code.
 * The code, challenges and Hydra's cookies never leave the server.
 * Returns the token response JSON (the caller decides what the browser sees).
 */
export async function authorizeForCurrentUser(key: ClientKey, requestedScopes: string | null): Promise<Response> {
  const client = clientConfig(key)
  const scopes = requestedScopes
    ? requestedScopes.split(",").map((s) => s.trim()).filter((s) => /^[A-Za-z0-9._:-]+$/.test(s))
    : client.defaultScopes

  const session = await currentSession()
  const subject = session && oauthSubject(session)
  if (!session || !subject) return noSubject(session)

  let claims
  try {
    claims = sessionFor(session, scopes)
  } catch (e) {
    if (e instanceof ClaimsError) return claimsRefused()
    throw e
  }

  try {
    const jar = new CookieJar()
    const state = crypto.randomUUID()

    const authUrl = new URL(`${process.env.HYDRA_PUBLIC_URL}/oauth2/auth`)
    authUrl.search = new URLSearchParams({
      client_id: client.clientId,
      response_type: "code",
      audience: client.audience.join(" "),
      scope: scopes.join(" "),
      redirect_uri: client.redirectUri,
      state,
    }).toString()

    const toLogin = await hydraRedirect(authUrl, jar)
    const loginChallenge = toLogin.searchParams.get("login_challenge")
    if (!loginChallenge) throw new AuthorizeError("Hydra did not issue a login challenge")

    const loginResp = await acceptLoginRequest(loginChallenge, subject, false)
    if (!loginResp.ok) throw new AuthorizeError(`Login accept failed: ${loginResp.status}`)
    const afterLogin = toInternalHydraUrl((await loginResp.json()).redirect_to)

    const toConsent = await hydraRedirect(afterLogin, jar)
    const consentChallenge = toConsent.searchParams.get("consent_challenge")
    if (!consentChallenge) throw new AuthorizeError("Hydra did not issue a consent challenge")

    const consentReq = await getConsentRequest(consentChallenge)
    if (!consentReq.ok) throw new AuthorizeError(`Consent lookup failed: ${consentReq.status}`)
    const consent = await consentReq.json()

    const consentResp = await acceptConsentRequest(consentChallenge, {
      grant_scope: scopes,
      grant_access_token_audience: consent.requested_access_token_audience,
      session: claims,
      remember: false,
    })
    if (!consentResp.ok) throw new AuthorizeError(`Consent accept failed: ${consentResp.status}`)
    const afterConsent = toInternalHydraUrl((await consentResp.json()).redirect_to)

    const toClient = await hydraRedirect(afterConsent, jar)
    if (toClient.searchParams.get("state") !== state) {
      throw new AuthorizeError("OAuth state mismatch")
    }
    const code = toClient.searchParams.get("code")
    if (!code) throw new AuthorizeError("Hydra did not issue an authorization code")

    return NextResponse.json(await exchangeCode(client, code))
  } catch (e) {
    console.error("OAuth authorize failed:", e instanceof Error ? e.message : e)
    return NextResponse.json({ error: "Authorization failed" }, { status: 502 })
  }
}
