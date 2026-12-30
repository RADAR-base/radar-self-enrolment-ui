/**
 * Direct mode (no platform-backend): accounts, tokens and study records come from
 * the auth app's internal API, which talks to Ory. Same functions and response
 * shapes as ./backend.delegate.ts.
 *
 * The auth app identifies the user from the forwarded session cookie, so the
 * `userId` arguments (needed by platform-backend's URLs) are not used here.
 */
import { cookies } from "next/headers"
import { setCookies } from "./cookies"
import * as delegate from "./backend.delegate"

const INTERNAL_KEY_HEADER = "x-internal-api-key"

/** Joining a study: the account, which study (traits), and what to store from the enrolment. */
export type JoinBody = {
  email: string
  password: string
  traits: { id: string, name?: string, version?: string }
  consent?: Record<string, unknown>
  additional?: Record<string, unknown>
}

async function authInternal(
  method: "GET" | "POST" | "PUT",
  path: string,
  options: { body?: unknown, params?: URLSearchParams, forwardSetCookie?: boolean } = {},
): Promise<Response> {
  const base = process.env.AUTH_INTERNAL_URL
  const key = process.env.INTERNAL_API_KEY
  if (!base || !key) {
    console.error("AUTH_INTERNAL_URL and INTERNAL_API_KEY must be set for BACKEND_MODE=direct")
    return new Response(null, { status: 503 })
  }
  const url = new URL(`${base}/api/internal${path}`)
  if (options.params) url.search = options.params.toString()
  const headers: Record<string, string> = {
    accept: "application/json",
    [INTERNAL_KEY_HEADER]: key,
    Cookie: (await cookies()).getAll().map((c) => `${c.name}=${c.value}`).join("; "),
  }
  if (options.body !== undefined) headers["Content-Type"] = "application/json"
  const res = await fetch(url, {
    method,
    cache: "no-store",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  // Session changes (login on enrolment, logout) must reach the browser.
  if (options.forwardSetCookie) await setCookies(res)
  return res
}

const studyPath = (projectId: string, rest = "") => `/study/${encodeURIComponent(projectId)}${rest}`

export async function getSession() {
  return authInternal("GET", "/session")
}

export async function getStudyStatus(projectId: string, _userId: string) {
  return authInternal("GET", studyPath(projectId, "/status"))
}

/** All task responses: { [taskId]: ActiveTaskResponse }. */
export async function getStudyTasks(projectId: string, _userId: string) {
  return authInternal("GET", studyPath(projectId, "/tasks"))
}

export async function getStudyTask(projectId: string, _userId: string, taskId: string) {
  return authInternal("GET", studyPath(projectId, `/tasks/${encodeURIComponent(taskId)}`))
}

export async function submitStudyTask(projectId: string, _userId: string, taskId: string, body: any) {
  return authInternal("PUT", studyPath(projectId, `/tasks/${encodeURIComponent(taskId)}`), { body })
}

/** Uses platform-backend when configured; otherwise every study accepts enrolment. */
export async function getProjectStatus(projectId: string) {
  if (process.env.PLATFORM_BACKEND_URL) {
    return delegate.getProjectStatus(projectId)
  }
  return Response.json({ projectName: projectId, acceptingEnrolment: true, tags: [] })
}

export async function joinProject(
  projectId: string,
  body: JoinBody,
) {
  return authInternal("POST", studyPath(projectId, "/join"), { body, forwardSetCookie: true })
}

export async function getParticipantConsent(projectId: string, _userId: string) {
  return authInternal("GET", studyPath(projectId, "/consent"))
}

/** Token for a first-party client (sep, armt, prmt) for the logged-in user. */
export async function authorize(client: string, scopes: string | null) {
  const params = new URLSearchParams({ client })
  if (scopes) params.set("scopes", scopes)
  return authInternal("POST", "/oauth/authorize", { params })
}

export async function logout() {
  return authInternal("POST", "/logout", { forwardSetCookie: true })
}
