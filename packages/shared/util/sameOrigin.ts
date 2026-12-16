/**
 * CSRF guard for state-changing routes (R65): the request must be JSON (a cross-site HTML form cannot
 * send that without a CORS preflight) and must come from our own origin. Browsers send
 * Sec-Fetch-Site; older ones send Origin on every POST. A request with neither is not from a browser,
 * so it cannot carry a victim's cookies on an attacker's behalf.
 */
export function rejectUnlessSameOriginJson(request: Request): Response | null {
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return Response.json({ error: 'Expected application/json' }, { status: 415 })
  }
  const site = request.headers.get('sec-fetch-site')
  const origin = request.headers.get('origin')
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host
  const sameOrigin = site ? site === 'same-origin' : origin ? hostOf(origin) === host : true
  return sameOrigin ? null : Response.json({ error: 'Cross-site request refused' }, { status: 403 })
}

function hostOf(origin: string): string | undefined {
  try { return new URL(origin).host } catch { return undefined }
}
