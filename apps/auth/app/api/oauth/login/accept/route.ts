import { NextRequest } from "next/server"
import { handleLoginAccept } from "@/lib/oauth"

export async function POST(request: NextRequest) {
  return handleLoginAccept(request)
}
