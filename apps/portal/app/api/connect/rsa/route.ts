import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { safeRedirectPath, withBasePath } from "@radar/shared/util/links"
import { unavailable } from "@radar/shared/util/upstream"
import { getSession } from "@/lib/backend"
import { getRestSourceAuthLink, makeRestSourceUser, RSA_UNAVAILABLE } from "@/lib/connect/rsa/authorizer"
import { notAvailable } from "@/lib/backend.delegate"
import { isDelegateMode } from "@/lib/mode"

/** Same-origin path the provider returns the user to after authorising (see safeRedirectPath). */
function safeReturnPath(request: NextRequest, studyId: string, sourceType: string): string {
  const safe = safeRedirectPath(request.nextUrl.searchParams.get('redirect_uri'), '')
  return withBasePath(safe || `/${studyId}/portal/connect?success=${sourceType}`)
}

async function authLinkDirect(token: string, userId: string, studyId: string, sourceType: string, returnTo: string) {
  const rsaUserId = await makeRestSourceUser(token, userId, studyId, sourceType)
  if (rsaUserId === RSA_UNAVAILABLE) return unavailable()
  if (rsaUserId == null) {
    return new NextResponse('Could not create or get Rest Source Auth user', { status: 500 })
  }
  const authLink = await getRestSourceAuthLink(token, rsaUserId, returnTo)
  if (authLink === RSA_UNAVAILABLE) return unavailable()
  if (!authLink) {
    return new NextResponse('Could not get authorization link', { status: 500 })
  }
  return NextResponse.redirect(new URL(authLink))
}

export async function GET(request: NextRequest) {
  // platform-backend's /sources endpoints are not in project 1 (R55).
  if (isDelegateMode()) return notAvailable()
  const sourceType = request.nextUrl.searchParams.get('device')
  if (!sourceType) {
    return new NextResponse('A device search parameter must be specified', { status: 400 })
  }
  const token = (await cookies()).get('sep_access_token')
  if (!token) {
    return new NextResponse('Invalid access token', { status: 401 })
  }
  const sessionResponse = await getSession()
  if (sessionResponse.status === 503) return unavailable()
  if (!sessionResponse.ok) {
    return new NextResponse('No user session', { status: 403 })
  }
  // The session's projects come from ManagementPortal (metadata_public), not editable traits.
  const projects: { id?: string, userId?: string }[] = (await sessionResponse.json())?.projects ?? []
  const requested = request.nextUrl.searchParams.get('study')
  const studyId = requested ?? (projects.length === 1 ? projects[0]?.id : undefined)
  if (!studyId) {
    return new NextResponse('A study search parameter must be specified', { status: projects.length ? 400 : 403 })
  }
  const study = projects.find((p) => p?.id === studyId)
  if (!study?.userId) {
    return new NextResponse('You are not a participant in this study', { status: 403 })
  }

  return authLinkDirect(token.value, study.userId, studyId, sourceType, safeReturnPath(request, studyId, sourceType))
}
