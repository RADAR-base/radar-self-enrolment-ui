import 'server-only'
/**
 * Accounts, tokens and study records, routed by BACKEND_MODE (see ./mode.ts):
 *  - direct:   ./backend.direct.ts   (auth app internal API -> Ory)
 *  - delegate: ./backend.delegate.ts (platform-backend)
 * Both return the upstream Response with the same body shapes.
 */
import { isDelegateMode } from "./mode"
import * as direct from "./backend.direct"
import * as delegate from "./backend.delegate"

const impl = () => (isDelegateMode() ? delegate : direct)

export async function getSession(): Promise<Response> {
  return impl().getSession()
}

export async function getStudyStatus(projectId: string, userId: string): Promise<Response> {
  return impl().getStudyStatus(projectId, userId)
}

/** All task responses for the participant: { [taskId]: ActiveTaskResponse }. */
export async function getStudyTasks(projectId: string, userId: string): Promise<Response> {
  return impl().getStudyTasks(projectId, userId)
}

export async function getStudyTask(projectId: string, userId: string, taskId: string): Promise<Response> {
  return impl().getStudyTask(projectId, userId, taskId)
}

export async function submitStudyTask(projectId: string, userId: string, taskId: string, body: any): Promise<Response> {
  return impl().submitStudyTask(projectId, userId, taskId, body)
}

export async function getProjectStatus(projectId: string): Promise<Response> {
  return impl().getProjectStatus(projectId)
}

export async function joinProject(
  projectId: string,
  body: { email: string; password: string; traits: any },
): Promise<Response> {
  return impl().joinProject(projectId, body)
}

export async function getParticipantConsent(projectId: string, userId: string): Promise<Response> {
  return impl().getParticipantConsent(projectId, userId)
}

export async function authorize(client: string, scopes: string | null): Promise<Response> {
  return impl().authorize(client, scopes)
}

export async function logout(): Promise<Response> {
  return impl().logout()
}
