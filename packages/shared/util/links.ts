export function isAbsolutePath(path: string): boolean {
  return path.startsWith("/") || /^\w+:/.test(path);
}

/** Normalises "study", "/study/" etc. to "/study"; empty stays "". */
export function normaliseBasePath(value: string | undefined): string {
  const trimmed = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
}

/**
 * Server-side base path, read at runtime. NEXT_PUBLIC_BASEPATH wins; the Helm
 * chart sets BASEPATH (e.g. "study").
 */
export function basePathFromEnv(): string {
  return normaliseBasePath(process.env.NEXT_PUBLIC_BASEPATH || process.env.BASEPATH);
}

export function getBasePath(): string {
  if (typeof window !== 'undefined') {
    // Set by each app's root layout from the server's runtime configuration.
    return (window as any).__BASE_PATH__ ?? ''
  }
  return basePathFromEnv()
}

export function withBasePath(path: string): string {
  if (path.at(0) == '/') {
    return getBasePath() + path
  }
  return path
}

const REDIRECT_BASE = 'http://redirect.invalid'
const UNSAFE = /[\x00-\x20\x7f\\]/

/**
 * A redirect target taken from a request (redirect_to, return_to, redirect_uri) if it is a
 * same-origin path, else the fallback. Browsers strip tab/newline/CR inside URLs ("/\t/evil"
 * becomes "//evil"), so whitespace, control characters and backslashes, raw or percent-encoded,
 * are refused; the value must resolve to our own origin, and dot segments must not normalise
 * to a protocol-relative "//host".
 */
export function safeRedirectPath(value: string | undefined | null, fallback: string): string {
  if (!value || !value.startsWith('/')) return fallback
  try {
    if (UNSAFE.test(value) || UNSAFE.test(decodeURIComponent(value))) return fallback
    if (/^\/\//.test(decodeURIComponent(value))) return fallback
    const url = new URL(value, REDIRECT_BASE)
    if (url.origin !== REDIRECT_BASE) return fallback
    if (/^\/[/\\]/.test(url.pathname)) return fallback
    return url.pathname + url.search + url.hash
  } catch {
    return fallback
  }
}
