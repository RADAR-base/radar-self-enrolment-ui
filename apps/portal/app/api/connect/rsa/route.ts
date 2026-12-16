import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { safeRedirectPath, withBasePath } from "@radar/shared/util/links"
import { unavailable, upstreamFetch } from "@radar/shared/util/upstream"
import { getSession } from "@/lib/backend"
import { getRestSourceAuthLink, makeRestSourceUser } from "@/lib/connect/rsa/authorizer"
import { isDelegateMode } from "@/lib/mode"

/** Same-origin path the provider returns the user to after authorising (see safeRedirectPath). */
function safeReturnPath(request: NextRequest, studyId: string, sourceType: string): string {
  const safe = safeRedirectPath(request.nextUrl.searchParams.get('redirect_uri'), '')
  return withBasePath(safe || `/${studyId}/portal/connect?success=${sourceType}`)
}

async function authLinkDirect(token: string, userId: string, studyId: string, sourceType: string, returnTo: string) {
  const rsaUserId = await makeRestSourceUser(token, userId, studyId, sourceType)
  if (rsaUserId == null) {
    return new NextResponse('Could not create or get Rest Source Auth user', { status: 500 })
  }
  const authLink = await getRestSourceAuthLink(token, rsaUserId, returnTo)
  if (!authLink) {
    return new NextResponse('Could not get authorization link', { status: 500 })
  }
  return NextResponse.redirect(new URL(authLink))
}

async function authLinkDelegate(token: string, userId: string, studyId: string, sourceType: string) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  }
  const basePath = `${process.env.PLATFORM_BACKEND_URL}/sources/projects/${encodeURIComponent(studyId)}/participants/${encodeURIComponent(userId)}/devices/${encodeURIComponent(sourceType)}`

  const createRes = await upstreamFetch(basePath, { method: 'POST', headers })
  if (createRes.status === 503) return unavailable()
  if (!createRes.ok) {
    console.error('Failed to create RSA user:', await createRes.text())
    return new NextResponse('Could not create or get Rest Source Auth user', { status: 500 })
  }
  const device = await createRes.json()

  const authRes = await upstreamFetch(`${basePath}/authorize`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ userId: device.id, sourceType: device.sourceType }),
  })
  if (authRes.status === 503) return unavailable()
  if (!authRes.ok) {
    console.error('Failed to get auth link:', await authRes.text())
    return new NextResponse('Could not get authorization link', { status: 500 })
  }
  const { authUrl } = await authRes.json()
  if (!authUrl) {
    return new NextResponse('No authorization URL returned', { status: 500 })
  }
  return NextResponse.redirect(new URL(authUrl))
}

export async function GET(request: NextRequest) {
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

  return isDelegateMode()
    ? authLinkDelegate(token.value, study.userId, studyId, sourceType)
    : authLinkDirect(token.value, study.userId, studyId, sourceType, safeReturnPath(request, studyId, sourceType))
}
