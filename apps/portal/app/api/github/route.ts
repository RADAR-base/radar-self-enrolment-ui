import { NextRequest, NextResponse } from "next/server"
import { GITHUB_CONFIG } from "@/lib/github/config/github-config"
import { definitionsResourceUrl } from "@/lib/github/allowed-resource"

const MAX_CONTENT_SIZE = GITHUB_CONFIG.MAX_CONTENT_LENGTH

/** Serves files from the study definitions repository same-origin (see definitionsResourceUrl). */
export async function GET(request: NextRequest) {
  const url = request.nextUrl.searchParams.get("url")

  if (!url) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 })
  }

  const target = definitionsResourceUrl(url, GITHUB_CONFIG.ORGANIZATION_NAME, GITHUB_CONFIG.REPOSITORY_NAME)
  if (!target) {
    return NextResponse.json({ error: "Only files in the study definitions repository can be fetched" }, { status: 403 })
  }

  try {
    const response = await fetch(target.href, { redirect: "manual" })

    if (!response.ok) {
      // Redirects aren't followed (they could lead outside the repository)
      const status = response.status >= 400 && response.status < 500 ? response.status : 502
      return NextResponse.json({ error: `Upstream returned ${response.status}` }, { status })
    }

    const contentLength = parseInt(response.headers.get("content-length") ?? "0", 10)
    if (contentLength > MAX_CONTENT_SIZE) {
      return NextResponse.json({ error: "File too large" }, { status: 413 })
    }

    const buffer = await response.arrayBuffer()
    if (buffer.byteLength > MAX_CONTENT_SIZE) {
      return NextResponse.json({ error: "File too large" }, { status: 413 })
    }

    const contentType = response.headers.get("content-type") ?? "application/octet-stream"
    // The middleware's nonce-based CSP also applies, so an HTML or SVG file opened directly can't run scripts.
    const headers: Record<string, string> = {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
      "X-Content-Type-Options": "nosniff",
    }
    return new NextResponse(buffer, { headers })
  } catch {
    return NextResponse.json({ error: "Failed to fetch resource" }, { status: 502 })
  }
}
