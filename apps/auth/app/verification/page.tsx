import { completeVerificationFlow, createVerificationFlow, getVerificationFlow, whoAmI } from "@/lib/kratos"
import { getCsrfToken } from "@radar/shared/auth/util"
import { VerificationComponent } from "@/app/_components/verification"
import { Container, Box } from "@mui/material"
import { cookies, headers } from "next/headers"
import { OrySession } from "@radar/shared/auth/types"
import { redirect } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"
import { IOryVerificationFlow } from "@radar/shared/types/ory"

async function getUserSession() {
  const userResponse = await whoAmI()

  if (userResponse.ok) {
    return (await userResponse.json()) as OrySession
  }
  return undefined

}


export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ flow?: string, code?: string, flowId?: string, return_to?: string }>
}) {
  const userSession: OrySession | undefined = await getUserSession()
  if (userSession == undefined) {
    redirect(withBasePath('/'))
  }

  const cookieJar = await cookies()
  const csrfToken = cookieJar.getAll().find((c) => c.name.startsWith('csrf_token_'))
  const sp = await searchParams
  const flowId = sp.flowId ?? sp.flow
  let flow: IOryVerificationFlow | undefined

  if (csrfToken != undefined) {
    try {
      if (flowId == undefined) {
        const resp = await createVerificationFlow()
        flow = await resp.json() as IOryVerificationFlow
        let userEmail = userSession.identity.traits.email
        // A cross-site link must not be able to send verification emails on every visit (security M2).
        const crossSite = (await headers()).get('sec-fetch-site') === 'cross-site'
        if (userEmail && !crossSite) {
          const resp2 = await completeVerificationFlow(flow.id, {email: userEmail, csrf_token: getCsrfToken(flow), method: 'code'})
          if (resp2.ok) {
            flow = await resp2.json() as IOryVerificationFlow
          }
        }
      } else {
        const resp = await getVerificationFlow(flowId.toString())
        flow = await resp.json() as IOryVerificationFlow
      }
    } catch (e) {
      console.log(e)
    }
  }

  return (
    <main>
      <Container maxWidth="lg" disableGutters>
        <Box marginTop={2} marginBottom={2} maxWidth={600} justifySelf={'center'} width='100%'>
          <VerificationComponent flow={flow} returnTo={sp.return_to} />
        </Box>
      </Container>
    </main>
    )
  }