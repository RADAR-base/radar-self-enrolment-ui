/**
 * Links that send a participant to connect a device through rest-sources-authorizer.
 * Kept free of imports so it can be tested with plain `node --test`.
 */

/**
 * rest-sources-authorizer's own sign-in page for a registration. It sends the participant on to
 * the provider (e.g. Fitbit) and, once they've allowed access, back to `returnTo`.
 */
export function restSourceAuthPage(frontendUrl: string, token: string, secret: string, returnTo: string): string {
  const params = new URLSearchParams({ token, secret, redirect: 'true', return_to: returnTo })
  return `${frontendUrl.replace(/\/+$/, '')}/users:auth?${params}`
}

/**
 * The link for a registration platform-backend created (rest-sources-authorizer's response, passed
 * on as it is). Prefers the authorizer's sign-in page, which brings the participant back to the
 * portal; without its URL or the registration's token and secret, the provider's sign-in page.
 */
export function delegateAuthLink(registration: unknown, frontendUrl: string | undefined, returnTo: string): string | null {
  const r = (registration ?? {}) as { token?: unknown, secret?: unknown, authEndpointUrl?: unknown, authUrl?: unknown }
  if (frontendUrl && typeof r.token === 'string' && r.token && typeof r.secret === 'string' && r.secret) {
    return restSourceAuthPage(frontendUrl, r.token, r.secret, returnTo)
  }
  for (const url of [r.authEndpointUrl, r.authUrl]) {
    if (typeof url === 'string' && /^https:\/\//.test(url)) return url
  }
  return null
}
