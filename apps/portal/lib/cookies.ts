import { cookies } from "next/headers"

// Splits at the first '=' only: cookie values (e.g. Kratos sessions) may contain '='.
function splitPair(s: string): [string, string | undefined] {
  const eq = s.indexOf('=')
  return eq === -1 ? [s.trim(), undefined] : [s.slice(0, eq).trim(), s.slice(eq + 1).trim()]
}

export function parseSetCookie(c: string): [string, string, {[key: string]: string | boolean}] {
  const split = c.split(';')
  const [name, value] = splitPair(split[0])
  const opts = Object.fromEntries(split.slice(1).map(
    (opt) => {
      const [rawKey, val] = splitPair(opt)
      const key = rawKey.charAt(0).toLowerCase() + rawKey.slice(1).replaceAll('-', '')
      return [key, val ?? true]
    }
  ))
  return [name, value ?? '', opts]
}

/** Copies an upstream response's Set-Cookie headers onto this response. */
export async function setCookies(res: Response) {
  const cookieJar = await cookies()
  for (const c of res.headers.getSetCookie()) {
    const [name, rawValue, opts] = parseSetCookie(c)
    // Values from another Next app arrive URL-encoded; cookieJar.set encodes again,
    // so decode first or the browser stores a double-encoded (unusable) value.
    let value = rawValue
    try { value = decodeURIComponent(rawValue) } catch { /* not encoded */ }
    const options: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(opts)) {
      if (key === 'expires') {
        const date = new Date(String(val))
        if (!isNaN(date.getTime())) options.expires = date
      } else if (key === 'maxAge') {
        options.maxAge = Number(val)
      } else if (key === 'sameSite') {
        options.sameSite = String(val).toLowerCase()
      } else {
        options[key] = val
      }
    }
    cookieJar.set(name, value, options)
  }
}
