/**
 * Kratos registration hook (radar-kratos: registration.after.password, response.parse: true),
 * called before the identity is saved. Refuses registrations that didn't come through joining
 * a study in the portal (see lib/registrationGuard). It only answers allowed or refused, so it
 * needs no caller authentication: calling it directly creates nothing.
 */
import { NextRequest, NextResponse } from "next/server"
import { checkRegistration } from "@/lib/registrationGuard"

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null)
  const result = checkRegistration(body, process.env.TOKEN_HOOK_API_KEY ?? "")
  if (result.ok) return NextResponse.json({})

  console.warn(`Registration refused: ${result.reason}`)
  // Kratos shows these messages and saves nothing
  return NextResponse.json({
    messages: [{
      instance_ptr: "#/",
      messages: [{
        id: 4000100,
        text: "Accounts are created by joining a study. Please join from the study's page.",
        type: "error",
        context: {},
      }],
    }],
  }, { status: 403 })
}
