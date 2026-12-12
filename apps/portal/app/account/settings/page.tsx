import { redirectToAuth } from "@/lib/util/legacyRedirect"

// Kratos is configured with {BASEPATH}/account/settings; the page lives in the auth app.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return redirectToAuth("/account/settings", searchParams)
}
