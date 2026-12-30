import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { withBasePath } from "@radar/shared/util/links"
import { getSession } from "@/lib/backend"
import { getRestSourceAuthLink, makeRestSourceUser } from "@/lib/connect/rsa/authorizer"
import { isDelegateMode } from "@/lib/mode"
import { delegateAuthLink } from "@/lib/connect/rsa/authLink"

/**
 * Same-origin path the provider returns the user to after authorising. A value
 * starting with '//' is protocol-relative and would send the user to another host.
 */
function safeReturnPath(request: NextRequest, studyId: string, sourceType: string): string {
  const requested = request.nextUrl.searchParams.get('redirect_uri')
  const safe = requested && /^\/(?!\/)/.test(requested) ? requested : null
  return withBasePath(safe ?? `/${studyId}/portal/connect?success=${sourceType}`)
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

/**
 * Through platform-backend, which registers the participant with rest-sources-authorizer using
 * the study's settings (data period) and passes the registration back.
 */
async function authLinkDelegate(token: string, userId: string, studyId: string, sourceType: string, returnTo: string) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  }
  const basePath = `${process.env.PLATFORM_BACKEND_URL}/sources/projects/${encodeURIComponent(studyId)}/participants/${encodeURIComponent(userId)}/devices/${encodeURIComponent(sourceType)}`

  const createRes = await fetch(basePath, { method: 'POST', headers })
  // 409: registered before (e.g. reconnecting a device), which is fine
  if (!createRes.ok && createRes.status !== 409) {
    console.error('Failed to create RSA user:', await createRes.text())
    return new NextResponse('Could not create or get Rest Source Auth user', { status: 500 })
  }
  const authRes = await fetch(`${basePath}/authorize`, { method: 'POST', headers, body: '{}' })
  if (!authRes.ok) {
    console.error('Failed to get auth link:', await authRes.text())
    return new NextResponse('Could not get authorization link', { status: 500 })
  }
  // The authorizer's sign-in page (back to the portal afterwards), else the provider's own
  const authUrl = delegateAuthLink(await authRes.json().catch(() => null), process.env.RSA_FRONTEND_URL, returnTo)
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
  if (!sessionResponse.ok) {
    return new NextResponse('No user session', { status: 403 })
  }
  const session = await sessionResponse.json()
  const study = session?.projects?.[0]
  if (!study?.id) {
    return new NextResponse('User is not enrolled in a study', { status: 403 })
  }
  // Devices are registered for the participant's Management Portal login, the subject of their tokens
  const mpLogin: unknown = session?.mpLogin
  if (typeof mpLogin !== 'string' || mpLogin === '') {
    return new NextResponse('Your account is still being set up. Try again in a few minutes.', { status: 403 })
  }

  return isDelegateMode()
    ? authLinkDelegate(token.value, mpLogin, study.id, sourceType, safeReturnPath(request, study.id, sourceType))
    : authLinkDirect(token.value, mpLogin, study.id, sourceType, safeReturnPath(request, study.id, sourceType))
}
