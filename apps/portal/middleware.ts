import { NextRequest, NextResponse } from "next/server"
import { basePathFromEnv } from "@radar/shared/util/links"

function generateCspHeaders(nonce: string, isPdfViewer: boolean): string {
  return [
    "default-src 'self'",
    isPdfViewer
      ? "script-src 'self'"
      : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    isPdfViewer
      ? "style-src 'self' 'unsafe-inline'"
      : `style-src-elem 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob: https://raw.githubusercontent.com https://avatars.githubusercontent.com",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'self'",
    "frame-src 'self'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
  ].join("; ")
}

export async function middleware(request: NextRequest) {
  const basePath = basePathFromEnv()
  let pathname = request.nextUrl.pathname
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64")

  // Strip basepath prefix from incoming requests
  let rewriteUrl: URL | undefined
  const assetPrefix = process.env.ASSET_PREFIX ?? ""
  const prefix = [basePath, assetPrefix].find(
    (p) => p && (pathname.startsWith(p + "/") || pathname === p),
  )
  if (prefix) {
    pathname = pathname.slice(prefix.length) || "/"
    rewriteUrl = request.nextUrl.clone()
    rewriteUrl.pathname = pathname
  }

  const isPdfViewer = pathname.startsWith("/pdfjs/")
  const csp = generateCspHeaders(nonce, isPdfViewer)

  const requestHeaders = new Headers(request.headers)
  requestHeaders.set("x-nonce", nonce)

  const response = rewriteUrl
    ? NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set("Content-Security-Policy", csp)

  return response
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
}
