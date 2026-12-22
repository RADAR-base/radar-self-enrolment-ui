import { redirect } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"

// Kratos' registration ui_url is {BASEPATH}/auth/registration; the page is /signup.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([k, v]) => (Array.isArray(v) ? v : v == null ? [] : [v]).map((x) => [k, x])),
  ).toString()
  redirect(withBasePath("/auth/signup") + (query ? `?${query}` : ""))
}
