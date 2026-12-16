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
export async function createLoginFlow(params?: { login_challenge?: string }) {
  return kratosGet(
    "/self-service/login/browser",
    params?.login_challenge
      ? new URLSearchParams([["login_challenge", params.login_challenge]])
      : undefined,
  )
}

export async function submitLoginFlow(
  email: string,
  password: string,
  csrf_token: string,
  flow_id: string,
) {
  return kratosPost(
    "/self-service/login",
    { method: "password", identifier: email, password, csrf_token },
    new URLSearchParams([["flow", flow_id]]),
  )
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

export async function completeSettingsFlow(flowId: string, data: any) {
  return kratosPost(
    "/self-service/settings",
    { password: data.password, method: "password", csrf_token: data.csrf_token },
    new URLSearchParams([["flow", flowId]]),
  )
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
