import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createLogoutFlow, updateLogoutFlow } from "./kratos"

/** Ends the Kratos session and clears the app's own auth cookies. */
export async function logoutCurrentUser(): Promise<Response> {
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
