import { NextRequest, NextResponse } from "next/server"
import { upstreamFetch } from "@radar/shared/util/upstream"

/**
 * Compatibility endpoint: Hydra's oauth2.token_hook is configured with this app's
 * URL ({BASEPATH}/api/token-hook). The hook now lives in the auth app, so forward
 * the call unchanged; the auth app checks Hydra's Authorization header itself.
 * Used in every BACKEND_MODE, so AUTH_INTERNAL_URL must be set wherever Hydra uses it.
 * The target comes from AUTH_INTERNAL_URL only, never from the request.
 */
export async function POST(request: NextRequest) {
  const authUrl = process.env.AUTH_INTERNAL_URL
  if (!authUrl) {
    console.error("Token hook called but AUTH_INTERNAL_URL is not set")
    return NextResponse.json({ error: "Token hook not configured" }, { status: 503 })
  }
  const headers: Record<string, string> = { "Content-Type": "application/json" }
  const authorization = request.headers.get("authorization")
  if (authorization) headers["Authorization"] = authorization
  // Unreachable or slow (10 s) auth app: 503, and Hydra refuses the token.
  const res = await upstreamFetch(`${authUrl}/api/token-hook`, {
    method: "POST",
    cache: "no-store",
    headers,
    body: await request.text(),
  })
  return new NextResponse(res.body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json" },
  })
}
