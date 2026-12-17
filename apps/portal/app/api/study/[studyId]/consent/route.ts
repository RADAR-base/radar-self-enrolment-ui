import { getSession, getParticipantConsent } from "@/lib/backend"
import { generateConsentPdf } from "@/lib/email/paprka"
import { NextRequest, NextResponse } from "next/server"
import { headers } from 'next/headers'

function parseAcceptHeader(accept: string): { type: string; q: number }[] {
  return accept
    .split(',')
    .map(entry => {
      const [type, ...params] = entry.split(';').map(p => p.trim());
      const qParam = params.find(p => p.startsWith('q='));
      const q = qParam ? parseFloat(qParam.slice(2)) : 1;
      return { type, q };
    })
    .sort((a, b) => b.q - a.q);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  const { studyId } = await params

  const sessionResponse = await getSession()
  if (!sessionResponse.ok) {
    return NextResponse.json(
      {error: {type: 'authentication', content: {message: 'No user session'}}},
      {status: sessionResponse.status === 503 ? 503 : 403},
    )
  }
  const session = await sessionResponse.json()

  const consentResponse = await getParticipantConsent(studyId, session.userId)
  if (!consentResponse.ok) {
    return NextResponse.json(
      {error: {type: 'not_found', content: {message: 'Consent data not found'}}},
      {status: 404},
    )
  }
  const consentData = await consentResponse.json()

  const acceptType = (await headers()).get('Accept')
  if (acceptType) {
    const prio = parseAcceptHeader(acceptType)[0].type
    if (prio === 'application/json') {
      return NextResponse.json(consentData)
    }
  }

  const blob = await generateConsentPdf(consentData)
  return new NextResponse(blob, { headers: { 'Content-Type': 'application/pdf' } })
}
