import { NextRequest, NextResponse } from "next/server"
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { getProjectStatus, joinProject } from "@/lib/backend";
import { rejectUnlessSameOriginJson } from "@radar/shared/util/sameOrigin";
import { unavailable } from "@radar/shared/util/upstream";

type Declared = { [section: string]: string[] }

/** Only the answers the study protocol declares, so callers cannot add other trait fields. */
function declaredAnswers(traits: any, declared: Declared) {
  const out: { [section: string]: { [id: string]: unknown } } = {}
  for (const [section, ids] of Object.entries(declared)) {
    const answers = traits?.[section]
    if (answers && typeof answers === 'object') {
      out[section] = Object.fromEntries(ids.filter((id) => Object.hasOwn(answers, id)).map((id) => [id, answers[id]]))
    }
  }
  return out
}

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
  const refused = rejectUnlessSameOriginJson(request)
  if (refused) return refused

  const body = await request.json().catch(() => null) as StudyJoinRequestBody | null
  if (!body || typeof body !== 'object') {
    return NextResponse.json({error: 'Invalid request body'}, {status: 400})
  }
  // Enrolment identity is the server's to set (spec §8): refuse, do not silently drop.
  if ('projects' in body || 'userId' in body || (body.traits && typeof body.traits === 'object' && ('projects' in body.traits || 'userId' in body.traits))) {
    return NextResponse.json({error: 'Study traits must not set projects or userId'}, {status: 400})
  }

  const statusResponse = await getProjectStatus(studyId)
  if (statusResponse.status === 503) return unavailable()
  if (!statusResponse.ok) {
    return NextResponse.json({error: 'No such project'}, {status: 404})
  }
  const projectStatus = await statusResponse.json()
  if (projectStatus.acceptingEnrolment !== true) {
    return NextResponse.json({error: 'Enrolment is closed for this study'}, {status: 403})
  }

  const registery = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(studyId)
  if (protocol == undefined) {
    return NextResponse.json({error: 'No such study'}, {status: 400})
  }

  const { email, password, traits } = body

  const joinResponse = await joinProject(studyId, {
    email,
    password,
    traits: {
      ...declaredAnswers(traits, {
        eligibility: protocol.enrolment.eligibility?.items?.map((i) => i.id) ?? [],
        // signature/name/date are the signed-consent record the consent form always sends (the consent PDF reads them).
        consent: [...protocol.enrolment.consent?.requiredItems ?? [], ...protocol.enrolment.consent?.optionalItems ?? []]
          .map((i) => i.id).concat(['signature', 'first_name', 'last_name', 'date']),
        additional: protocol.enrolment.additional?.items?.map((f) => f.field_name) ?? [],
      }),
      id: studyId,
      name: protocol.name,
      version: protocol.enrolment.version,
    },
  })

  if (!joinResponse.ok) {
    const errorData = await joinResponse.json().catch(() => ({ error: 'Failed to join study' }))
    return NextResponse.json(errorData, { status: joinResponse.status })
  }

  return NextResponse.json(await joinResponse.json())
}
