import { NextRequest, NextResponse } from "next/server"
import { cookies } from "next/headers"
import { rejectUnlessSameOriginJson } from "@radar/shared/util/sameOrigin"
import { unavailable } from "@radar/shared/util/upstream"
// Kratos sessions belong to the auth app in both BACKEND_MODEs, so logout always revokes them there (R81).
import { logout } from "@/lib/backend.direct"

/** POST only, same-origin JSON (R65): a cross-site link or form cannot sign the user out. */
export async function POST(request: NextRequest) {
  const refused = rejectUnlessSameOriginJson(request)
  if (refused) return refused
  const res = await logout()
  // Clear auth cookies regardless of the upstream response
  const cookieJar = await cookies()
  for (const c of cookieJar.getAll().filter(c => c.name.startsWith('sep_') || c.name.startsWith('ory_'))) {
    cookieJar.delete(c.name)
  }
  if (res.status === 503) return unavailable()
  if (!res.ok) return NextResponse.json({ error: 'Logout failed' }, { status: res.status })
  return new NextResponse(null, { status: 200 })
}
