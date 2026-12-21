import { whoAmI } from "@/app/_lib/auth/ory/kratos"
import { participantSubject } from "@/app/_lib/auth/participant"
import { NextRequest, NextResponse } from "next/server"

const OAUTH_BASE_URL = process.env.HYDRA_ADMIN_URL

export async function POST(
  request: NextRequest, 
) {
  let oryUser: any
  let userId: string | undefined

  try {
    const resp = await whoAmI()
    if (resp.status != 200) {
      return NextResponse.json({error: {type: 'authentication', content: {message: "No user session"}}}, {status: 403})
    }
    oryUser = await resp.json()
    userId = participantSubject(oryUser.identity)
  } catch {
    return NextResponse.json({error: {type: 'authentication', content: {message: "Error decoding user session"}}}, {status: 403})
  }
  if (userId == undefined) {
    return NextResponse.json({error: {type: 'not_enrolled', content: {message: "Your account is not linked to this study yet. Please contact the study team."}}}, {status: 403})
  }

  const loginChallenge = request.nextUrl.searchParams.get('login_challenge') ?? undefined
  if (loginChallenge == undefined) {
    return NextResponse.json({'error': 'No login_challenge param provided'}, {status: 401})
  }

  const { remember } = await request.json()
  try {
    const response = await fetch(
      `${OAUTH_BASE_URL}/oauth2/auth/requests/login/accept?login_challenge=${encodeURIComponent(loginChallenge)}`,
      {
        method: 'PUT',
        body: JSON.stringify({
          subject: userId,
          remember: remember
        })
      }
    )
    return response
  } catch (error) {
    console.log(error)
  }
  return NextResponse.json({error: {type: 'unknown', content: {message: "An unknown error occured"}}}, {status: 401})
}