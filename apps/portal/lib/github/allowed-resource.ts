/**
 * Which URLs /api/github will fetch: files in the study definitions repository (any branch or
 * commit) on raw.githubusercontent.com. Anything else is refused, so the route can't be used to
 * serve arbitrary GitHub content from the portal's origin.
 */
export function definitionsResourceUrl(url: string, org: string, repo: string): URL | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "raw.githubusercontent.com") return null
  if (parsed.username || parsed.password || parsed.port) return null
  // The URL parser has already resolved any ../ segments. GitHub names are case-insensitive.
  const [, owner, name, ...rest] = parsed.pathname.split("/")
  if (owner?.toLowerCase() !== org.toLowerCase() || name?.toLowerCase() !== repo.toLowerCase()) return null
  // At least a ref and a file name
  if (rest.length < 2 || rest.some((s) => s === "")) return null
  return parsed
}
