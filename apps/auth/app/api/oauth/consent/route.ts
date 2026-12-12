import { NextRequest } from "next/server"
import { handleConsentGet, handleConsentPost } from "@/lib/oauth"

export async function GET(request: NextRequest) {
  return handleConsentGet(request)
}

export async function POST(request: NextRequest) {
  return handleConsentPost(request)
}
