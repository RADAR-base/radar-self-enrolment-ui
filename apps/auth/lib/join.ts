/**
 * Study enrolment without platform-backend: registers the participant through a
 * Kratos *browser* registration flow run server-side, so Kratos issues the usual
 * session cookie (passed on to the browser) and verification flow.
 */
import { NextResponse } from "next/server"
import { unavailable, upstreamFetch } from "@radar/shared/util/upstream"
import { enrolmentOpenWithoutStatus, fetchProjectStatus } from "@radar/shared/util/projectStatus"
import { getCookieString, setCookiesFromResponse } from "./cookies"
import { recordEnrolment } from "./studyRecords"

export interface JoinRequest {
  email: string
  password: string
  /**
   * Study traits from the portal (protocol-declared answers plus the study's name and version).
   * The study id and study user id are always set here, never by the caller.
   */
  traits: { id: string, [key: string]: unknown }
}

/** Cookies sent to Kratos: the browser's, plus any Kratos sets during the flow. */
class FlowCookies {
  private jar = new Map<string, string>()
  constructor(browserCookies: string) {
    for (const pair of browserCookies.split(";")) {
      const eq = pair.indexOf("=")
      if (eq > 0) this.jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim())
    }
  }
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

/**
 * The same enrolment gate as the portal's public join (R82), so a holder of the internal key cannot
 * join a closed study. Without PLATFORM_BACKEND_URL enrolment is closed (503) unless
 * ALLOW_ENROLMENT_WITHOUT_STATUS is exactly `true`, as in the portal.
 */
async function enrolmentRefused(studyId: string): Promise<Response | null> {
  const backend = process.env.PLATFORM_BACKEND_URL
  if (!backend) return enrolmentOpenWithoutStatus() ? null : unavailable()
  const res = await fetchProjectStatus(backend, studyId)
  if (res.status === 503) return unavailable()
  if (!res.ok) return NextResponse.json({ error: "No such project" }, { status: 404 })
  const status = await res.json().catch(() => null)
  return status?.acceptingEnrolment === true
    ? null
    : NextResponse.json({ error: "Enrolment is closed for this study" }, { status: 403 })
}

/**
 * Kratos persists the identity before its after-registration web hook (ManagementPortal) runs, so an
 * MP outage leaves an identity that blocks a retry with the same email (R79). Delete it, but only if it
 * is the one this join created: its study userId is the fresh UUID generated here. Ids only in logs.
 */
async function deleteHalfRegistered(email: string, userId: string): Promise<void> {
  const admin = process.env.KRATOS_ADMIN_URL
  if (!admin) return
  const lookup = await upstreamFetch(`${admin}/identities?${new URLSearchParams({ credentials_identifier: email })}`, {
    cache: "no-store", headers: { accept: "application/json" },
  })
  const found: any[] = lookup.ok ? await lookup.json().catch(() => []) : []
  for (const identity of Array.isArray(found) ? found : []) {
    if (identity?.traits?.projects?.[0]?.userId !== userId) continue
    const del = await upstreamFetch(`${admin}/identities/${encodeURIComponent(identity.id)}`, { method: "DELETE", cache: "no-store" })
    if (!del.ok && del.status !== 404) console.error("Join: could not delete half-registered identity", String(identity.id), del.status)
  }
  if (!lookup.ok) console.error("Join: could not look up half-registered identity:", lookup.status)
}

export async function joinStudy(studyId: string, request: JoinRequest): Promise<Response> {
  const kratosUrl = process.env.KRATOS_URL
  if (!kratosUrl) throw new Error("KRATOS_URL is not configured")
  if (!request?.email || !request?.password) {
    return NextResponse.json({ error: "email and password are required" }, { status: 400 })
  }

  const traits = request.traits
  if (traits == null || typeof traits !== "object" || "projects" in traits || "userId" in traits) {
    return NextResponse.json({ error: "Study traits must not set projects or userId" }, { status: 400 })
  }

  const refused = await enrolmentRefused(studyId)
  if (refused) return refused

  const jar = new FlowCookies(await getCookieString())

  const flowRes = await upstreamFetch(`${kratosUrl}/self-service/registration/browser`, {
    cache: "no-store",
    headers: { accept: "application/json", Cookie: jar.header() },
  })
  jar.store(flowRes)
  if (!flowRes.ok) {
    return NextResponse.json(await flowRes.json().catch(() => ({})), { status: flowRes.status })
  }
  const flow = await flowRes.json()
  const csrfToken = flow?.ui?.nodes?.find((n: any) => n?.attributes?.name === "csrf_token")?.attributes?.value

  // Study user ID for this participant; with platform-backend the backend allocates it.
  const userId = crypto.randomUUID()

  const submitRes = await upstreamFetch(`${kratosUrl}/self-service/registration?flow=${encodeURIComponent(flow.id)}`, {
    method: "POST",
    cache: "no-store",
    headers: { accept: "application/json", "Content-Type": "application/json", Cookie: jar.header() },
    body: JSON.stringify({
      method: "password",
      password: request.password,
      csrf_token: csrfToken,
      traits: {
        email: request.email,
        projects: [{ ...traits, id: studyId, userId }],
      },
    }),
  })
  // Kratos' session (and CSRF) cookies go back to the browser via this response.
  await setCookiesFromResponse(flowRes)
  await setCookiesFromResponse(submitRes)

  if (submitRes.status === 503) {
    await deleteHalfRegistered(request.email, userId)
    return unavailable()
  }

  const body = await submitRes.json().catch(() => ({}))
  if (submitRes.ok && body?.identity?.id) {
    try {
      await recordEnrolment(body.identity.id, studyId, (traits as { consent?: unknown }).consent)
    } catch (e) {
      // Registration succeeded; a missing status is recoverable and must not fail enrolment.
      console.error("Failed to record enrolment status:", e instanceof Error ? e.message : "unknown error")
    }
  }
  return NextResponse.json(body, { status: submitRes.status })
}

