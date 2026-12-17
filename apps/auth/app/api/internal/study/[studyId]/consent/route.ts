import { NextRequest, NextResponse } from "next/server"
import { internal, sessionIdentity } from "@/lib/internal"
import { getStudyRecord } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string }> }

// The signed-consent record is read from metadata_admin, written at join. The copy in traits is
// editable by the participant through Kratos' settings flow, so it is never used.
export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  const consent = (await getStudyRecord(identity.id, (await params).studyId)).consent
  if (!consent) {
    return NextResponse.json({ error: "Consent data not found" }, { status: 404 })
  }
  return NextResponse.json(consent)
})
