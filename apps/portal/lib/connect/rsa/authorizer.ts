import { upstreamFetch } from "@radar/shared/util/upstream"

const RSA_BACKEND_URL = process.env.RSA_BACKEND_URL
const RSA_FRONTEND_URL = process.env.RSA_FRONTEND_URL

/** rest-source-auth is down, hung or failing (R80): the route answers 503. */
export const RSA_UNAVAILABLE: unique symbol = Symbol.for('rsa-unavailable') as any
type Result = string | null | typeof RSA_UNAVAILABLE

/** Logs the step and status only: rest-source-auth bodies can carry participant data (R66). */
const failed = (step: string, status: number): Result => {
  console.error(`rest-source-auth ${step} failed: HTTP ${status}`)
  return status === 503 ? RSA_UNAVAILABLE : null
}

export async function makeRestSourceUser(
  accessToken: string,
  userId: string,
  projectId: string,
  sourceType: string,
  startDate?: Date,
  endDate?: Date
): Promise<Result> {
  if (RSA_BACKEND_URL == undefined) { return null }
  const response = await upstreamFetch(`${RSA_BACKEND_URL}/users`, {
    method: "POST",
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
    body: JSON.stringify({
      userId: userId,
      projectId: projectId,
      sourceType: sourceType,
      startDate: startDate ?? new Date(2016, 6).toISOString(),
      endDate: endDate ?? new Date(2029, 0).toISOString()
    }),
  })
  try {
    if (response.status === 409) return (await response.json()).user.id
    if (!response.ok) return failed('create user', response.status)
    return (await response.json()).id
  } catch {
    return failed('create user', 502)
  }
}

export async function getRestSourceAuthLink(
  accessToken: string,
  rsaUserId: string,
  redirect_uri: string
): Promise<Result> {
  const response = await upstreamFetch(`${RSA_BACKEND_URL}/registrations`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ userId: rsaUserId, persistent: false }),
  })
  if (!response.ok) return failed('registration', response.status)
  try {
    const data = await response.json()
    if (!data.token || !data.secret) return failed('registration', 502)
    return `${RSA_FRONTEND_URL}/users:auth?token=${data.token}&secret=${data.secret}&redirect=true&return_to=${encodeURIComponent(redirect_uri)}`
  } catch {
    return failed('registration', 502)
  }
}
