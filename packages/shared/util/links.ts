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

/** Auth app sign-in URL that returns to the study portal (or `returnPath`) afterwards. */
export function studyLoginUrl(studyId: string, returnPath: string = `/${studyId}/portal`): string {
  return withBasePath(`/auth/login?redirect_to=${encodeURIComponent(withBasePath(returnPath))}`)
}
