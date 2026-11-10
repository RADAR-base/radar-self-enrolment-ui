import { NextRequest, NextResponse } from "next/server"
import { getSession, getStudyTasks } from "@/lib/backend"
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
      {status: 403},
    )
  }
  const session = await sessionResponse.json()

  const tasksResponse = await getStudyTasks((await params).studyId, session.userId)
  if (!tasksResponse.ok) {
    return NextResponse.json(
      {error: {type: 'unknown', content: {message: "Task status could not be retrieved"}}},
      {status: 400},
    )
  }
  return NextResponse.json(await tasksResponse.json())
}
