import { NextRequest, NextResponse } from "next/server"
import { internal, sessionIdentity } from "@/lib/internal"

type Ctx = { params: Promise<{ studyId: string }> }

export const GET = internal(async (_request: NextRequest, { params }: Ctx) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  const studyId = (await params).studyId
  const project = (identity.traits?.projects ?? []).find((p: any) => p?.id === studyId)
  if (!project?.consent) {
    return NextResponse.json({ error: "Consent data not found" }, { status: 404 })
  }
  return NextResponse.json(project.consent)
})
