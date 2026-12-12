import { NextRequest, NextResponse } from "next/server"
import { internal, sessionIdentity } from "@/lib/internal"
import { getStudyRecord } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string }> }

/** All task responses for the session owner: { [taskId]: ActiveTaskResponse }. */
export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  const record = await getStudyRecord(identity.id, (await params).studyId)
  return NextResponse.json(record.tasks ?? {})
})
