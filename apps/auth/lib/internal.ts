/**
 * Internal account API used by the portal when it runs without platform-backend
 * (portal BACKEND_MODE=direct). Routes live under /api/internal/* and must not be
 * exposed through the ingress.
 *
 * Every request must carry the shared INTERNAL_API_KEY. The user is always the
 * owner of the forwarded Kratos session cookie; user IDs in the URL are ignored.
 */
import { createHash, timingSafeEqual } from "crypto"
import { NextRequest, NextResponse } from "next/server"
import { unavailable } from "@radar/shared/util/upstream"
import { whoAmI } from "./kratos"
import { participantProjects, participantSubject } from "./participant"

export const INTERNAL_KEY_HEADER = "x-internal-api-key"

/** Constant-time secret comparison that leaks neither the length nor throws on odd bytes. */
export function sameSecret(given: string, expected: string): boolean {
  const digest = (v: string) => createHash("sha256").update(v, "utf8").digest()
  return timingSafeEqual(digest(given), digest(expected))
}

/**
 * Headers that a reverse proxy or ingress adds and Next.js itself never does. The portal calls this
 * API pod-to-pod with none of them; a request that carries one came in through a public proxy
 * (for example an ingress that strips /study/auth), so it is refused as if the route did not exist.
 * Not in the list: x-forwarded-{host,port,proto,for}, which Next.js adds to every request.
 */
const PROXY_HEADERS = [
  "forwarded", "via", "x-real-ip", "x-forwarded-prefix", "x-forwarded-server", "x-forwarded-scheme", "x-scheme",
  "x-original-uri", "x-original-url", "x-original-forwarded-for", "x-forwarded-uri", "x-envoy-external-address",
]

/** Returns an error response if the caller is not the portal, otherwise null. */
export function rejectUnlessInternal(request: NextRequest): Response | null {
  if (PROXY_HEADERS.some((h) => request.headers.has(h))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 })
  }
  const expected = process.env.INTERNAL_API_KEY
  if (!expected) {
    console.error("INTERNAL_API_KEY is not configured; rejecting internal API request")
    return NextResponse.json({ error: "Internal API not configured" }, { status: 503 })
  }
  if (!sameSecret(request.headers.get(INTERNAL_KEY_HEADER) ?? "", expected)) {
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

/** The session owner's identity, or an error response: 503 if Kratos fails in any way, else 403. */
export async function sessionIdentity(): Promise<KratosIdentity | Response> {
  const session = await currentSession()
  return session instanceof Response ? session : session.identity
}

/** The signed-in Kratos session: its identity, assurance level (aal1, aal2) and the methods it was proven with. */
export interface KratosSession {
  identity: KratosIdentity
  aal: string
  methods: string[]
}

export async function currentSession(): Promise<KratosSession | Response> {
  let res: Response
  try {
    res = await whoAmI()
    if (res.status === 200) {
      const body = await res.json()
      return {
        identity: body.identity as KratosIdentity,
        // An unknown level is treated as the lowest, so it can never pass an aal2 check.
        aal: typeof body.authenticator_assurance_level === "string" ? body.authenticator_assurance_level : "aal1",
        methods: Array.isArray(body.authentication_methods)
          ? body.authentication_methods.map((m: any) => m?.method).filter((m: unknown) => typeof m === "string")
          : [],
      }
    }
  } catch {
    return unavailable()
  }
  if (res.status >= 500) return unavailable()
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
