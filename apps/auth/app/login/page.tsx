"use server"
import { AuthCard } from '@/app/_components/authCard';
import LoginComponent from '@/app/_components/login';
import { withBasePath } from '@radar/shared/util/links';
import { createLoginFlow } from '@/lib/kratos';
import { cookies } from 'next/headers';
import { IOryLoginFlow } from '@radar/shared/types/ory';


export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {  
  const flowId = (await searchParams).flowId
  const cookieJar = await cookies()
  const csrfToken = cookieJar.getAll().find((c) => c.name.startsWith('csrf_token_'))
  let flow: IOryLoginFlow | undefined
  if ((flowId == undefined) && (csrfToken != undefined)) {
    try {
      const resp = await createLoginFlow()
      flow = await resp.json() as IOryLoginFlow
    } catch (e) {
      console.log(e)
    }
  }
  const redirectTo = (await searchParams).redirect_to?.toString() ?? withBasePath('/')

  return (
    <AuthCard>
      <LoginComponent redirectTo={redirectTo} flow={flow} />
    </AuthCard>
  )}
