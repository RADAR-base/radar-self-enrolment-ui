import { NextRequest, NextResponse } from "next/server"
import { internal, sessionIdentity } from "@/lib/internal"
import { getStudyRecord, saveTask } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string, taskId: string }> }

export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  const { studyId, taskId } = await params
  const task = (await getStudyRecord(identity.id, studyId)).tasks?.[taskId]
  return task === undefined
    ? NextResponse.json({ error: "No such task response" }, { status: 404 })
    : NextResponse.json(task)
})

/** Stores a task response already validated by the portal. */
export const PUT = internal(async (request: NextRequest, { params }: Ctx) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  const { studyId, taskId } = await params
  await saveTask(identity.id, studyId, taskId, await request.json())
  return new NextResponse(null, { status: 204 })
})
