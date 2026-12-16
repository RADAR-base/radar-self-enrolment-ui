import 'server-only'
import { cookies } from "next/headers"

export async function getCookieString(): Promise<string> {
  return (await cookies()).getAll().map((c) => `${c.name}=${c.value}`).join("; ")
}

export async function setCookiesFromResponse(res: Response): Promise<void> {
  const cookieJar = await cookies()
  const setCookieHeaders = res.headers.getSetCookie?.() ?? []

  for (const raw of setCookieHeaders) {
    const [nameValue, ...optionParts] = raw.split(";")
    const eqIdx = nameValue.indexOf("=")
    if (eqIdx === -1) continue

    const name = nameValue.slice(0, eqIdx).trim()
    const value = nameValue.slice(eqIdx + 1).trim()

    const options: Record<string, any> = {}
    for (const part of optionParts) {
      const trimmed = part.trim()
      const sepIdx = trimmed.indexOf("=")
      if (sepIdx === -1) {
        const key = trimmed.toLowerCase().replace(/-/g, "")
        if (key === "httponly") options.httpOnly = true
        else if (key === "secure") options.secure = true
      } else {
        const key = trimmed.slice(0, sepIdx).trim().toLowerCase().replace(/-/g, "")
        const val = trimmed.slice(sepIdx + 1).trim()
        if (key === "path") options.path = val
        else if (key === "domain") options.domain = val
        else if (key === "maxage") options.maxAge = parseInt(val, 10)
        else if (key === "samesite") options.sameSite = val.toLowerCase()
      }
    }

    try {
      cookieJar.set(name, value, options)
    } catch {
      // Server Components cannot set cookies (only Route Handlers and Server
      // Actions can). Pages that create Kratos flows land here; the browser
      // already holds the CSRF cookie in that case, so skipping is safe.
    }
  }
}
