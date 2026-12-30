/**
 * platform-backend (PLATFORM_BACKEND_URL, including its /api/v2/delegate prefix). Used in
 * BACKEND_MODE=delegate for questionnaire answers, which it sends on to Kafka through
 * radar-gateway, and in either mode for whether a study accepts enrolment.
 * Accounts and study records always go to the auth app (./backend.direct.ts).
 */
const BACKEND_URL = process.env.PLATFORM_BACKEND_URL

export async function getProjectStatus(projectId: string): Promise<Response> {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  return fetch(`${BACKEND_URL}/projects/${encodeURIComponent(projectId)}/status`, {
    cache: "no-store",
    headers: { accept: "application/json" },
    // A study page waits for this: an unreachable backend shouldn't hang it
    signal: AbortSignal.timeout(5000),
  })
}

/**
 * Sends a completed questionnaire (see ../study/tasks/questionnaireResponse) with the
 * participant's own token; radar-gateway checks it may write data for them.
 */
export async function submitQuestionnaireResponse(
  projectId: string,
  mpLogin: string,
  body: unknown,
  participantToken: string,
): Promise<Response> {
  if (!BACKEND_URL) return new Response(null, { status: 503 })
  const path = `/projects/${encodeURIComponent(projectId)}/participants/${encodeURIComponent(mpLogin)}/questionnaire-responses`
  return fetch(BACKEND_URL + path, {
    method: "POST",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${participantToken}`,
    },
    body: JSON.stringify(body),
  })
}
