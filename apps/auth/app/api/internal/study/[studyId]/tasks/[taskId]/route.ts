import { NextRequest, NextResponse } from "next/server"
import { enrolledIdentity, internal } from "@/lib/internal"
import { isTaskId } from "@/lib/studyAccess"
import { getStudyRecord, saveTask } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string, taskId: string }> }

const badTask = () => NextResponse.json({ error: "Invalid task ID" }, { status: 400 })

export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const { studyId, taskId } = await params
  if (!isTaskId(taskId)) return badTask()
  const identity = await enrolledIdentity(studyId)
  if (identity instanceof Response) return identity
  const task = (await getStudyRecord(identity.id, studyId)).tasks?.[taskId]
  return task === undefined
    ? NextResponse.json({ error: "No such task response" }, { status: 404 })
    : NextResponse.json(task)
})

/** Stores a task response already validated by the portal. */
export const PUT = internal(async (request: NextRequest, { params }: Ctx) => {
  const { studyId, taskId } = await params
  if (!isTaskId(taskId)) return badTask()
  const identity = await enrolledIdentity(studyId)
  if (identity instanceof Response) return identity
  await saveTask(identity.id, studyId, taskId, await request.json())
  return new NextResponse(null, { status: 204 })
})
