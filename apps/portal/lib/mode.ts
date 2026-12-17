/**
 * How the portal reaches accounts, tokens and study records:
 *
 *  - `direct` (default): through the auth app's internal API (AUTH_INTERNAL_URL),
 *    which talks to Ory. No platform-backend needed. Device connections call the
 *    rest-source-auth backend directly.
 *  - `delegate`: through platform-backend (PLATFORM_BACKEND_URL).
 *
 * In direct mode PLATFORM_BACKEND_URL is optional: if set, it is used only for the
 * project-status check (whether a study accepts enrolment); without it enrolment is
 * closed unless ALLOW_ENROLMENT_WITHOUT_STATUS=true.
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
  delegate: ["PLATFORM_BACKEND_URL"],
}

/** Logs the mode at server start; throws on an invalid mode, warns on missing settings. */
export function validateBackendConfig(): void {
  const mode = backendMode()
  console.log(`[backend] mode=${mode}` +
    (mode === "direct" && process.env.PLATFORM_BACKEND_URL ? " (project status via platform-backend)" : ""))
  if (mode === "direct" && !process.env.PLATFORM_BACKEND_URL && process.env.ALLOW_ENROLMENT_WITHOUT_STATUS !== "true") {
    console.warn("[backend] PLATFORM_BACKEND_URL and ALLOW_ENROLMENT_WITHOUT_STATUS=true are both unset: enrolment is closed for every study")
  }
  const missing = REQUIRED_ENV[mode].filter((name) => !process.env[name])
  if (missing.length > 0) {
    console.warn(`[backend] mode=${mode} but these variables are not set: ${missing.join(", ")}`)
  }
}
