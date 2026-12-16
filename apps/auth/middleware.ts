import { NextRequest, NextResponse } from "next/server"
import { basePathFromEnv } from "@radar/shared/util/links"

function generateCspHeaders(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    `style-src-elem 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'self'",
    "frame-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ")
}

/**
 * The auth app is served publicly under {BASEPATH}/auth (e.g. /study/auth): the
 * Hydra and Kratos UI URLs point there. Its assets use ASSET_PREFIX (e.g. /_rse_auth),
 * which does not depend on the base path. Strip whichever prefix reaches us, so it
 * works whether or not the ingress rewrites the path.
 */
function publicPrefixes(): string[] {
  const own = `${basePathFromEnv()}/auth`
  return [own, "/auth", process.env.ASSET_PREFIX ?? ""]
    .filter((p, i, all) => p && all.indexOf(p) === i)
    .sort((a, b) => b.length - a.length)
}

/**
 * Whether a path names the internal API once decoding, case, backslashes, repeated slashes and
 * trailing dots are taken out, so encoded variants cannot slip past. Undecodable paths count too.
 */
function isInternalApi(pathname: string): boolean {
  let path: string
  try {
    path = decodeURIComponent(pathname)
  } catch {
    return true
  }
  const segments = path.toLowerCase().replace(/\\/g, "/").split("/")
    .map((s) => s.replace(/\.+$/, ""))
    .filter(Boolean)
  return segments[0] === "api" && segments[1] === "internal"
}

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)

  const pathname = request.nextUrl.pathname
  const prefix = publicPrefixes().find((p) => pathname === p || pathname.startsWith(p + "/"))
  let response: NextResponse
  if (prefix) {
    const url = request.nextUrl.clone()
    url.pathname = pathname.slice(prefix.length) || "/"
    // The internal API is for the portal, which calls the service directly without
    // the public prefix. Requests that came in through the ingress never reach it.
    if (isInternalApi(url.pathname)) {
      return new NextResponse(null, { status: 404 })
    }
    response = NextResponse.rewrite(url, { request: { headers: requestHeaders } })
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } })
  }
  response.headers.set("Content-Security-Policy", generateCspHeaders(nonce))
  return response
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
}
