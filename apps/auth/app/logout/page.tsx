"use client"
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { safeRedirectPath, withBasePath } from '@radar/shared/util/links'

async function logout(): Promise<Response> {
  const flowResponse = await fetch(withBasePath('/auth/api/ory/logout/browser'))
  if (flowResponse.ok) {
    const flowData = await flowResponse.json()
    return await fetch(withBasePath('/auth/api/ory/logout?') +
      new URLSearchParams({ logout_token: flowData['logout_token'] })
    )
  }
  return flowResponse
}

/** An OAuth client's sign-out: end the session and let Hydra send the user back. */
async function logoutFromHydra(logoutChallenge: string): Promise<string | undefined> {
  const response = await fetch(
    withBasePath('/auth/api/auth/logout?') + new URLSearchParams({ logout_challenge: logoutChallenge }),
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  ).catch(() => undefined)
  if (!response?.ok) return undefined
  return (await response.json())?.redirect_to
}

export default function Page() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnTo = safeRedirectPath(searchParams.get('return_to'), withBasePath('/'))

  const logoutChallenge = searchParams.get('logout_challenge')
  useEffect(() => {
    if (logoutChallenge) {
      logoutFromHydra(logoutChallenge).then((redirectTo) => {
        if (redirectTo) window.location.replace(redirectTo)
        else router.push(returnTo)
      })
      return
    }
    logout().then(() => {
      router.push(returnTo)
      router.refresh()
    })
  }, [])

  return <div></div>
}
