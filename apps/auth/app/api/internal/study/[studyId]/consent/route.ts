import { NextRequest, NextResponse } from "next/server"
import { enrolledIdentity, internal } from "@/lib/internal"
import { getStudyRecord } from "@/lib/studyRecords"

type Ctx = { params: Promise<{ studyId: string }> }

/**
 * The session owner's signed consent for the study: from metadata_admin, where joining stores
 * it, or from traits for accounts that joined before that.
 */
export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const studyId = (await params).studyId
  const identity = await enrolledIdentity(studyId)
  if (identity instanceof Response) return identity
  const stored = (await getStudyRecord(identity.id, studyId)).consent
  const legacy = (identity.traits?.projects ?? []).find((p: any) => p?.id === studyId)?.consent
  const consent = stored ?? legacy
  if (!consent) {
    return NextResponse.json({ error: "Consent data not found" }, { status: 404 })
  }
  return NextResponse.json(consent)
})
