/**
 * Study enrolment without platform-backend: registers the participant through a
 * Kratos *browser* registration flow run server-side, so Kratos issues the usual
 * session cookie (passed on to the browser) and verification flow.
 */
import { NextResponse } from "next/server"
import { getCookieString, setCookiesFromResponse } from "./cookies"
import { setStudyStatus } from "./studyRecords"
import { waitForSubject, type SubjectIdentity } from "./subjectSetup"

export interface JoinRequest {
  email: string
  password: string
  /** Study traits from the portal, including id, name and version of the study. */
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

  const jar = new FlowCookies(await getCookieString())

  const flowRes = await fetch(`${kratosUrl}/self-service/registration/browser`, {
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

  const submitRes = await fetch(`${kratosUrl}/self-service/registration?flow=${encodeURIComponent(flow.id)}`, {
    method: "POST",
    cache: "no-store",
    headers: { accept: "application/json", "Content-Type": "application/json", Cookie: jar.header() },
    body: JSON.stringify({
      method: "password",
      password: request.password,
      csrf_token: csrfToken,
      traits: {
        email: request.email,
        projects: [{ ...request.traits, id: studyId, userId }],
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
      console.error("Failed to record enrolment status:", e)
    }
    // Whether Management Portal has set up the participant, so they can connect the study apps
    body.accountReady = await waitForSubject(body.identity.id, {
      getIdentity,
      sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    })
    if (!body.accountReady) {
      console.error(`Management Portal has not set up identity ${body.identity.id} after joining study ${studyId}`)
    }
  }
  return NextResponse.json(body, { status: submitRes.status })
}

/** Reads the identity through the Kratos admin API; null when it can't. */
async function getIdentity(id: string): Promise<SubjectIdentity | null> {
  const kratosAdminUrl = process.env.KRATOS_ADMIN_URL
  if (!kratosAdminUrl) return null
  try {
    const res = await fetch(`${kratosAdminUrl}/identities/${encodeURIComponent(id)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    return res.ok ? await res.json() : null
  } catch {
    return null
  }
}
