import { NextRequest, NextResponse } from "next/server"
import { backendGet, backendPost } from "@/lib/backend.delegate"
import { isDelegateMode } from "@/lib/mode"

type Ctx = { params: Promise<{ path: string[] }> }

// In direct mode the auth app serves the OAuth login/consent endpoints itself.
const notHere = (path: string) =>
  NextResponse.json({ error: `/api/oauth/${path} is served by the auth app` }, { status: 404 })

export async function GET(request: NextRequest, { params }: Ctx) {
  const path = (await params).path.join('/')
  if (!isDelegateMode()) return notHere(path)
  return backendGet(`/oauth/${path}`, request.nextUrl.searchParams)
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const path = (await params).path.join('/')
  if (!isDelegateMode()) return notHere(path)
  const body = await request.json().catch(() => null)
  return backendPost(`/oauth/${path}`, body, request.nextUrl.searchParams)
}
