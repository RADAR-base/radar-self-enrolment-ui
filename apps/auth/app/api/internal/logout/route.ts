import { NextRequest } from "next/server"
import { internal } from "@/lib/internal"
import { logoutCurrentUser } from "@/lib/logout"

export const POST = internal(async (_request: NextRequest) => logoutCurrentUser())
