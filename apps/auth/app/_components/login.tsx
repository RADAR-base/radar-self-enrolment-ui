"use client"
import { useRouter } from 'next/navigation'
import { Alert, Box, Button, Link, Stack, TextField, Typography } from "@mui/material"
import React, { useContext, useEffect, useState } from "react"
import { useFormik } from "formik"
import { withBasePath } from "@radar/shared/util/links"
import { getCsrfToken } from '@radar/shared/auth/util'
import { ParticipantContext } from '@radar/shared/auth/provider.client'
import { IOryLoginFlow } from '@radar/shared/types/ory'
import { PasswordTextField } from './passwordField'

interface LoginProps {
    onLogin?: (response?: Response) => void
    redirectTo?: string
    loginChallenge?: string
    flow?: IOryLoginFlow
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
    const response = await fetch(withBasePath('/auth/api/ory/login/browser'))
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
    if (participant?.loggedIn) {
      router.back()
    }
    if (flow === undefined) {
      getFlow(setFlow)
    }
  }, [flow])

  const onLogin = props.onLogin ? props.onLogin : () => {
    router.replace(props.redirectTo ?? withBasePath('/'))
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

  return (
    <form onSubmit={formik.handleSubmit}>
        <Stack spacing={3} alignItems="stretch" textAlign="left">
        <Box>
          <Typography variant='h1'>Sign in</Typography>
          <Typography variant='body2' color='text.secondary' mt={1}>Use the email and password for your account.</Typography>
        </Box>
        {errorText && <Alert severity='error'>{errorText}</Alert>}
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
        <Box display='flex' justifyContent='flex-end' mt={-1.5}>
          <Link href={'recovery'} variant='body2'>Forgot password?</Link>
        </Box>
        <Button color="primary" variant="contained" type="submit" size="large" fullWidth disabled={formik.isSubmitting || (flow==undefined)}>
            {formik.isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <Button variant="text" onClick={() => router.back()} sx={{ alignSelf: 'center', color: 'text.secondary', fontWeight: 500 }}>
            Back
        </Button>
        </Stack>
    </form>
)}

export default LoginComponent