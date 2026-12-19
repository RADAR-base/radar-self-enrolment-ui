import 'server-only'
import { upstreamFetch } from "@radar/shared/util/upstream"
import { getCookieString, setCookiesFromResponse } from "./cookies"

const KRATOS_URL = process.env.KRATOS_URL

async function kratosGet(path: string, params?: URLSearchParams): Promise<Response> {
  const url = new URL(KRATOS_URL + path)
  if (params) url.search = params.toString()
  const res = await upstreamFetch(url, {
    cache: "no-store",
    headers: {
      accept: "application/json",
      Cookie: await getCookieString(),
    },
  })
  await setCookiesFromResponse(res)
  return res
}

async function kratosPost(path: string, body: any, params?: URLSearchParams): Promise<Response> {
  const url = new URL(KRATOS_URL + path)
  if (params) url.search = params.toString()
  const res = await upstreamFetch(url, {
    method: "POST",
    cache: "no-store",
    headers: {
      accept: "application/json",
      "Content-Type": "application/json",
      Cookie: await getCookieString(),
    },
    body: JSON.stringify(body),
  })
  await setCookiesFromResponse(res)
  return res
}

// Login
/** A login flow; aal "aal2" asks a signed-in user for their second factor. */
export async function createLoginFlow(params?: { login_challenge?: string, aal?: "aal2" }) {
  const query = new URLSearchParams()
  if (params?.login_challenge) query.set("login_challenge", params.login_challenge)
  if (params?.aal) query.set("aal", params.aal)
  return kratosGet("/self-service/login/browser", query.size ? query : undefined)
}

/** Kratos' update-login body: the password method, or a code from an authenticator app (totp). */
export type LoginBody =
  | { method: "password", identifier: string, password: string, csrf_token: string }
  | { method: "totp", totp_code: string, csrf_token: string }

export async function submitLoginFlow(flow_id: string, body: LoginBody) {
  return kratosPost("/self-service/login", body, new URLSearchParams([["flow", flow_id]]))
}

export async function getLoginFlow(flowId: string) {
  return kratosGet("/self-service/login/flows", new URLSearchParams([["flow", flowId]]))
}

// Registration
export async function createRegistrationFlow() {
  return kratosGet("/self-service/registration/browser")
}

export async function getRegistrationFlow(flowId: string) {
  return kratosGet("/self-service/registration/flows", new URLSearchParams([["flow", flowId]]))
}

export interface IUpdateRegistrationFlowBodyPassword {
  csrf_token: string
  method: string
  password: string
  traits: any
  transient_payload?: any
}

export async function updateRegistrationFlow(flowId: string, data: IUpdateRegistrationFlowBodyPassword) {
  return kratosPost("/self-service/registration", data, new URLSearchParams([["flow", flowId]]))
}

// Recovery
export async function createRecoveryFlow(return_to?: string) {
  return kratosGet(
    "/self-service/recovery/browser",
    return_to ? new URLSearchParams([["return_to", return_to]]) : undefined,
  )
}

export async function getRecoveryFlow(flowId: string) {
  return kratosGet("/self-service/recovery/flows", new URLSearchParams([["id", flowId]]))
}

export async function updateRecoveryFlow(flowId: string, data: any, token?: string) {
  const params = new URLSearchParams([["flow", flowId]])
  if (token) params.append("token", token)
  return kratosPost("/self-service/recovery", data, params)
}

// Verification
export async function createVerificationFlow(return_to?: string) {
  return kratosGet(
    "/self-service/verification/browser",
    return_to ? new URLSearchParams([["return_to", return_to]]) : undefined,
  )
}

export async function getVerificationFlow(flowId: string) {
  return kratosGet("/self-service/verification/flows", new URLSearchParams([["id", flowId]]))
}

export async function completeVerificationFlow(flowId: string, data: any, token?: string) {
  const params = new URLSearchParams([["flow", flowId]])
  if (token) params.append("token", token)
  return kratosPost("/self-service/verification", data, params)
}

// Settings
export async function createSettingsFlow(return_to?: string) {
  return kratosGet(
    "/self-service/settings/browser",
    return_to ? new URLSearchParams([["return_to", return_to]]) : undefined,
  )
}

export async function getSettingsFlow(flowId: string) {
  return kratosGet("/self-service/settings/flows", new URLSearchParams([["id", flowId]]))
}

/** Kratos' update-settings body: a new password, or setting up (totp_code) or removing (totp_unlink) an authenticator app. */
export type SettingsBody =
  | { method: "password", password: string, csrf_token: string }
  | { method: "totp", totp_code: string, csrf_token: string }
  | { method: "totp", totp_unlink: true, csrf_token: string }

export async function completeSettingsFlow(flowId: string, body: SettingsBody) {
  return kratosPost("/self-service/settings", body, new URLSearchParams([["flow", flowId]]))
}

// Logout
export async function createLogoutFlow() {
  return kratosGet("/self-service/logout/browser")
}

export async function updateLogoutFlow(logout_token: string) {
  return kratosGet("/self-service/logout", new URLSearchParams([["token", logout_token]]))
}

// Session
export async function whoAmI() {
  return kratosGet("/sessions/whoami")
}
