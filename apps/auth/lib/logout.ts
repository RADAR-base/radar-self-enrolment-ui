import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createLogoutFlow, updateLogoutFlow } from "./kratos"
import { acceptLogoutRequest } from "./hydra"

/**
 * Ends the Kratos session and clears the app's own auth cookies. With a Hydra logout
 * challenge (an OAuth client's sign-out), also accepts it and returns Hydra's redirect.
 */
export async function logoutCurrentUser(logoutChallenge?: string): Promise<Response> {
  const kratos = await endKratosSession()
  if (!logoutChallenge || !kratos.ok) return kratos
  const hydra = await acceptLogoutRequest(logoutChallenge)
  if (!hydra.ok) return new NextResponse(null, { status: hydra.status })
  const { redirect_to } = await hydra.json()
  return NextResponse.json({ redirect_to })
}

async function endKratosSession(): Promise<Response> {
  const jar = await cookies()
  jar.delete("sep_access_token")
  for (const { name } of jar.getAll()) {
    if (name.includes("csrf") || name.includes("hydra")) jar.delete(name)
  }

  const flowResponse = await createLogoutFlow()
  if (!flowResponse.ok) {
    // No session to end (401) still counts as logged out.
    return new NextResponse(null, { status: flowResponse.status === 401 ? 200 : flowResponse.status })
  }
  const flow = await flowResponse.json()
  const res = await updateLogoutFlow(flow.logout_token)
  return new NextResponse(null, { status: res.ok || res.status === 303 ? 200 : res.status })
}
