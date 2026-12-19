"use client"
import { Box, Button, Typography } from "@mui/material";
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

import { useState, useEffect, type JSX } from 'react';
import { withBasePath } from '@radar/shared/util/links';
import { LogoutButton } from "@/app/_components/logout";
import { AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { RadarCard } from "@radar/shared/ui/card";
import { NotEnrolledNotice, UnavailableNotice } from "@radar/shared/ui/refusal";

type AcceptFailure = 'not_enrolled' | 'unavailable'

/** Every failed accept says something: never an empty card (R80). */
function Failure({ failure }: { failure: AcceptFailure }) {
  return failure === 'not_enrolled'
    ? <NotEnrolledNotice />
    : <UnavailableNotice retryHref={typeof window === 'undefined' ? undefined : window.location.href} />
}

function LoginWithCurrentAccountForm(props: {userSession: any, loginChallenge: string}) {
  const router = useRouter()
  const [failure, setFailure] = useState<AcceptFailure | undefined>(undefined)
  return (      
    <Box 
      display="flex"
      height={'100%'}
      flexDirection={'column'}
      gap={2}
      p={4}>
      <Typography variant="h2">Login</Typography>
      <Typography>Log in to [app] as {props.userSession.identity.traits.email}</Typography>
      {failure && <Failure failure={failure} />}
      <Button onClick={async () => setFailure(await acceptWithCurrentAccount(props.loginChallenge, router))}>Sign in</Button>
      <LogoutButton />
    </Box>)
}

// null: signed out; 'unavailable': Kratos or the auth app did not answer, which is not "please sign in".
function getUserSession(setSession: (value: any) => void) {
  fetch(withBasePath('/auth/api/ory/whoAmI'), {cache: 'no-store'}).then(
    (response) => {
      if (response.status == 200) {
        response.json().then(
          (data) => setSession(data),
          () => setSession('unavailable'),
        )
      } else {
        setSession(response.status == 401 || response.status == 403 ? null : 'unavailable')
      }
    },
    () => setSession('unavailable'),
  )
}

function createLoginFlow(loginChallenge: string, setFlow: (value: any) => void) {
  fetch(
    withBasePath('/auth/api/ory/login/browser?login_challenge=' + encodeURIComponent(loginChallenge)),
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

async function acceptWithCurrentAccount(loginChallenge: string, router: AppRouterInstance): Promise<AcceptFailure | undefined> {
  const response = await fetch(withBasePath(`/auth/api/oauth/login/accept?login_challenge=${encodeURIComponent(loginChallenge)}`),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({remember: true})
    }
  ).catch(() => undefined)
  if (!response) return 'unavailable'
  if (response.ok) {
    const data = await response.json()
    window.location.replace(data.redirect_to)
    return
  }
  const data = await response.json().catch(() => undefined)
  if (response.status == 403 && data?.error?.type == 'not_enrolled') {
    return 'not_enrolled'
  }
  if (response.status == 403 && data?.error?.type == 'aal2_required') {
    // The app asked for a second factor: add it, then come back to this same sign-in.
    window.location.replace(withBasePath('/auth/login?aal=aal2&redirect_to=' + encodeURIComponent(window.location.pathname + window.location.search)))
    return
  }
  return 'unavailable'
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

function LoginCard(params: {children: React.ReactElement<any>}) {
  return <RadarCard>
          <Box padding={4} maxWidth={600} justifySelf={'center'} width='100%'>
            {params.children}
          </Box>
        </RadarCard>
}

export default function Page() {
  const router = useRouter()
  const searchParams = useSearchParams()
  
  const [userSession, setUserSession] = useState<any>(undefined)
  const [flow, setFlow] = useState<any>();  
  const [content, setContent] = useState<JSX.Element>(<div></div>)

  const pathname = usePathname()
  const loginChallenge = searchParams.get('login_challenge') ?? undefined

  useEffect(() => {
    if (loginChallenge == undefined) {
      window.location.replace(withBasePath('/auth/login'))
      return
    }
    if (userSession === undefined) {
      getUserSession(setUserSession)
    } else if (userSession === 'unavailable') {
      setContent(<LoginCard><Failure failure="unavailable" /></LoginCard>)
    } else if (userSession === null) {
      // Back here after sign-in, with the challenge intact (encoded so its query stays ours).
      window.location.replace(withBasePath('/auth/login?redirect_to=' + encodeURIComponent(withBasePath('/auth/oauth-login?' + searchParams.toString()))))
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
        window.location.replace(withBasePath('/auth/verification?return_to=' + encodeURIComponent(withBasePath('/auth/oauth-login?' + searchParams.toString()))))
        return
      }
      if (userIsParticipant(userSession)) {
        acceptWithCurrentAccount(loginChallenge, router).then((failure) => {
          if (failure) {
            setContent(<LoginCard><Box><Failure failure={failure} /><Box mt={2}><LogoutButton /></Box></Box></LoginCard>)
          }
        })
        return
      }
      setContent(<LoginCard><LoginWithCurrentAccountForm userSession={userSession} loginChallenge={loginChallenge} /></LoginCard>)
    }
  }, [flow, userSession])
  return content
}
