"use server"
import { AuthCard } from '@/app/_components/authCard';
import LoginComponent from '@/app/_components/login';
import { withBasePath } from '@radar/shared/util/links';
import { createLoginFlow, whoAmI } from '@/lib/kratos';
import { AlreadySignedIn } from '@/app/_components/alreadySignedIn';
import { cookies } from 'next/headers';
import { IOryLoginFlow } from '@radar/shared/types/ory';


async function currentSession(): Promise<any | undefined> {
  try {
    const response = await whoAmI()
    if (response.ok) return await response.json()
  } catch (e) {
    console.error("Session check failed:", e)
  }
  return undefined
}

// Only a path on this site, so the Continue link cannot lead to another site
function sameSitePath(value: string | undefined): string | undefined {
  return value && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\') ? value : undefined
}

export default async function Page({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {  
  // With a session already, say so instead of showing the sign-in form
  const session = await currentSession()
  if (session) {
    const continueTo = sameSitePath((await searchParams).redirect_to?.toString()) ?? withBasePath('/')
    return <AlreadySignedIn email={session.identity?.traits?.email} continueTo={continueTo} />
  }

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
