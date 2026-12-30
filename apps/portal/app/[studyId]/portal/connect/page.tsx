"use server"
import { Box, Container } from '@mui/material';
import { DevicesPanel } from '@/_ui/portal/devicesPanel';
import { getSession, getStudyTask } from '@/lib/backend';
import { taskAnswers } from '@/lib/study/tasks/completion';


export default async function Page(props: { params: Promise<{ studyId: string}> }) {
  const params = await props.params;

  async function fetchDeviceStatus(studyId: string): Promise<{[key: string]: boolean} | undefined> {
    const sessionResponse = await getSession()
    if (!sessionResponse.ok) return undefined
    const session = await sessionResponse.json()

    const taskResponse = await getStudyTask(studyId, session.userId, 'connect')
    if (!taskResponse.ok) return undefined
    return taskAnswers(await taskResponse.json()) as {[key: string]: boolean} | undefined
  }

  const deviceStatuses = await fetchDeviceStatus(params.studyId)

  return (
    <main>
      <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}}
            style={{marginLeft: "min(4, calc(100vw - 100%))"}}
            display="flex"
            justifyContent="center"
            alignItems="center">
        <Container maxWidth="lg" disableGutters>
          <DevicesPanel deviceStatuses={deviceStatuses} />
        </Container>
      </Box>
    </main>
  )
}
