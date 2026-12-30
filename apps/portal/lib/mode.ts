/**
 * Accounts, tokens and study records always go through the auth app's internal API
 * (AUTH_INTERNAL_URL), which talks to Ory. BACKEND_MODE decides where the answers to
 * completed questionnaires go:
 *
 *  - `direct` (default): stored with the participant's study record in the auth app. No
 *    platform-backend needed. Device connections call the rest-source-auth backend directly.
 *  - `delegate`: platform-backend (PLATFORM_BACKEND_URL, with its /api/v2/delegate prefix),
 *    which sends them to Kafka; the auth app only records that the task is done.
 *
 * In direct mode PLATFORM_BACKEND_URL is optional: if set, it is used only for the
 * project-status check (whether a study accepts enrolment); otherwise every study
 * is open.
 */
export type BackendMode = "direct" | "delegate"

export function backendMode(): BackendMode {
  const value = (process.env.BACKEND_MODE ?? "direct").trim().toLowerCase()
  if (value === "direct" || value === "") return "direct"
  if (value === "delegate") {
    if (!process.env.PLATFORM_BACKEND_URL) {
      throw new Error("BACKEND_MODE=delegate requires PLATFORM_BACKEND_URL to be set")
    }
    return "delegate"
  }
  throw new Error(`Unknown BACKEND_MODE "${process.env.BACKEND_MODE}". Use "direct" or "delegate".`)
}

export function isDelegateMode(): boolean {
  return backendMode() === "delegate"
}

const REQUIRED_ENV: Record<BackendMode, string[]> = {
  direct: ["AUTH_INTERNAL_URL", "INTERNAL_API_KEY", "RSA_BACKEND_URL", "RSA_FRONTEND_URL"],
  delegate: ["AUTH_INTERNAL_URL", "INTERNAL_API_KEY", "PLATFORM_BACKEND_URL"],
}

/** Logs the mode at server start; throws on an invalid mode, warns on missing settings. */
export function validateBackendConfig(): void {
  const mode = backendMode()
  console.log(`[backend] mode=${mode}` +
    (mode === "direct" && process.env.PLATFORM_BACKEND_URL ? " (project status via platform-backend)" : ""))
  const missing = REQUIRED_ENV[mode].filter((name) => !process.env[name])
  if (missing.length > 0) {
    console.warn(`[backend] mode=${mode} but these variables are not set: ${missing.join(", ")}`)
  }
}
