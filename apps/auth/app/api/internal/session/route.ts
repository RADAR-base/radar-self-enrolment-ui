import { NextRequest, NextResponse } from "next/server"
import { internal, sessionIdentity, sessionSummary } from "@/lib/internal"

export const GET = internal(async (_request: NextRequest) => {
  const identity = await sessionIdentity()
  if (identity instanceof Response) return identity
  return NextResponse.json(sessionSummary(identity))
})
