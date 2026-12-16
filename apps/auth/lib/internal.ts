/**
 * Internal account API used by the portal when it runs without platform-backend
 * (portal BACKEND_MODE=direct). Routes live under /api/internal/* and must not be
 * exposed through the ingress.
 *
 * Every request must carry the shared INTERNAL_API_KEY. The user is always the
 * owner of the forwarded Kratos session cookie; user IDs in the URL are ignored.
 */
import { timingSafeEqual } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { unavailable } from "@radar/shared/util/upstream"
import { whoAmI } from "./kratos"
import { participantProjects, participantSubject } from "./participant"

export const INTERNAL_KEY_HEADER = "x-internal-api-key"

/** Returns an error response if the caller is not the portal, otherwise null. */
export function rejectUnlessInternal(request: NextRequest): Response | null {
  const expected = process.env.INTERNAL_API_KEY
  if (!expected) {
    console.error("INTERNAL_API_KEY is not configured; rejecting internal API request")
    return NextResponse.json({ error: "Internal API not configured" }, { status: 503 })
  }
  const given = request.headers.get(INTERNAL_KEY_HEADER) ?? ""
  if (given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  return null
}

export interface KratosIdentity {
  id: string
  schema_id?: string
  traits?: { email?: string, projects?: any[], [key: string]: unknown }
  verifiable_addresses?: { verified?: boolean }[]
  metadata_public?: any
}

/** The session owner's identity, or an error response: 503 if Kratos is unavailable, else 403. */
export async function sessionIdentity(): Promise<KratosIdentity | Response> {
  try {
    const res = await whoAmI()
    if (res.status === 200) {
      return (await res.json()).identity as KratosIdentity
    }
    if (res.status === 503) return unavailable()
  } catch { /* fall through */ }
  return NextResponse.json(
    { error: { type: "authentication", content: { message: "No user session" } } },
    { status: 403 },
  )
}

/**
 * Portal-facing session summary; same shape as platform-backend's /session. userId and the
 * project list come from ManagementPortal's metadata_public; trait project names are display only.
 */
export function sessionSummary(identity: KratosIdentity) {
  const userId = participantSubject(identity)
  const names = new Map((identity.traits?.projects ?? []).map((p: any) => [p?.id, p?.name]))
  const projects = userId === undefined ? [] : participantProjects(identity).map((id) => ({
    id,
    name: typeof names.get(id) === "string" ? names.get(id) : id,
    userId,
  }))
  return {
    kratosId: identity.id,
    userId,
    email: identity.traits?.email,
    schemaId: identity.schema_id,
    verified: (identity.verifiable_addresses ?? []).some((a) => a.verified === true),
    projects,
  }
}

/**
 * Wraps an /api/internal route handler with the shared-key check. A handler that throws (Kratos
 * admin unreachable or failing) fails closed with 503.
 */
export function internal<C>(handler: (request: NextRequest, ctx: C) => Promise<Response>) {
  return async (request: NextRequest, ctx: C): Promise<Response> => {
    const rejected = rejectUnlessInternal(request)
    if (rejected) return rejected
    try {
      return await handler(request, ctx)
    } catch (e) {
      console.error("Internal API request failed:", e instanceof Error ? e.message : "unknown error")
      return unavailable()
    }
  }
}
