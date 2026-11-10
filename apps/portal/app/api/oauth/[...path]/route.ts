import { NextRequest } from "next/server"
import { backendGet, backendPost } from "@/lib/backend"

export async function GET(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  return backendGet(`/oauth/${path}`, request.nextUrl.searchParams)
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/')
  const body = await request.json().catch(() => null)
  return backendPost(`/oauth/${path}`, body, request.nextUrl.searchParams)
}
