import { NextRequest, NextResponse } from "next/server"

/**
 * Compatibility endpoint: Hydra's oauth2.token_hook is configured with this app's
 * URL ({BASEPATH}/api/token-hook). The hook now lives in the auth app, so forward
 * the call unchanged; the auth app checks Hydra's Authorization header itself.
 * Used in every BACKEND_MODE, so AUTH_INTERNAL_URL must be set wherever Hydra uses it.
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
  try {
    const res = await fetch(`${authUrl}/api/token-hook`, {
      method: "POST",
      cache: "no-store",
      headers,
      body: await request.text(),
    })
    return new NextResponse(res.body, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json" },
    })
  } catch (e) {
    console.error("Token hook forwarding failed:", e)
    return NextResponse.json({ error: "Token hook unavailable" }, { status: 502 })
  }
}
