import { IOryRecoveryFlow, IOryErrorFlow } from "@radar/shared/types/ory"
import { createRecoveryFlow, getRecoveryFlow } from "@/lib/kratos"
import { RecoveryPageComponent } from "@/app/_components/recovery/page"
import { Container, Box } from "@mui/material"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { withBasePath } from "@radar/shared/util/links"

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

async function readFlow(resp: Response): Promise<IOryRecoveryFlow | undefined> {
  if (!resp.ok) return undefined
  const body: IOryRecoveryFlow | IOryErrorFlow = await resp.json()
  return "state" in body ? body : undefined
}

export default async function Page({
    searchParams,
  }: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
  }) {
  const sp = await searchParams
  // Kratos sends ?flow=<id> (its recovery ui_url); the app's own links used ?flowId=.
  const flowId = first(sp.flow) ?? first(sp.flowId)
  const cookieJar = await cookies()
  const csrfToken = cookieJar.getAll().find((c) => c.name.startsWith('csrf_token_'))
  let flow: IOryRecoveryFlow | undefined

  try {
    if (flowId) {
      // Resume the flow Kratos sent us to. If it expired (410) or is unknown or
      // not ours (404/403), fall through and start a fresh one.
      flow = await readFlow(await getRecoveryFlow(flowId))
    }
    if (flow === undefined && csrfToken !== undefined) {
      flow = await readFlow(await createRecoveryFlow())
    }
  } catch (e) {
    console.error("Failed to load recovery flow:", e)
  }

  if (flow === undefined) {
    redirect(withBasePath('/'))
  }

  return (
    <main>
      <Container maxWidth="lg" disableGutters>
      <Box marginTop={2} marginBottom={2} marginRight={"auto"} marginLeft={"auto"} maxWidth={600} justifySelf={'center'} width='100%'>
          <RecoveryPageComponent flow={flow}></RecoveryPageComponent>
        </Box>
      </Container>
    </main>
    )
  }
