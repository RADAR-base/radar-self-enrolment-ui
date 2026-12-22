import { redirect } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"

type SearchParams = Promise<Record<string, string | string[] | undefined>>

/**
 * Redirects a URL that Kratos is configured with ({BASEPATH}/recovery,
 * /account/settings, /error) to the auth app, keeping the query (e.g. ?flow=).
 */
export async function redirectToAuth(authPath: string, searchParams: SearchParams): Promise<never> {
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([k, v]) => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => [k, x])),
  ).toString()
  redirect(withBasePath(`/auth${authPath}`) + (query ? `?${query}` : ""))
}
