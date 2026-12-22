import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { authorize } from "@/lib/backend"
import { setCookies } from "@/lib/cookies"
import { isDelegateMode } from "@/lib/mode"

export async function POST(request: NextRequest) {
  const client = request.nextUrl.searchParams.get('client')
  if (!client) {
    return NextResponse.json({ error: 'client param required' }, { status: 400 })
  }

  const res = await authorize(client, request.nextUrl.searchParams.get('scopes'))
  if (!res.ok) {
    return NextResponse.json({ error: 'Authorization failed' }, { status: res.status })
  }

  if (isDelegateMode()) {
    // platform-backend sets the SEP cookie itself
    await setCookies(res)
    return NextResponse.json(await res.json())
  }

  const token = await res.json()
  if (client === 'sep') {
    // Kept server-side only; the browser never sees the SEP token.
    (await cookies()).set('sep_access_token', token.access_token, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
    })
    return NextResponse.json({ connected: true })
  }
  return NextResponse.json(token)
}
