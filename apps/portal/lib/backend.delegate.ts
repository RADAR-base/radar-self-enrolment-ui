import { cookies } from "next/headers"
import { upstreamFetch } from "@radar/shared/util/upstream"

const BACKEND_URL = process.env.PLATFORM_BACKEND_URL

async function getCookieString(): Promise<string> {
  return (await cookies()).getAll().map((c) => `${c.name}=${c.value}`).join("; ")
}

export async function backendGet(path: string, params?: URLSearchParams): Promise<Response> {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  const url = new URL(BACKEND_URL + path)
  if (params) url.search = params.toString()
  return upstreamFetch(url, {
    cache: "no-store",
    headers: {
      accept: "application/json",
      Cookie: await getCookieString(),
    },
  })
}

export async function backendPost(
  path: string,
  body: any,
  params?: URLSearchParams,
): Promise<Response> {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  const url = new URL(BACKEND_URL + path)
  if (params) url.search = params.toString()
  return upstreamFetch(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
      Cookie: await getCookieString(),
    },
    body: JSON.stringify(body),
  })
}

export async function backendDelete(path: string): Promise<Response> {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  const url = new URL(BACKEND_URL + path)
  return upstreamFetch(url, {
    method: "DELETE",
    cache: "no-store",
    headers: {
      accept: "application/json",
      Cookie: await getCookieString(),
    },
  })
}

// Session

export async function getSession() {
  return backendGet("/session")
}

export async function getStudyStatus(projectId: string, userId: string) {
  return backendGet(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}/status`,
  )
}

export async function getStudyTasks(projectId: string, userId: string) {
  return backendGet(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}/tasks`,
  )
}

export async function getStudyTask(projectId: string, userId: string, taskId: string) {
  return backendGet(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}/tasks/${encodeURIComponent(taskId)}`,
  )
}

export async function submitStudyTask(projectId: string, userId: string, taskId: string, body: any) {
  return backendPost(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}/tasks/${encodeURIComponent(taskId)}`,
    body,
  )
}

// Convenience methods for common operations

export async function getProjectStatus(projectId: string) {
  return backendGet(`/projects/${encodeURIComponent(projectId)}/status`)
}

export async function createParticipant(projectId: string) {
  return backendPost(`/projects/${encodeURIComponent(projectId)}/participants`, {})
}

export async function deleteParticipant(projectId: string, userId: string) {
  return backendDelete(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}`,
  )
}

export async function joinProject(
  projectId: string,
  body: { email: string; password: string; traits: any },
) {
  return backendPost(`/projects/${encodeURIComponent(projectId)}/join`, body)
}

export async function getParticipantConsent(projectId: string, userId: string) {
  return backendGet(
    `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(userId)}/consent`,
  )
}

/** Token for a first-party client (sep, armt, prmt) for the logged-in user. */
export async function authorize(client: string, scopes: string | null) {
  const params = new URLSearchParams({ client })
  if (scopes) params.set("scopes", scopes)
  return backendPost("/oauth/authorize", null, params)
}

export async function logout() {
  return backendPost("/auth/logout", {})
}
