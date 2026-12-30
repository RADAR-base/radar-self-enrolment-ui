import { NextRequest, NextResponse } from "next/server"
import { enrolledIdentity, internal } from "@/lib/internal"
import { getStudyRecord } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string }> }

/** All task responses for the session owner: { [taskId]: ActiveTaskResponse }. */
export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const studyId = (await params).studyId
  const identity = await enrolledIdentity(studyId)
  if (identity instanceof Response) return identity
  const record = await getStudyRecord(identity.id, studyId)
  return NextResponse.json(record.tasks ?? {})
})
