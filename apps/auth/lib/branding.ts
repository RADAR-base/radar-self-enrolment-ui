import type { ThemeOptions } from "@mui/material/styles"

/** Request header the middleware sets with the study a page should be styled for. */
export const STUDY_HEADER = "x-rse-study"
/** Cookie that keeps the study across the auth pages (e.g. login → recovery). */
export const STUDY_COOKIE = "rse_study"

const STUDY_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/
// First path segments under the base path that are not studies
const NOT_STUDIES = new Set(["auth", "api", "account", "connect", "recovery", "error", "_rse", "_rse_auth", "_next"])

export function isStudyId(value: string | null | undefined): value is string {
  return !!value && STUDY_ID.test(value) && !NOT_STUDIES.has(value)
}

/**
 * The study a return URL belongs to: "/study/STAGING_PROJECT/portal" →
 * "STAGING_PROJECT". Only same-origin URLs under the base path count.
 */
export function studyFromReturnUrl(value: string, requestUrl: string, basePath: string): string | undefined {
  let url: URL
  try {
    url = new URL(value, requestUrl)
  } catch {
    return undefined
  }
  // Compare hosts: behind the ingress the request itself may arrive over plain http
  if (url.host !== new URL(requestUrl).host) return undefined
  let path = url.pathname
  if (basePath) {
    if (path !== basePath && !path.startsWith(basePath + "/")) return undefined
    path = path.slice(basePath.length)
  }
  const first = path.split("/")[1]
  return isStudyId(first) ? first : undefined
}

export interface StudyBranding {
  studyId: string
  name: string
  logoSrc?: string
  faviconSrc?: string
  theme?: ThemeOptions
}

/**
 * Branding for a study from the portal (PORTAL_INTERNAL_URL), or undefined for an
 * unknown study, a missing setting or any failure: the page then uses the
 * RADAR-base default. Cached for five minutes.
 */
export async function getStudyBranding(studyId: string | null | undefined): Promise<StudyBranding | undefined> {
  const base = process.env.PORTAL_INTERNAL_URL
  if (!base || !isStudyId(studyId)) return undefined
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/api/study/${encodeURIComponent(studyId)}/branding`, {
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(2000),
    })
    if (!res.ok) return undefined
    const data = await res.json()
    if (typeof data?.name !== "string" || !data.name) return undefined
    return {
      studyId,
      name: data.name,
      logoSrc: sameSitePath(data.logoSrc),
      faviconSrc: sameSitePath(data.faviconSrc),
      theme: data.theme && typeof data.theme === "object" ? data.theme : undefined,
    }
  } catch (e) {
    console.warn("Study branding unavailable", { studyId, error: e instanceof Error ? e.message : String(e) })
    return undefined
  }
}

// Images must come from this site (the CSP allows only 'self'), so accept paths only
function sameSitePath(value: unknown): string | undefined {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : undefined
}
