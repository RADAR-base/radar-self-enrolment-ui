"use server"
/**
 * Accounts and tokens always go to the auth app (./backend.direct.ts, its internal API -> Ory).
 * Study records are routed by BACKEND_MODE (see ./mode.ts):
 *  - direct:   ./backend.direct.ts   (auth app internal API -> Ory)
 *  - delegate: ./backend.delegate.ts (platform-backend)
 * Both return the upstream Response with the same body shapes.
 */
import { isDelegateMode } from "./mode"
import * as direct from "./backend.direct"
import type { JoinBody } from "./backend.direct"
import * as delegate from "./backend.delegate"

const records = () => (isDelegateMode() ? delegate : direct)

// --- Identity: always the auth app --------------------------------------------

export async function getSession(): Promise<Response> {
  return direct.getSession()
}

export async function joinProject(
  projectId: string,
  body: JoinBody,
): Promise<Response> {
  return direct.joinProject(projectId, body)
}

export async function authorize(client: string, scopes: string | null): Promise<Response> {
  return direct.authorize(client, scopes)
}

export async function logout(): Promise<Response> {
  return direct.logout()
}

// --- Study records: by BACKEND_MODE -------------------------------------------

export async function getStudyStatus(projectId: string, userId: string): Promise<Response> {
  return records().getStudyStatus(projectId, userId)
}

/** All task responses for the participant: { [taskId]: ActiveTaskResponse }. */
export async function getStudyTasks(projectId: string, userId: string): Promise<Response> {
  return records().getStudyTasks(projectId, userId)
}

export async function getStudyTask(projectId: string, userId: string, taskId: string): Promise<Response> {
  return records().getStudyTask(projectId, userId, taskId)
}

export async function submitStudyTask(projectId: string, userId: string, taskId: string, body: any): Promise<Response> {
  return records().submitStudyTask(projectId, userId, taskId, body)
}

export async function getProjectStatus(projectId: string): Promise<Response> {
  return records().getProjectStatus(projectId)
}

export async function getParticipantConsent(projectId: string, userId: string): Promise<Response> {
  return records().getParticipantConsent(projectId, userId)
}
