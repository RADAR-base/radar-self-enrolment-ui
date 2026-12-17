import { NextRequest, NextResponse } from "next/server"
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { ArmtDefinitionRepository } from '@/lib/armt/repository/repository';
import { schemaFromDefinition } from "@/lib/armt/validation/parser";
import fromRedcapDefinition from "@/lib/armt/definition/fromRedcapDefinition";
import { getSession, getStudyTask, submitStudyTask } from "@/lib/backend";
import { ActiveTaskResponse } from "@/lib/armt/response/response.interface";
import { rejectUnlessSameOriginJson } from "@radar/shared/util/sameOrigin";
import { unavailable } from "@radar/shared/util/upstream";

const saveFailed = (resp: Response) => resp.status === 503
  ? unavailable()
  : NextResponse.json({error: {type: 'server', content: 'Failed to submit task'}}, {status: 500})

async function getProtocolAndAuth(studyId: string) {
  const repository = new StudyProtocolRepository()
  const protocol = await repository.getStudyProtocol(studyId)
  if (!protocol) {
    return { error: NextResponse.json({error: {type: 'request', content: 'No such study exists'}}, {status: 400}) }
  }
  const sessionResponse = await getSession()
  if (!sessionResponse.ok) {
    return { error: NextResponse.json(
      {error: {type: 'authentication', content: {message: 'No user session'}}},
      {status: sessionResponse.status === 503 ? 503 : 403},
    )}
  }
  const session = await sessionResponse.json()
  return { protocol, userId: session.userId }
}

async function buildTaskData(
  protocol: any,
  taskId: string,
  values: any,
): Promise<ActiveTaskResponse | NextResponse> {
  const taskProtocol = protocol.protocols.find((e: any) => e.id === taskId)
  if (!taskProtocol) {
    return NextResponse.json({error: {type: 'request', content: 'No such task'}}, {status: 400})
  }

  if (taskProtocol.metadata.type === "redcap_local") {
    const armtRepo = new ArmtDefinitionRepository(protocol)
    const redcapDef = await armtRepo.getDefinition(taskId)
    if (!redcapDef) {
      return NextResponse.json({error: {type: 'request', content: 'No such task'}}, {status: 400})
    }
    const armtDef = fromRedcapDefinition(redcapDef)
    const schema = schemaFromDefinition(armtDef)
    try {
      await schema.validate(values, { context: values })
    } catch (error) {
      return NextResponse.json({error: {type: 'validation', content: error}}, {status: 400})
    }
    return {
      id: armtDef.id,
      name: armtDef.name,
      time: Date.now(),
      version: '',
      answers: Object.fromEntries(
        armtDef.items
          .filter((item: any) => item.content.fieldType !== 'descriptive')
          .map((item: any) => [item.content.id, values[item.content.id]])
      ),
    }
  }

  return { id: taskId, name: taskId, time: Date.now(), version: '', answers: values }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string, taskId: string }> }
) {
  const { studyId, taskId } = await params
  const ctx = await getProtocolAndAuth(studyId)
  if ('error' in ctx) return ctx.error

  const taskResponse = await getStudyTask(studyId, ctx.userId, taskId)
  if (!taskResponse.ok) return NextResponse.json(null)
  return NextResponse.json(await taskResponse.json())
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string, taskId: string }> }
) {
  const { studyId, taskId } = await params
  const refused = rejectUnlessSameOriginJson(request)
  if (refused) return refused
  const ctx = await getProtocolAndAuth(studyId)
  if ('error' in ctx) return ctx.error

  const values = await request.json()
  const result = await buildTaskData(ctx.protocol, taskId, values)
  if (result instanceof NextResponse) return result

  const resp = await submitStudyTask(studyId, ctx.userId, taskId, result)
  if (!resp.ok) return saveFailed(resp)
  return new NextResponse(null, { status: 200 })
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ studyId: string, taskId: string }> }
) {
  const { studyId, taskId } = await params
  const refused = rejectUnlessSameOriginJson(request)
  if (refused) return refused
  const ctx = await getProtocolAndAuth(studyId)
  if ('error' in ctx) return ctx.error

  const taskResponse = await getStudyTask(studyId, ctx.userId, taskId)
  if (taskResponse.status === 503) return unavailable()
  const previousValues = taskResponse.ok ? (await taskResponse.json())?.answers ?? {} : {}
  const newValues = await request.json()
  const merged = { ...previousValues, ...newValues }

  const result = await buildTaskData(ctx.protocol, taskId, merged)
  if (result instanceof NextResponse) return result

  const resp = await submitStudyTask(studyId, ctx.userId, taskId, result)
  if (!resp.ok) return saveFailed(resp)
  return new NextResponse(null, { status: 200 })
}
