import { NextRequest, NextResponse } from "next/server"
import { getSession, isParticipant } from "@/lib/session"
import { getConsentRequest, acceptConsentRequest, rejectConsentRequest } from "@/lib/hydra"
import { buildClaimsFromKeto } from "@/lib/keto"

function getUserId(session: any): string {
  if (session.schemaId === "subject") {
    const projects: any[] = session.identity?.traits?.projects ?? []
    return projects[0]?.userId ?? session.kratosId
  }
  return session.kratosId
}

export async function GET(request: NextRequest) {
  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent_challenge param" }, { status: 400 })
  }
  return getConsentRequest(consentChallenge)
}

export async function POST(request: NextRequest) {
  const session = await getSession()
  if (!session) {
    return NextResponse.json(
      { error: { type: "authentication", content: { message: "No user session" } } },
      { status: 403 },
    )
  }

  const consentChallenge = request.nextUrl.searchParams.get("consent_challenge")
  if (!consentChallenge) {
    return NextResponse.json({ error: "No consent_challenge param" }, { status: 400 })
  }

  const { consentAction, grantScope, remember } = await request.json()
  if (!consentAction) {
    return NextResponse.json({ error: "Missing consentAction" }, { status: 400 })
  }

  if (consentAction !== "accept") {
    const res = await rejectConsentRequest(consentChallenge)
    return NextResponse.json(await res.json())
  }

  // Fetch consent request to get requested_access_token_audience
  const consentReqRes = await getConsentRequest(consentChallenge)
  const consentReq = await consentReqRes.json()
  const grantAccessTokenAudience = consentReq.requested_access_token_audience

  // Build claims from Keto relationships
  const userId = getUserId(session)
  const claims = await buildClaimsFromKeto(session.kratosId)

  const tokenSession = {
    access_token: {
      roles: claims.roles,
      scope: grantScope,
      authorities: claims.authorities,
      sources: claims.sources,
      user_name: session.identity?.metadata_public?.mp_login,
      kratos_id: session.kratosId,
    },
    id_token: {
      email: session.identity?.traits?.email,
      roles: claims.roles,
      authorities: claims.authorities,
    },
  }

  const result = await acceptConsentRequest(consentChallenge, {
    grant_scope: grantScope,
    grant_access_token_audience: grantAccessTokenAudience,
    session: tokenSession,
    remember: Boolean(remember),
    remember_for: 3600,
  })

  return NextResponse.json(result)
}
