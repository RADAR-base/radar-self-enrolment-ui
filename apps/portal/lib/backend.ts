"use server"
/**
 * Accounts, tokens and study records go to the auth app (./backend.direct.ts, its internal
 * API -> Ory), in every mode. BACKEND_MODE (see ./mode.ts) only decides where a completed
 * questionnaire's answers go:
 *  - direct:   stored with the participant's study record in the auth app
 *  - delegate: to platform-backend (./backend.delegate.ts), which sends them to Kafka through
 *              radar-gateway; the auth app then only records that the task is done
 */
import { isDelegateMode } from "./mode"
import * as direct from "./backend.direct"
import * as delegate from "./backend.delegate"
import type { JoinBody } from "./backend.direct"
import { toQuestionnaireResponse } from "./study/tasks/questionnaireResponse"

// --- Identity ------------------------------------------------------------------

export async function getSession(): Promise<Response> {
  return direct.getSession()
}

export async function joinProject(projectId: string, body: JoinBody): Promise<Response> {
  return direct.joinProject(projectId, body)
}

export async function authorize(client: string, scopes: string | null): Promise<Response> {
  return direct.authorize(client, scopes)
}

export async function logout(): Promise<Response> {
  return direct.logout()
}

// --- Study records -------------------------------------------------------------

export async function getStudyStatus(projectId: string, userId: string): Promise<Response> {
  return direct.getStudyStatus(projectId, userId)
}

/** All stored tasks for the participant: { [taskId]: full response | { completedAt } }. */
export async function getStudyTasks(projectId: string, userId: string): Promise<Response> {
  return direct.getStudyTasks(projectId, userId)
}

export async function getStudyTask(projectId: string, userId: string, taskId: string): Promise<Response> {
  return direct.getStudyTask(projectId, userId, taskId)
}

/** Stores a task as given (e.g. device connections, which the portal reads back). */
export async function submitStudyTask(projectId: string, userId: string, taskId: string, body: any): Promise<Response> {
  return direct.submitStudyTask(projectId, userId, taskId, body)
}

/** Whether the study accepts enrolment: platform-backend when configured, otherwise open. */
export async function getProjectStatus(projectId: string): Promise<Response> {
  return direct.getProjectStatus(projectId)
}

export async function getParticipantConsent(projectId: string, userId: string): Promise<Response> {
  return direct.getParticipantConsent(projectId, userId)
}

// --- Completed questionnaires --------------------------------------------------

// Scopes the participant's token needs for platform-backend and radar-gateway to accept data
const DATA_SCOPES = "MEASUREMENT.CREATE,SUBJECT.READ,PROJECT.READ"
const MARKER_ATTEMPTS = 3

const failure = (status: number, message: string) =>
  Response.json({ error: { type: "server", content: { message } } }, { status })

/**
 * Saves a completed questionnaire. In delegate mode its answers go to platform-backend first;
 * only then does the auth app record the task as done, so a task never shows as done without
 * its data. If that record fails the answers are still safe, so it reports success.
 */
export async function submitCompletedQuestionnaire(params: {
  projectId: string
  userId: string
  mpLogin: string | undefined
  taskId: string
  task: { name: string, version?: string, time: number, answers: { [id: string]: unknown } }
  version: string
}): Promise<Response> {
  const { projectId, userId, mpLogin, taskId, task, version } = params
  if (!isDelegateMode()) return direct.submitStudyTask(projectId, userId, taskId, task)

  if (!mpLogin) {
    return Response.json(
      { error: { type: "account_not_ready", content: { message: "Your account is still being set up. Try again in a few minutes, or contact the study team if this keeps happening." } } },
      { status: 403 },
    )
  }
  const body = toQuestionnaireResponse(task, version)
  if (!body) {
    return Response.json({ error: { type: "validation", content: { message: "Please answer at least one question" } } }, { status: 400 })
  }

  // The participant's own token, with the audience and scopes radar-gateway needs (aRMT client)
  const tokenResponse = await direct.authorize("armt", DATA_SCOPES)
  if (!tokenResponse.ok) {
    console.error(`Could not get a data token for ${mpLogin}: ${tokenResponse.status}`)
    return failure(502, "Your answers couldn't be sent. Please try again.")
  }
  const token = (await tokenResponse.json())?.access_token
  const sent = await delegate.submitQuestionnaireResponse(projectId, mpLogin, body, token)
  if (!sent.ok) {
    console.error(`platform-backend refused ${taskId} for ${mpLogin}: ${sent.status} ${await sent.text().catch(() => "")}`)
    return failure(502, "Your answers couldn't be sent. Please try again.")
  }

  const marker = { completedAt: new Date().toISOString() }
  for (let attempt = 1; attempt <= MARKER_ATTEMPTS; attempt++) {
    const saved = await direct.submitStudyTask(projectId, userId, taskId, marker).catch(() => null)
    if (saved?.ok) return new Response(null, { status: 204 })
    if (attempt === MARKER_ATTEMPTS) {
      console.error(`Sent ${taskId} for ${mpLogin} but couldn't record it as done (status ${saved?.status})`)
    }
  }
  return new Response(null, { status: 204 })
}
