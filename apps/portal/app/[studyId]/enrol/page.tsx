"use server"
import { Suspense } from 'react';
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { RadarCard } from '@radar/shared/ui/card';
import { EnrolmentContent } from '@/_ui/enrolment/enrolment.component';
import { Box, Container } from '@mui/material';

import { notFound, redirect } from 'next/navigation'
import { withBasePath } from '@radar/shared/util/links';
import { getProjectStatus } from '@/lib/study/projectStatus';
import { getSession } from '@/lib/backend';
import { Typography } from '@mui/material';

export default async function Page(props: { params: Promise<{ studyId: string }> }) {
  const params = await props.params;
  const sessionResponse = await getSession()
  if (sessionResponse.ok) {redirect(withBasePath(`/${params.studyId}/portal`))}

  const projectResult = await getProjectStatus(params.studyId)
  if (projectResult.status === 'not_found' || (projectResult.status === 'found' && !projectResult.data.acceptingEnrolment)) {
    return (
      <main>
        <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}}
              display="flex"
              justifyContent="center"
              alignItems="center">
          <Container maxWidth="lg" disableGutters>
            <RadarCard>
              <Box sx={{ p: 4, textAlign: 'center' }}>
                <Typography variant="h4" gutterBottom>Enrolment Closed</Typography>
                <Typography variant="body1">This study is not currently accepting new participants.</Typography>
              </Box>
            </RadarCard>
          </Container>
        </Box>
      </main>
    )
  }

  var registery: StudyProtocolRepository = new StudyProtocolRepository()
  const protocol = await registery.getStudyProtocol(params.studyId)
  if (protocol == undefined) {
    notFound()
  }
  return (
    <main>
      <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}}
            display="flex"
            justifyContent="center"
            alignItems="center">
        <Container maxWidth="lg" disableGutters>
          <RadarCard>
            <Suspense>
              <EnrolmentContent studyProtocol={protocol}/>
            </Suspense>
          </RadarCard>
        </Container>
      </Box>
    </main>
  )
}