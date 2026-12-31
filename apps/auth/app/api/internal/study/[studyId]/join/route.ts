import { NextRequest } from "next/server"
import { internal } from "@/lib/internal"
import { joinStudy } from "@/lib/join"

type Ctx = { params: Promise<{ studyId: string }> }

export const POST = internal(async (request: NextRequest, { params }: Ctx) =>
  joinStudy((await params).studyId, await request.json()))
