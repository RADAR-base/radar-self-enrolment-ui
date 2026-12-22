"use client"
import { Button, Stack } from "@mui/material";
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { useState, useEffect, type JSX } from 'react';
import { withBasePath } from '@radar/shared/util/links';
import { LogoutButton } from "@/app/_components/logout";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { AuthCard, AuthLoading } from "@/app/_components/authCard";

function LoginWithCurrentAccountForm(props: {userSession: any, loginChallenge: string}) {
  const router = useRouter()
  const email = props.userSession.identity.traits.email
  return (
    <AuthCard title="Continue to the app?" subtitle={<>You&apos;re signed in as <strong>{email}</strong>.</>}>
      <Stack spacing={1.5}>
        <Button variant="contained" size="large" fullWidth onClick={() => acceptWithCurrentAccount(props.loginChallenge, router)}>
          Continue as {email}
        </Button>
        <LogoutButton label="Use a different account" fullWidth />
      </Stack>
    </AuthCard>)
}

function getUserSession(setSession: (value: any) => void) {
  fetch(withBasePath('/auth/api/ory/whoAmI'), {cache: 'no-store'}).then(
    (response) => {
      if (response.status == 200) {
        response.json().then(
          (data) => setSession(data)
        )
      } else {
        setSession(null)
      }
    }
  )
}

function createLoginFlow(loginChallenge: string, setFlow: (value: any) => void) {
  fetch(
    withBasePath('/auth/api/ory/login/browser?login_challenge=' + loginChallenge),
    {cache: 'no-store'}
  ).then((response) => {
      if (response.status == 200) {
        response.json().then(
          (data) => {
            setFlow(data)
          }
        )
      }
    }
  )
}

async function acceptWithCurrentAccount(loginChallenge: string, router: AppRouterInstance): Promise<void> {
  const response = await fetch(withBasePath(`/auth/api/oauth/login/accept?login_challenge=${loginChallenge}`),
    {
      method: 'POST',
      body: JSON.stringify({remember: true})
    }
  )
  if (response.ok) {
    const data = await response.json()
    window.location.replace(data.redirect_to)
  }
}

function userIsParticipant(userSession: any): boolean {
  return userSession?.identity?.schema_id == "subject"
}

function isEmailVerified(userSession: any): boolean {
  const email = userSession?.identity?.traits?.email
  const address = userSession?.identity?.verifiable_addresses?.find(
    (a: any) => a.value === email
  )
  return address?.verified ?? false
}


export default function Page() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const [userSession, setUserSession] = useState<any>(undefined)
  const [flow, setFlow] = useState<any>();  
  const [content, setContent] = useState<JSX.Element>(<AuthCard><AuthLoading label="Signing you in…" /></AuthCard>)

  const pathname = usePathname()
  const loginChallenge = searchParams.get('login_challenge') ?? undefined

  useEffect(() => {
    if (loginChallenge == undefined) {
      window.location.replace(withBasePath('/auth/login'))
      return
    }
    if (userSession === undefined) {
      getUserSession(setUserSession)
    } else if (userSession === null) {
      // redirect_to must carry the base path and be encoded, or the challenge's
      // own query (and the /study prefix) is lost after the password step
      const returnTo = withBasePath('/auth/oauth-login?' + searchParams.toString())
      window.location.replace(withBasePath(`/auth/login?redirect_to=${encodeURIComponent(returnTo)}`))
      // if (flow == undefined) {
      //   createLoginFlow(loginChallenge ?? '', setFlow)
      // } else {
      //   setContent(<LoginCard>
      //     <LoginComponent flow={flow}
      //         onLogin={(response?: Response) => {
      //           response?.json().then(
      //             (data) => {
      //               loginaction(redir)
      //               console.log('onLogin redir: ', data['redirect_browser_to'])
      //               router.replace(data['redirect_browser_to'])
      //             }
      //           )
      //         }}/>  
      //   </LoginCard>)
      // }
    } else {
      if (!isEmailVerified(userSession)) {
        window.location.replace(withBasePath('/auth/verification'))
        return
      }
      if (userIsParticipant(userSession)) {
        acceptWithCurrentAccount(loginChallenge, router)
        return
      }
      setContent(<LoginWithCurrentAccountForm userSession={userSession} loginChallenge={loginChallenge} />)
    }
  }, [flow, userSession])
  return content
}
