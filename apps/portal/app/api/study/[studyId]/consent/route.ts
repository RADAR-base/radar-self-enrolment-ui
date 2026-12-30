import { getSession, getParticipantConsent } from "@/lib/backend"
import { consentPdf } from "@/lib/consent"
import StudyProtocolRepository from "@/lib/study/protocol/repository"
import { asksForConsent } from "@/lib/study/protocol/consent"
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
      {status: 403},
    )
  }
  const session = await sessionResponse.json()

  // Participants of a study without a consent step may still have a stray record (only the
  // enrolment date, from before the wizard stopped sending it), which isn't a consent.
  const protocol = await new StudyProtocolRepository().getStudyProtocol(studyId)
  if (!asksForConsent(protocol?.enrolment)) {
    return NextResponse.json(
      {error: {type: 'not_found', content: {message: "This study doesn't ask for consent"}}},
      {status: 404},
    )
  }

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

  try {
    const pdf = await consentPdf(studyId, protocol, consentData)
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline; filename="consent.pdf"',
      },
    })
  } catch (e) {
    console.error(`Could not build the consent PDF for study ${studyId}:`, e)
    return NextResponse.json(
      {error: {type: 'server', content: {message: 'Could not create the consent PDF'}}},
      {status: 500},
    )
  }
}
