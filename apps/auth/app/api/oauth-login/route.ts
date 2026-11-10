import { NextRequest, NextResponse } from "next/server"
import { getSession, isParticipant } from "@/lib/session"
import { acceptLoginRequest } from "@/lib/hydra"

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json(
      { error: { type: "authentication", content: { message: "No user session" } } },
      { status: 403 },
    )
  }

  const loginChallenge = request.nextUrl.searchParams.get("login_challenge")
  if (!loginChallenge) {
    return NextResponse.json({ error: "No login_challenge param" }, { status: 400 })
  }

  const { remember } = await request.json()
  const subject = isParticipant(session) ? session.userId : session.kratosId

  const result = await acceptLoginRequest(loginChallenge, subject, remember)
  return NextResponse.json(result)
}
