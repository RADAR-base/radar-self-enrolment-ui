"use client"
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect } from 'react'
import { withBasePath } from '@radar/shared/util/links'
import { AuthCard, AuthLoading } from '@/app/_components/authCard'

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

export default function Page() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const returnTo = searchParams.get('return_to') ?? withBasePath('/')

  useEffect(() => {
    logout().then(() => {
      router.push(returnTo)
      router.refresh()
    })
  }, [])

  return <AuthCard><AuthLoading label="Signing you out…" /></AuthCard>
}
