/**
 * Links that send a participant to connect a device through rest-sources-authorizer.
 * Kept free of imports so it can be tested with plain `node --test`.
 */

/**
 * rest-sources-authorizer's own sign-in page for a registration. It remembers `returnTo` (in the
 * browser), then with `redirect` sends the participant on to the provider (e.g. Fitbit); after
 * they've allowed access the provider returns them to the authorizer, which sends them to
 * `returnTo`. Without `redirect` it only remembers, which lets the portal load it out of sight.
 */
export function restSourceAuthPage(
  frontendUrl: string,
  token: string,
  secret: string,
  returnTo: string,
  redirect: boolean = true,
): string {
  const params = new URLSearchParams({ token, secret, return_to: returnTo })
  if (redirect) params.set('redirect', 'true')
  return `${frontendUrl.replace(/\/+$/, '')}/users:auth?${params}`
}

export interface ConnectLinks {
  /** The authorizer's sign-in page, which goes on to the provider and back to the portal */
  page: string | null
  /** The same page without going on, to load out of sight before sending the participant to `provider` */
  hidden: string | null
  /** The provider's sign-in page */
  provider: string | null
}

const https = (url: unknown) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null)

/**
 * The links for a rest-sources-authorizer registration (its POST /registrations response, from
 * the authorizer or passed on by platform-backend). The authorizer's page needs its URL and the
 * registration's token and secret; the provider's comes with non-persistent registrations.
 */
export function connectLinks(registration: unknown, frontendUrl: string | undefined, returnTo: string): ConnectLinks {
  const r = (registration ?? {}) as { token?: unknown, secret?: unknown, authEndpointUrl?: unknown, authUrl?: unknown }
  const hasCredentials = typeof r.token === 'string' && r.token !== '' && typeof r.secret === 'string' && r.secret !== ''
  const page = frontendUrl && hasCredentials
    ? restSourceAuthPage(frontendUrl, r.token as string, r.secret as string, returnTo, true)
    : null
  const hidden = frontendUrl && hasCredentials
    ? restSourceAuthPage(frontendUrl, r.token as string, r.secret as string, returnTo, false)
    : null
  return { page, hidden, provider: https(r.authEndpointUrl) ?? https(r.authUrl) }
}

/** Where to send the participant when nothing runs in their browser first: back to the portal if possible. */
export function directLink(links: ConnectLinks): string | null {
  return links.page ?? links.provider
}
