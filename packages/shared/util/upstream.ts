/** Deadline for every server-side call to Kratos, Hydra, Keto, platform-backend or the auth app. */
export const UPSTREAM_TIMEOUT_MS = 10_000

export function unavailable(): Response {
  return Response.json(
    { error: { type: 'unavailable', content: { message: "We can't reach the sign-in service right now. Please try again in a few minutes." } } },
    { status: 503 },
  )
}

/**
 * fetch with a 10 s deadline. A network error or timeout becomes a 503 response instead of a
 * throw, so every caller that checks the status fails closed.
 */
export async function upstreamFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(input, { ...init, signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })
  } catch (e) {
    const err = e as { name?: string, cause?: { code?: string } }
    console.error(`Upstream request failed: ${err?.name ?? 'error'} ${err?.cause?.code ?? ''}`.trim())
    return unavailable()
  }
}
