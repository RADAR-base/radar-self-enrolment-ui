import { NextRequest, NextResponse } from "next/server"
import { backendPost } from "@/lib/backend"
import { setCookies } from "@/lib/cookies"

export async function POST(request: NextRequest) {
  const client = request.nextUrl.searchParams.get('client')
  if (!client) {
    return NextResponse.json({ error: 'client param required' }, { status: 400 })
  }

  const params = new URLSearchParams({ client })
  const scopes = request.nextUrl.searchParams.get('scopes')
  if (scopes) params.set('scopes', scopes)

  const res = await backendPost('/oauth/authorize', null, params)
  if (!res.ok) {
    return NextResponse.json({ error: 'Authorization failed' }, { status: res.status })
  }

  await setCookies(res)
  const token = await res.json()
  return NextResponse.json(token)
}
