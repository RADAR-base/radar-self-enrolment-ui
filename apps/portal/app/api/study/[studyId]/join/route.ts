import { NextRequest, NextResponse } from "next/server"
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { joinProject } from "@/lib/backend";
import { getProjectStatus } from "@/lib/study/projectStatus";
import { checkEnrolmentAnswers } from "@/lib/study/enrolment-answers";

type StudyJoinRequestBody = {
  email: string,
  password: string,
  traits: {[key: string]: any}
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string }> }
) {
  const { studyId } = await params

  const projectStatus = await getProjectStatus(studyId)
  if (projectStatus.status === 'not_found') {
    return NextResponse.json({error: 'No such project'}, {status: 404})
  }
  if (projectStatus.status === 'unavailable') {
    return NextResponse.json({error: 'Enrolment is temporarily unavailable. Please try again in a few minutes.'}, {status: 503})
  }
  if (!projectStatus.data.acceptingEnrolment) {
    return NextResponse.json({error: 'Enrolment is closed for this study'}, {status: 403})
  }

  const registery = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(studyId)
  if (protocol == undefined) {
    return NextResponse.json({error: 'No such study'}, {status: 400})
  }

  const { email, password, traits } = (await request.json().catch(() => ({}))) as Partial<StudyJoinRequestBody>

  const answers = checkEnrolmentAnswers(protocol.enrolment, traits)
  if (!answers.ok) {
    return NextResponse.json({error: answers.error}, {status: 400})
  }

  const joinResponse = await joinProject(studyId, {
    email: email ?? '',
    password: password ?? '',
    // Only which study: the answers go to the account's admin metadata, which participants can't change
    traits: {
      id: studyId,
      name: protocol.name,
      version: protocol.enrolment.version,
    },
    consent: answers.consent,
    additional: answers.additional,
  })

  if (!joinResponse.ok) {
    const errorData = await joinResponse.json().catch(() => ({ error: 'Failed to join study' }))
    return NextResponse.json(errorData, { status: joinResponse.status })
  }

  return NextResponse.json(await joinResponse.json())
}
