import { NextResponse } from "next/server"
import { backendPost } from "@/lib/backend"
import { cookies } from "next/headers"

export async function GET() {
  const res = await backendPost('/auth/logout', {})

  // Clear auth cookies regardless of backend response
  const cookieJar = await cookies()
  const authCookies = cookieJar.getAll()
    .filter(c => c.name.startsWith('sep_') || c.name.startsWith('ory_'))
  for (const c of authCookies) {
    cookieJar.delete(c.name)
  }

  if (!res.ok) {
    return NextResponse.json({ error: 'Logout failed' }, { status: res.status })
  }
  return new NextResponse(null, { status: 200 })
}
