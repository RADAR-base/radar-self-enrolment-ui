import { NextRequest, NextResponse } from "next/server"
import { internal } from "@/lib/internal"
import { authorizeForCurrentUser, isClientKey } from "@/lib/oauth"

export const POST = internal(async (request: NextRequest) => {
  const client = request.nextUrl.searchParams.get("client") ?? ""
  if (!isClientKey(client)) {
    return NextResponse.json({ error: "client param must be one of sep, armt, prmt" }, { status: 400 })
  }
  return authorizeForCurrentUser(client, request.nextUrl.searchParams.get("scopes"))
})
