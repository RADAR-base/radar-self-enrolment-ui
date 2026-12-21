"use server"
import { IOrySettingsFlow } from '@radar/shared/types/ory';
import { createSettingsFlow, getSettingsFlow } from '@/lib/kratos';
import SettingsComponent from '@/app/_components/settings';
import { AuthCard } from '@/app/_components/authCard';
import { withBasePath } from '@radar/shared/util/links';
import { cookies } from 'next/headers';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>
}) {  
  const flowId = (await searchParams).flow
  const cookieJar = await cookies()
  const csrfToken = cookieJar.getAll().find((c) => c.name.startsWith('csrf_token_'))
  let flow: IOrySettingsFlow | undefined

  if (csrfToken != undefined) {
    if (flowId == undefined) {
      try {
        const resp = await createSettingsFlow()
        flow = await resp.json() as IOrySettingsFlow
      } catch (e) {
        console.log(e)
      }
    } else {
      const resp = await getSettingsFlow(flowId)
      flow = await resp.json() as IOrySettingsFlow
    }
  }

  return (
    <AuthCard>
      <SettingsComponent flow={flow} redirectTo={withBasePath('/auth/account/settings/success')} />
    </AuthCard>
  )
}
