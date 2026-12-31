import { cookies } from "next/headers"
import { NextRequest, NextResponse } from "next/server"
import { withBasePath } from "@radar/shared/util/links"
import { getSession } from "@/lib/backend"
import { getRestSourceRegistration, makeRestSourceUser } from "@/lib/connect/rsa/authorizer"
import { isDelegateMode } from "@/lib/mode"
import { connectLinks, directLink } from "@/lib/connect/rsa/authLink"

/**
 * Same-origin path the provider returns the user to after authorising. A value
 * starting with '//' is protocol-relative and would send the user to another host.
 */
function safeReturnPath(request: NextRequest, studyId: string, sourceType: string): string {
  const requested = request.nextUrl.searchParams.get('redirect_uri')
  const safe = requested && /^\/(?!\/)/.test(requested) ? requested : null
  return withBasePath(safe ?? `/${studyId}/portal/connect?success=${sourceType}`)
}

const failure = (message: string) => new NextResponse(message, { status: 500 })

/** Directly with rest-sources-authorizer, using the participant's token. */
async function registrationDirect(token: string, userId: string, studyId: string, sourceType: string) {
  const rsaUserId = await makeRestSourceUser(token, userId, studyId, sourceType)
  if (rsaUserId == null) return failure('Could not create or get Rest Source Auth user')
  return (await getRestSourceRegistration(token, rsaUserId)) ?? failure('Could not get authorization link')
}

/**
 * Through platform-backend, which registers the participant with rest-sources-authorizer using
 * the study's settings (data period) and passes the registration back.
 */
async function registrationDelegate(token: string, userId: string, studyId: string, sourceType: string) {
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
  }
  const basePath = `${process.env.PLATFORM_BACKEND_URL}/sources/projects/${encodeURIComponent(studyId)}/participants/${encodeURIComponent(userId)}/devices/${encodeURIComponent(sourceType)}`

  const createRes = await fetch(basePath, { method: 'POST', headers })
  // 409: registered before (e.g. reconnecting a device), which is fine
  if (!createRes.ok && createRes.status !== 409) {
    console.error('Failed to create RSA user:', await createRes.text())
    return failure('Could not create or get Rest Source Auth user')
  }
  const authRes = await fetch(`${basePath}/authorize`, { method: 'POST', headers, body: '{}' })
  if (!authRes.ok) {
    console.error('Failed to get auth link:', await authRes.text())
    return failure('Could not get authorization link')
  }
  return (await authRes.json().catch(() => null)) ?? failure('Could not get authorization link')
}

/**
 * Starts connecting a device (?device=<rest-sources source type>). With format=json, returns the
 * links for the portal's connect page (see app/_ui/portal/connectStart.tsx); otherwise sends the
 * participant on directly.
 */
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

  const registration = isDelegateMode()
    ? await registrationDelegate(token.value, mpLogin, study.id, sourceType)
    : await registrationDirect(token.value, mpLogin, study.id, sourceType)
  if (registration instanceof NextResponse) return registration

  const returnTo = safeReturnPath(request, study.id, sourceType)
  const links = connectLinks(registration, process.env.RSA_FRONTEND_URL, returnTo)
  if (request.nextUrl.searchParams.get('format') === 'json') {
    return NextResponse.json({ ...links, returnTo })
  }
  const link = directLink(links)
  return link ? NextResponse.redirect(new URL(link)) : failure('No authorization URL returned')
}
