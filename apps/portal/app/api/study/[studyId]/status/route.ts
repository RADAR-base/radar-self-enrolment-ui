import { NextRequest, NextResponse } from "next/server"
import { getSession, getStudyStatus } from "@/lib/backend"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  const { studyId } = await params
  const sessionResponse = await getSession()
  if (!sessionResponse.ok) {
    return NextResponse.json(
      {error: {type: 'authentication', content: {message: 'No user session'}}},
      {status: sessionResponse.status === 503 ? 503 : 403},
    )
  }
  const session = await sessionResponse.json()

  const statusResponse = await getStudyStatus(studyId, session.userId)
  if (!statusResponse.ok) return NextResponse.json(null)
  return NextResponse.json(await statusResponse.json())
}
