import { Suspense } from 'react';
import StudyProtocolRepository from '@/lib/study/protocol/repository';
import { RadarCard } from '@radar/shared/ui/card';
import { EnrolmentContent } from '@/_ui/enrolment/enrolment.component';
import { Box, Container } from '@mui/material';

import { notFound, redirect } from 'next/navigation'
import { withBasePath } from '@radar/shared/util/links';
import { getProjectStatus } from '@/lib/study/projectStatus';
import { getSession } from '@/lib/backend';
import { StudyClosedNotice, UnavailableNotice } from '@radar/shared/ui/refusal';
import { studyContact } from '@/lib/study/contact';

export default async function Page(props: { params: Promise<{ studyId: string }> }) {
  const params = await props.params;
  const sessionResponse = await getSession()
  if (sessionResponse.ok) {redirect(withBasePath(`/${params.studyId}/portal`))}

  const projectResult = await getProjectStatus(params.studyId)
  const refused = projectResult.status === 'unavailable'
    ? <UnavailableNotice retryHref={withBasePath(`/${params.studyId}/enrol`)} />
    : (projectResult.status === 'not_found' || projectResult.data.acceptingEnrolment !== true)
      ? <StudyClosedNotice role="alert" studyHref={withBasePath(`/${params.studyId}`)}
          contact={studyContact(await new StudyProtocolRepository().getStudyProtocol(params.studyId))} />
      : undefined
  if (refused) {
    return (
      <main>
        <Box sx={{ flexGrow: 1, margin: {xs: 0, sm: 2}}}
              display="flex"
              justifyContent="center"
              alignItems="center">
          <Container maxWidth="sm" disableGutters>
            <Box sx={{ p: 4 }}>{refused}</Box>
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