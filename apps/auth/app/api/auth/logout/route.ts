import { NextRequest } from "next/server"
import { rejectUnlessSameOriginJson } from "@radar/shared/util/sameOrigin"
import { logoutCurrentUser } from "@/lib/logout"

/** POST only, same-origin JSON (R65): a cross-site link or form cannot sign the user out. */
export async function POST(request: NextRequest) {
  return rejectUnlessSameOriginJson(request) ??
    logoutCurrentUser(request.nextUrl.searchParams.get("logout_challenge") ?? undefined)
}
