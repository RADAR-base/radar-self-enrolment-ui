import { NextRequest, NextResponse } from "next/server"
import { getSession } from "@/lib/backend"
import { allTaskStatus } from "@/lib/study/tasks/status"
import type { ArmtStatus } from "@/lib/study/tasks/types"

export type { ArmtStatus }

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  const sessionResponse = await getSession()
  if (!sessionResponse.ok) {
    return NextResponse.json(
      {error: {type: 'authentication', content: {message: 'No user session'}}},
      {status: sessionResponse.status === 503 ? 503 : 403},
    )
  }
  const session = await sessionResponse.json()

  const status = await allTaskStatus((await params).studyId, session.userId)
  if (status == null) {
    return NextResponse.json(
      {error: {type: 'unknown', content: {message: "Task status could not be retrieved"}}},
      {status: 400},
    )
  }
  return NextResponse.json(status)
}
