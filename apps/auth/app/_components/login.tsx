"use client"
import { useRouter } from 'next/navigation'
import { Box, Button, Link, Stack, TextField, Typography } from "@mui/material"
import React, { useContext, useEffect, useState } from "react"
import { useFormik } from "formik"
import { safeRedirectPath, withBasePath } from "@radar/shared/util/links"
import { getCsrfToken } from '@radar/shared/auth/util'
import { ParticipantContext } from '@radar/shared/auth/provider.client'
import { IOryLoginFlow } from '@radar/shared/types/ory'
import { PasswordTextField } from './passwordField'

interface LoginProps {
    onLogin?: (response?: Response) => void
    redirectTo?: string
    loginChallenge?: string
    flow?: IOryLoginFlow
    /** "aal2": the user is signed in and is asked for the code from their authenticator app. */
    aal?: "aal2"
}

export function LoginComponent(props: LoginProps) {
  // const searchParams = useSearchParams()
  const router = useRouter()
  const participant = useContext(ParticipantContext)

  let [errorText, setErrorText] = useState<string>('');
  let [flow, setFlow] = useState<IOryLoginFlow | undefined>(props.flow);

  // const createQueryString = useCallback(
  //   (name: string, value: string) => {
  //     const params = new URLSearchParams(searchParams.toString())
  //     params.set(name, value)
  //     return params.toString()
  //   },
  //   [searchParams]
  // )

  const getFlow = async (setFlow: (v: any) => void) => {
    const response = await fetch(withBasePath('/auth/api/ory/login/browser' + (props.aal ? '?aal=aal2' : '')))
    if (response.ok) {
      const data = await response.json()
      // router.replace(pathname + '?' + createQueryString('flowId', data.id ))
      setFlow(data)
    }
  }
  
  const login = async (email: string, password: string): Promise<Response> => {
    const body = {
      email: email,
      password: password,
      csrf_token: getCsrfToken(flow)
    }
      if (flow) {
      const res = await fetch(withBasePath('/auth/api/ory/login?' + new URLSearchParams({
        flow: flow.id
      })), {
        method: 'POST',
        body: JSON.stringify(body)
      })
    
      return res
    } else {
      throw new Error("No flow")
    }
  }

  const displayErrors = (flow: IOryLoginFlow) => {
    if (flow) {
      if (flow.ui.messages && flow.ui.messages.length > 0) {
        setErrorText(flow.ui.messages[0].text)
      }
      flow.ui.nodes.filter(node => node.messages.length > 0).forEach(
        (node) => {
          if ((node.attributes.name) in formik.errors) {
            formik.errors[node.attributes.name] = node.messages[0].text
          }
        }
      )
    }
  }

  useEffect(() => {
    if (participant?.loggedIn && !props.aal) {
      router.back()
    }
    if (flow === undefined) {
      getFlow(setFlow)
    }
  }, [flow])

  const onLogin = props.onLogin ? props.onLogin : () => {
    router.replace(safeRedirectPath(props.redirectTo, withBasePath('/')))
    router.refresh()
  }

  const formik = useFormik({
    validateOnMount: true,
      initialValues: {
          identifier: '',
          password: '',
      },
      onSubmit: async (values: any) => 
        {
        const res = await login(values.identifier, values.password)
        if (res.ok) {
          onLogin(res)
        } else {
          if (res.status == 422) {
            const data = await res.json()
            const url = data['redirect_browser_to']
            if (url) {router.replace(url)}
          } else {
            const data = await res.json() as IOryLoginFlow
            displayErrors(data)
            setFlow(data)
        }
      }
    }
  });

  if (props.aal) {
    return <SecondFactor flow={flow} onLogin={onLogin} setFlow={setFlow} />
  }

  return (
    <form onSubmit={formik.handleSubmit}>
        <Stack spacing={4} alignItems="flex-start">
        <Typography variant='h1'>Sign In</Typography>
        {errorText && <Typography variant='overline' color='error'>{errorText}</Typography>}
        <TextField
            fullWidth
            autoFocus
            id="identifier"
            name="identifier"
            label="Email"
            value={formik.values.identifier}
            onChange={formik.handleChange}
            onBlur={formik.handleBlur}
            error={formik.touched.identifier && Boolean(formik.errors.identifier)}
            autoComplete='email'
          />
        <PasswordTextField
            fullWidth
            id="password"
            name="password"
            label={<Box>{"Password"}</Box>}
            value={formik.values.password}
            onChange={formik.handleChange}
            onBlur={formik.handleBlur}
            error={formik.touched.password && Boolean(formik.errors.password)}
            autoComplete='current-password'
            />
        <Link href={'recovery'}>Forgot password?</Link>
        <Box display={'flex'} flexDirection={'row'} justifyContent={'space-between'} width={'100%'}>
          <Button color="primary" variant="contained" onClick={() => router.back()}>
              Back
          </Button>
          <Button color="primary" variant="contained" type="submit" disabled={formik.isSubmitting || (flow==undefined)}>
              Login
          </Button>
        </Box>
        </Stack>
    </form>
)}

export default LoginComponent
/** The second step of an aal2 sign-in: a code from the user's authenticator app. */
function SecondFactor(props: { flow?: IOryLoginFlow, onLogin: (response?: Response) => void, setFlow: (flow: IOryLoginFlow) => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const flow = props.flow
  if (!flow) return <Typography>Loading…</Typography>
  const hasTotp = flow.ui.nodes.some((n) => n.attributes.name === 'totp_code')
  if (!hasTotp) {
    return (
      <Stack spacing={3} alignItems="flex-start">
        <Typography variant='h2'>Add an authenticator app</Typography>
        <Typography>This service needs a code from an authenticator app as well as your password, and your account has none yet.</Typography>
        <Button variant="contained" href={withBasePath('/auth/account/settings')}>Set up an authenticator app</Button>
        <Typography variant="body2">Then go back to the service and sign in again.</Typography>
      </Stack>
    )
  }
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await fetch(withBasePath('/auth/api/ory/login?' + new URLSearchParams({ flow: flow.id })), {
        method: 'POST',
        body: JSON.stringify({ totp_code: code.trim(), csrf_token: getCsrfToken(flow) }),
      })
      if (res.ok) return props.onLogin(res)
      const data = await res.json().catch(() => undefined)
      if (data?.redirect_browser_to) return void window.location.assign(data.redirect_browser_to)
      if (data?.ui) props.setFlow(data)
      const message = data?.ui?.nodes?.flatMap((n: any) => n.messages ?? []).find((m: any) => m.type === 'error')
        ?? data?.ui?.messages?.find((m: any) => m.type === 'error')
      setError(message?.text ?? 'That code did not work. Try the current one.')
    } catch {
      setError('Could not reach the sign-in service. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit}>
      <Stack spacing={4} alignItems="flex-start">
        <Typography variant='h1'>Enter your code</Typography>
        <Typography>Open your authenticator app and enter the 6-digit code it shows.</Typography>
        {error && <Typography variant='overline' color='error'>{error}</Typography>}
        <TextField fullWidth autoFocus id="totp_code" name="totp_code" label="Code" value={code}
          onChange={(e) => setCode(e.target.value)}
          inputProps={{ inputMode: 'numeric', autoComplete: 'one-time-code', pattern: '[0-9]*' }} />
        <Button color="primary" variant="contained" type="submit" disabled={busy || code.trim().length < 6} style={{ alignSelf: 'end' }}>
          Continue
        </Button>
      </Stack>
    </form>
  )
}
