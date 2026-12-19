/**
 * Hydra login/consent handling and first-party token issuance.
 *
 * Claims come from buildClaims (./claims), the same builder the token hook uses,
 * so tokens look the same with or without the hook. Its permission source is
 * Kratos metadata.
 */
import { NextRequest, NextResponse } from "next/server"
import { unavailable, upstreamFetch } from "@radar/shared/util/upstream"
import {
  acceptConsentRequest,
  acceptLoginRequest,
  getConsentRequest,
  getLoginRequest,
  rejectConsentRequest,
} from "./hydra"
import { buildClaims, ClaimsError } from "./claims"
import { currentSession, KratosIdentity } from "./internal"
import { participantSubject } from "./participant"

// --- Session helpers --------------------------------------------------------

const notEnrolled = () => NextResponse.json(
  { error: { type: "not_enrolled", content: { message: "Your account is not linked to this study yet. Please contact the study team." } } },
  { status: 403 },
)

/**
 * The session's identity and Hydra subject (participants: metadata_public.mp_login, see
 * ./participant), or the response refusing it: 403 no session, 403 not_enrolled, 503 Kratos down.
 */
async function sessionSubject(): Promise<{ identity: KratosIdentity, subject: string, aal: string, methods: string[] } | Response> {
  const session = await currentSession()
  if (session instanceof Response) return session
  const subject = participantSubject(session.identity)
  return subject ? { ...session, subject } : notEnrolled()
}

const aal2Required = () => NextResponse.json(
  { error: { type: "aal2_required", content: { message: "This app needs you to sign in with your authenticator app as well as your password." } } },
  { status: 403 },
)

const anotherUsersConsent = () => NextResponse.json(
  { error: { type: "authentication", content: { message: "This consent request belongs to another user" } } },
  { status: 403 },
)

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
  const session = await sessionSubject()
  if (session instanceof Response) return session

  let remember = false
  try {
    remember = Boolean((await request.json())?.remember)
  } catch { /* no body: do not remember */ }

  // A client may ask for a second factor with acr_values=aal2 (OIDC); a one-factor session is sent back to add it.
  const loginResp = await getLoginRequest(loginChallenge)
  if (!loginResp.ok) {
    return loginResp.status === 503
      ? unavailable()
      : NextResponse.json({ error: "Unknown login challenge" }, { status: loginResp.status })
  }
  const loginRequest = await loginResp.json()
  const acrValues: unknown[] = Array.isArray(loginRequest?.oidc_context?.acr_values) ? loginRequest.oidc_context.acr_values : []
  if (acrValues.includes("aal2") && session.aal !== "aal2") return aal2Required()

  const resp = await acceptLoginRequest(loginChallenge, session.subject, remember, { acr: session.aal, amr: session.methods })
  return NextResponse.json(await resp.json(), { status: resp.status })
}

export async function handleConsentGet(request: NextRequest): Promise<Response> {
  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent challenge provided" }, { status: 400 })
  }
  // Only the user the consent request was issued to may read it (R66): it names the subject and client.
  const session = await sessionSubject()
  if (session instanceof Response) return session
  const resp = await getConsentRequest(consentChallenge)
  if (resp.status === 503) return unavailable()
  const consent = await resp.json().catch(() => ({}))
  if (resp.ok && consent?.subject !== session.subject) return anotherUsersConsent()
  return NextResponse.json(consent, { status: resp.status })
}

export async function handleConsentPost(request: NextRequest): Promise<Response> {
  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent_challenge param provided" }, { status: 400 })
  }
  const session = await sessionSubject()
  if (session instanceof Response) return session

  const { consentAction, grantScope, remember } = await request.json()
  if (!consentAction) {
    return NextResponse.json({ error: "Missing consentAction" }, { status: 400 })
  }

  const consentResp = await getConsentRequest(consentChallenge)
  if (!consentResp.ok) {
    return consentResp.status === 503
      ? unavailable()
      : NextResponse.json({ error: "Unknown consent challenge" }, { status: consentResp.status })
  }
  const consent = await consentResp.json()
  // Only the user the consent request was issued to may answer it.
  if (consent.subject !== session.subject) {
    return anotherUsersConsent()
  }

  if (consentAction !== "accept") {
    const resp = await rejectConsentRequest(consentChallenge)
    return NextResponse.json(await resp.json(), { status: resp.status })
  }

  // Never grant more than the client asked for.
  const requested: unknown[] = Array.isArray(consent.requested_scope) ? consent.requested_scope : []
  const scopes = (Array.isArray(grantScope) ? grantScope : []).filter((s: unknown) => requested.includes(s))

  let claims
  try {
    claims = buildClaims(session.identity, { scopes })
  } catch (e) {
    if (e instanceof ClaimsError) return claimsRefused()
    throw e
  }
  // How strongly this sign-in was proven, for resource servers that require a second factor (aal2).
  claims.access_token.aal = session.aal
  claims.id_token.aal = session.aal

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

class AuthorizeError extends Error {
  /** 503 when Hydra was unreachable or unavailable, else 502. */
  constructor(message: string, readonly status = 502) { super(message) }
}

/** Throws unless the Hydra response is ok; a 503 (unreachable or timed out) stays a 503. */
function expectOk(res: Response, what: string): void {
  if (!res.ok) throw new AuthorizeError(`${what} failed: ${res.status}`, res.status === 503 ? 503 : 502)
}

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
  const res = await upstreamFetch(url, {
    redirect: "manual",
    cache: "no-store",
    headers: { Cookie: jar.header() },
  })
  jar.store(res)
  const location = res.headers.get("location")
  if (res.status < 300 || res.status >= 400 || !location) {
    throw new AuthorizeError(`Expected a redirect from Hydra, got ${res.status}`, res.status === 503 ? 503 : 502)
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
  const res = await upstreamFetch(`${process.env.HYDRA_PUBLIC_URL}/oauth2/token`, {
    method: "POST",
    cache: "no-store",
    headers,
    body,
  })
  expectOk(res, "Token exchange")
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

  const session = await sessionSubject()
  if (session instanceof Response) return session
  const subject = session.subject

  let claims
  try {
    claims = buildClaims(session.identity, { scopes })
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
    expectOk(loginResp, "Login accept")
    const afterLogin = toInternalHydraUrl((await loginResp.json()).redirect_to)

    const toConsent = await hydraRedirect(afterLogin, jar)
    const consentChallenge = toConsent.searchParams.get("consent_challenge")
    if (!consentChallenge) throw new AuthorizeError("Hydra did not issue a consent challenge")

    const consentReq = await getConsentRequest(consentChallenge)
    expectOk(consentReq, "Consent lookup")
    const consent = await consentReq.json()

    const consentResp = await acceptConsentRequest(consentChallenge, {
      grant_scope: scopes,
      grant_access_token_audience: consent.requested_access_token_audience,
      session: claims,
      remember: false,
    })
    expectOk(consentResp, "Consent accept")
    const afterConsent = toInternalHydraUrl((await consentResp.json()).redirect_to)

    const toClient = await hydraRedirect(afterConsent, jar)
    if (toClient.searchParams.get("state") !== state) {
      throw new AuthorizeError("OAuth state mismatch")
    }
    const code = toClient.searchParams.get("code")
    if (!code) throw new AuthorizeError("Hydra did not issue an authorization code")

    return NextResponse.json(await exchangeCode(client, code))
  } catch (e) {
    console.error("OAuth authorize failed:", e instanceof Error ? e.message : "unknown error")
    if (e instanceof AuthorizeError && e.status === 503) return unavailable()
    return NextResponse.json({ error: "Authorization failed" }, { status: 502 })
  }
}
