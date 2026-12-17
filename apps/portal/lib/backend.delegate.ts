import 'server-only'
/**
 * Delegate mode: platform-backend (PLATFORM_BACKEND_URL). In project 1 platform-backend implements only
 * GET /projects/{id}/status (R55); every other delegate endpoint answers 503 not_available here instead
 * of forwarding (R64). Logout is not here: Kratos sessions always belong to the auth app (R81).
 */
import { NextResponse } from "next/server"
import { fetchProjectStatus } from "@radar/shared/util/projectStatus"

const BACKEND_URL = process.env.PLATFORM_BACKEND_URL

export function notAvailable(): Response {
  return NextResponse.json(
    { error: { type: "not_available", content: { message: "This feature is not available on this server yet." } } },
    { status: 503 },
  )
}

export async function getProjectStatus(projectId: string) {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  return fetchProjectStatus(BACKEND_URL, projectId)
}

export async function getSession() { return notAvailable() }
export async function getStudyStatus(_projectId: string, _userId: string) { return notAvailable() }
export async function getStudyTasks(_projectId: string, _userId: string) { return notAvailable() }
export async function getStudyTask(_projectId: string, _userId: string, _taskId: string) { return notAvailable() }
export async function submitStudyTask(_projectId: string, _userId: string, _taskId: string, _body: any) { return notAvailable() }
export async function joinProject(_projectId: string, _body: { email: string; password: string; traits: any }) { return notAvailable() }
export async function getParticipantConsent(_projectId: string, _userId: string) { return notAvailable() }
export async function authorize(_client: string, _scopes: string | null) { return notAvailable() }
