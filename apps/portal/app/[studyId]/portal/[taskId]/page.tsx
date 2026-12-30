"use server"
import { Box, Container } from '@mui/material';
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { ArmtDefinitionRepository } from '@/lib/armt/repository/repository';
import { ArmtContent } from '@/_ui/components/form/pageContent';
import { RadarCard } from '@radar/shared/ui/card';
import { notFound } from 'next/navigation';
import { getSession, getStudyTask } from '@/lib/backend';
import { taskAnswers } from '@/lib/study/tasks/completion';


async function getTask(studyId: string, taskId: string) {
  const sessionResponse = await getSession()
  if (!sessionResponse.ok) return undefined
  const session = await sessionResponse.json()

  const taskResponse = await getStudyTask(studyId, session.userId, taskId)
  if (!taskResponse.ok) return undefined
  return await taskResponse.json()
}

export default async function Page(props: { params: Promise<{ studyId: string, taskId: string}> }) {
  const params = await props.params;
  const registery: StudyProtocolRepository = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(params.studyId)
  if (protocol == undefined) { notFound() }

  const armtRepo = new ArmtDefinitionRepository(protocol)
  const armtDef = await armtRepo.getDefinition(params.taskId)
  if (armtDef == undefined) { return notFound() }

  const taskResponse = await getTask(params.studyId, params.taskId)
  // A completed task is shown read-only; its answers only when they were kept here
  const answers = taskAnswers(taskResponse)
  return (
    <main>
      <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}} 
            style={{marginLeft: "min(4, calc(100vw - 100%))"}}
            display="flex"
            justifyContent="center"
            alignItems="center">
        <Container maxWidth="lg" disableGutters>
          <RadarCard>
            <ArmtContent 
              studyId={params.studyId} taskId={params.taskId}
              redcapDef={armtDef} disabled={taskResponse != undefined} 
              initialResponse={answers ? { ...taskResponse, answers } : undefined}
            />
          </RadarCard>
        </Container>
      </Box>
    </main>
  )
}