/** Deadline for every server-side call to Kratos, Hydra, Keto, platform-backend or the auth app. */
export const UPSTREAM_TIMEOUT_MS = 10_000

export function unavailable(): Response {
  return Response.json(
    { error: { type: 'unavailable', content: { message: "We can't reach the sign-in service right now. Please try again in a few minutes." } } },
    { status: 503 },
  )
}

const NULL_BODY = new Set([101, 204, 205, 304])

/**
 * fetch with a 10 s deadline that covers the whole body. A network error, a timeout or an upstream
 * 5xx becomes our own 503 instead of a throw or a relayed error, so every caller that checks the
 * status fails closed and says "unavailable" (R80). The body is buffered: callers get a plain
 * Response they can read without a second deadline.
 */
export async function upstreamFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  try {
    const res = await fetch(input, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
    if (res.status >= 500) {
      await res.body?.cancel().catch(() => {})
      console.error(`Upstream request failed: HTTP ${res.status}`)
      return unavailable()
    }
    const body = NULL_BODY.has(res.status) ? null : await res.arrayBuffer()
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers })
  } catch (e) {
    const err = e as { name?: string, cause?: { code?: string } }
    console.error(`Upstream request failed: ${err?.name ?? 'error'} ${err?.cause?.code ?? ''}`.trim())
    return unavailable()
  }
}
