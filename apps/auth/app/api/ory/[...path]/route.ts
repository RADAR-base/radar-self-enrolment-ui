import { NextRequest } from "next/server"
import { getCookieString, setCookiesFromResponse } from "@/lib/cookies"

const KRATOS_URL = process.env.KRATOS_URL

const PATH_MAP: Record<string, string> = {
  whoAmI: "/sessions/whoami",
}

function resolveKratosPath(segments: string[]): string {
  const joined = segments.join("/")
  if (PATH_MAP[joined]) return PATH_MAP[joined]
  return `/self-service/${joined}`
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyToKratos(request, (await params).path)
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyToKratos(request, (await params).path)
}

async function proxyToKratos(request: NextRequest, pathSegments: string[]): Promise<Response> {
  const kratosPath = resolveKratosPath(pathSegments)
  const url = new URL(`${KRATOS_URL}${kratosPath}`)
  url.search = request.nextUrl.searchParams.toString()

  const headers: Record<string, string> = {
    accept: "application/json",
    Cookie: await getCookieString(),
  }

  const init: RequestInit = { method: request.method, headers, cache: "no-store" }

  if (request.method === "POST") {
    headers["Content-Type"] = "application/json"
    init.body = await request.text()
  }

  const res = await fetch(url, init)
  await setCookiesFromResponse(res)

  return new Response(res.body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json" },
  })
}
