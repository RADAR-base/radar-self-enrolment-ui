/**
 * Study enrolment without platform-backend: registers the participant through a
 * Kratos *browser* registration flow run server-side, so Kratos issues the usual
 * session cookie (passed on to the browser) and verification flow.
 */
import { NextResponse } from "next/server"
import { upstreamFetch } from "@radar/shared/util/upstream"
import { getCookieString, setCookiesFromResponse } from "./cookies"
import { setStudyStatus } from "./studyRecords"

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

  const body = await submitRes.json().catch(() => ({}))
  if (submitRes.ok && body?.identity?.id) {
    try {
      await setStudyStatus(body.identity.id, studyId, "enrolled")
    } catch (e) {
      // Registration succeeded; a missing status is recoverable and must not fail enrolment.
      console.error("Failed to record enrolment status:", e instanceof Error ? e.message : "unknown error")
    }
  }
  return NextResponse.json(body, { status: submitRes.status })
}

