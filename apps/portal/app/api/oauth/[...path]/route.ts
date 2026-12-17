import { NextResponse } from "next/server"
import { notAvailable } from "@/lib/backend.delegate"
import { isDelegateMode } from "@/lib/mode"

// Direct mode: the auth app serves the OAuth login/consent endpoints itself.
// Delegate mode: platform-backend has no /oauth endpoints in project 1 (R55), so no sub-path is
// forwarded (R64: the allowlist is empty). Add one here, through a guarded fetch, when it exists.
const answer = () => isDelegateMode()
  ? notAvailable()
  : NextResponse.json({ error: "Served by the auth app" }, { status: 404 })

export async function GET() { return answer() }
export async function POST() { return answer() }
