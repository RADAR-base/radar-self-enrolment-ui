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
import { whoAmI } from "./kratos"
import { isEnrolledIn } from "./studyAccess"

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

/** The session owner's identity, or an error response if there is no session. */
export async function sessionIdentity(): Promise<KratosIdentity | Response> {
  try {
    const res = await whoAmI()
    if (res.status === 200) {
      return (await res.json()).identity as KratosIdentity
    }
  } catch { /* fall through */ }
  return NextResponse.json(
    { error: { type: "authentication", content: { message: "No user session" } } },
    { status: 403 },
  )
}

/**
 * The session owner's identity if they take part in `studyId`; otherwise an error response
 * (no session, or 403 for a study they haven't joined).
 */
export async function enrolledIdentity(studyId: string): Promise<KratosIdentity | Response> {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  if (!isEnrolledIn(identity, studyId)) {
    return NextResponse.json(
      { error: { type: "not_enrolled", content: { message: "You haven't joined this study" } } },
      { status: 403 },
    )
  }
  return identity
}

/** Portal-facing session summary; same shape as platform-backend's /session. */
export function sessionSummary(identity: KratosIdentity) {
  const projects = identity.traits?.projects ?? []
  return {
    kratosId: identity.id,
    userId: projects[0]?.userId ?? identity.id,
    // Management Portal login: the subject of this participant's tokens; unset until
    // Management Portal has set them up
    mpLogin: typeof identity.metadata_public?.mp_login === "string" ? identity.metadata_public.mp_login : undefined,
    email: identity.traits?.email,
    schemaId: identity.schema_id,
    verified: (identity.verifiable_addresses ?? []).some((a) => a.verified === true),
    projects,
  }
}

/** Wraps an /api/internal route handler with the shared-key check. */
export function internal<C>(handler: (request: NextRequest, ctx: C) => Promise<Response>) {
  return async (request: NextRequest, ctx: C): Promise<Response> =>
    rejectUnlessInternal(request) ?? handler(request, ctx)
}
