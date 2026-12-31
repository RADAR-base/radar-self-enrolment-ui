import { NextRequest, NextResponse } from "next/server"
import { basePathFromEnv } from "@radar/shared/util/links"
import { STUDY_COOKIE, STUDY_HEADER, isStudyId, studyFromReturnUrl } from "@/lib/branding"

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

// Pages reached through OAuth: the request comes from an app, not a study
const OAUTH_PAGES = ["/oauth-login", "/consent"]

// remember: the study (or no study) to keep for the rest of the visit
type StudyContext = { study?: string; remember: boolean }

/**
 * Which study's branding a page should use:
 *  1. ?study=<id>
 *  2. the study a ?redirect_to / ?return_to URL leads back to; a return URL that
 *     is not a study page (e.g. an OAuth login) means no study
 *  3. none on OAuth pages
 *  4. otherwise the study remembered from earlier in this visit
 * 1–3 replace what is remembered, so a sign-in for an app after a study visit
 * does not bring the study back on later pages such as recovery.
 * Only the id comes from the request; the branding itself is looked up server-side.
 */
function studyContext(request: NextRequest, innerPath: string): StudyContext {
  const params = request.nextUrl.searchParams
  const explicit = params.get("study")
  if (explicit !== null) return { study: isStudyId(explicit) ? explicit : undefined, remember: true }
  for (const key of ["redirect_to", "return_to"]) {
    const value = params.get(key)
    if (value) {
      return { study: studyFromReturnUrl(value, request.url, basePathFromEnv()), remember: true }
    }
  }
  if (OAUTH_PAGES.includes(innerPath)) return { remember: true }
  const remembered = request.cookies.get(STUDY_COOKIE)?.value
  return { study: isStudyId(remembered) ? remembered : undefined, remember: false }
}

export async function middleware(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)
  // Never trust a study header sent by the browser
  requestHeaders.delete(STUDY_HEADER)

  const pathname = request.nextUrl.pathname
  const prefix = publicPrefixes().find((p) => pathname === p || pathname.startsWith(p + "/"))
  const innerPath = prefix ? (pathname.slice(prefix.length) || "/") : pathname

  // Pages only: API calls and static files are not branded
  const isPage = !innerPath.startsWith("/api/") && !innerPath.startsWith("/_next/") && !/\.[A-Za-z0-9]+$/.test(innerPath)
  const study = isPage ? studyContext(request, innerPath) : undefined
  if (study?.study) requestHeaders.set(STUDY_HEADER, study.study)

  let response: NextResponse
  if (prefix) {
    const url = request.nextUrl.clone()
    url.pathname = innerPath
    // The internal API is for the portal, which calls the service directly without
    // the public prefix. Requests that came in through the ingress never reach it.
    if (url.pathname === "/api/internal" || url.pathname.startsWith("/api/internal/")) {
      return new NextResponse(null, { status: 404 })
    }
    response = NextResponse.rewrite(url, { request: { headers: requestHeaders } })
  } else {
    response = NextResponse.next({ request: { headers: requestHeaders } })
  }
  response.headers.set("Content-Security-Policy", generateCspHeaders(nonce))
  if (study?.remember) {
    const cookie = {
      path: `${basePathFromEnv()}/auth`,
      httpOnly: true,
      sameSite: "lax" as const,
      secure: request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https",
    }
    if (study.study) response.cookies.set(STUDY_COOKIE, study.study, cookie)
    else if (request.cookies.has(STUDY_COOKIE)) response.cookies.delete({ name: STUDY_COOKIE, ...cookie })
  }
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
