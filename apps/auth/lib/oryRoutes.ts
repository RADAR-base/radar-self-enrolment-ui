/**
 * Handlers behind /api/ory/[...path]. The auth UI posts app-shaped bodies
 * (e.g. {email, password, csrf_token}); these map them onto the Kratos
 * self-service API. Unknown paths are rejected rather than passed through.
 */
import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import * as kratos from "./kratos"

type Handler = (request: NextRequest) => Promise<Response>

const missingFlow = () => NextResponse.json({ error: "No flow (flow id) param provided" }, { status: 400 })

function withFlow(fn: (flowId: string, request: NextRequest) => Promise<Response>): Handler {
  return async (request) => {
    const flowId = request.nextUrl.searchParams.get("flow")
    return flowId == null ? missingFlow() : fn(flowId, request)
  }
}

const param = (req: NextRequest, name: string) => req.nextUrl.searchParams.get(name) ?? undefined

const GET: Record<string, Handler> = {
  "login/browser": async (req) => kratos.createLoginFlow({
    login_challenge: param(req, "login_challenge"),
    aal: param(req, "aal") === "aal2" ? "aal2" : undefined,
  }),
  "login/flows": withFlow((flowId) => kratos.getLoginFlow(flowId)),
  "registration/browser": async () => kratos.createRegistrationFlow(),
  "registration/flows": withFlow((flowId) => kratos.getRegistrationFlow(flowId)),
  "recovery/browser": async (req) => kratos.createRecoveryFlow(param(req, "return_to")),
  "recovery/flows": withFlow((flowId) => kratos.getRecoveryFlow(flowId)),
  "verification/browser": async (req) => kratos.createVerificationFlow(param(req, "return_to")),
  "verification/flows": withFlow((flowId) => kratos.getVerificationFlow(flowId)),
  "settings/browser": async (req) => kratos.createSettingsFlow(param(req, "return_to")),
  "settings/flows": withFlow((flowId) => kratos.getSettingsFlow(flowId)),
  "logout/browser": async () => kratos.createLogoutFlow(),
  "logout": async (req) => {
    const logoutToken = param(req, "logout_token")
    if (logoutToken == null) {
      return NextResponse.json({ error: "No logout_token param provided" }, { status: 400 })
    }
    (await cookies()).delete("sep_access_token")
    return kratos.updateLogoutFlow(logoutToken)
  },
  "whoAmI": async () => kratos.whoAmI(),
}

const POST: Record<string, Handler> = {
  "login": withFlow(async (flowId, req) => {
    const { email, password, totp_code, csrf_token } = await req.json()
    return kratos.submitLoginFlow(flowId, typeof totp_code === "string"
      ? { method: "totp", totp_code, csrf_token }
      : { method: "password", identifier: email, password, csrf_token })
  }),
  "registration": withFlow(async (flowId, req) => {
    const body = await req.json()
    const { email, password, traits, csrf_token } = body
    // Study enrolment (projects, study user id) only happens through the join route (spec §8, R83).
    if (traits?.projects !== undefined || traits?.userId !== undefined || body?.projects !== undefined || body?.userId !== undefined) {
      return NextResponse.json({ error: "Use the study join route to enrol" }, { status: 400 })
    }
    return kratos.updateRegistrationFlow(flowId, {
      method: "password",
      password,
      csrf_token,
      traits: { email, ...traits },
    })
  }),
  "recovery": withFlow(async (flowId, req) => kratos.updateRecoveryFlow(flowId, await req.json())),
  "verification": withFlow(async (flowId, req) => kratos.completeVerificationFlow(flowId, await req.json())),
  "settings": withFlow(async (flowId, req) => {
    const { password, totp_code, totp_unlink, csrf_token } = await req.json()
    if (totp_unlink === true) return kratos.completeSettingsFlow(flowId, { method: "totp", totp_unlink: true, csrf_token })
    if (typeof totp_code === "string") return kratos.completeSettingsFlow(flowId, { method: "totp", totp_code, csrf_token })
    return kratos.completeSettingsFlow(flowId, { method: "password", password, csrf_token })
  }),
}

export async function handleOry(method: "GET" | "POST", path: string, request: NextRequest): Promise<Response> {
  const handler = (method === "GET" ? GET : POST)[path]
  if (!handler) {
    return NextResponse.json({ error: `Unknown endpoint: ${method} /api/ory/${path}` }, { status: 404 })
  }
  // Re-wrap so only the body, status and content type reach the browser; Kratos'
  // Set-Cookie headers are already applied to this response by the kratos client.
  const res = await handler(request)
  return new Response(res.body, {
    status: res.status,
    headers: { "Content-Type": res.headers.get("Content-Type") ?? "application/json" },
  })
}
