import { Box, Container } from '@mui/material';
import { RadarCard } from '@radar/shared/ui/card';
import LoginComponent from '@/app/_components/login';
import { safeRedirectPath, withBasePath } from '@radar/shared/util/links';
import { createLoginFlow } from '@/lib/kratos';
import { cookies } from 'next/headers';
import { IOryLoginFlow } from '@radar/shared/types/ory';


export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {  
  const flowId = (await searchParams).flowId
  const aal = (await searchParams).aal === 'aal2' ? 'aal2' as const : undefined
  const cookieJar = await cookies()
  const csrfToken = cookieJar.getAll().find((c) => c.name.startsWith('csrf_token_'))
  let flow: IOryLoginFlow | undefined
  if ((flowId == undefined) && (csrfToken != undefined)) {
    try {
      const resp = await createLoginFlow({ aal })
      flow = await resp.json() as IOryLoginFlow
    } catch (e) {
      console.log(e)
    }
  }
  const redirectTo = safeRedirectPath((await searchParams).redirect_to?.toString(), withBasePath('/'))

  return (
    <main>
      <Container maxWidth="lg" disableGutters>
        <Box marginTop={2} marginBottom={2} maxWidth={600} justifySelf={'center'} width='100%'>
          <RadarCard>
            <Box padding={4}>
              <LoginComponent redirectTo={redirectTo} flow={flow} aal={aal} />
            </Box>
          </RadarCard>
      </Box>
      </Container>
    </main>
  )}