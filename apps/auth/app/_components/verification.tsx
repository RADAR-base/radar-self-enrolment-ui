"use client"
import { Alert, Box, Button, TextField, Typography } from '@mui/material';
import { AuthCard, AuthLoading } from './authCard';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useContext, useEffect, useState } from 'react';
import { withBasePath } from '@radar/shared/util/links';
import { getCsrfToken } from '@radar/shared/auth/util';
import { useFormik } from 'formik';
import * as Yup from 'yup'
import { IOryVerificationFlow } from '@radar/shared/types/ory';

interface EmailSentComponentProps {
  flow: IOryVerificationFlow
  setFlow: (flow: IOryVerificationFlow) => void
}

function EmailSentComponent(props: EmailSentComponentProps): React.ReactElement<any> {
  const router = useRouter()
  let errorText: string | undefined = undefined
  if (props.flow.ui.messages && props.flow.ui.messages.length > 0) {
    let message = props.flow.ui.messages[0]
    if (message.type == 'error') {
        errorText = message.text
    }
  }

  async function submit(code: string) {
    const body = {
      code: code,
      csrf_token: getCsrfToken(props.flow),
      method: 'code'
    }
    if (props.flow) {
      const res = await fetch(withBasePath('/auth/api/ory/verification?' + new URLSearchParams({
        flow: props.flow.id
      })), {
        method: 'POST',
        body: JSON.stringify(body)
      })
      if (res.status == 422) {
        const data = await res.json()
        const redirUri = new URL(data.redirect_browser_to)
        window.location.replace(redirUri)
      } else {
        const data = await res.json()
        props.setFlow(data)
        formik.setSubmitting(false)
      }
  }
  }

  const pathname = usePathname()
  
  const formik = useFormik({
    initialValues: {code: ''},
    validationSchema: Yup.object({code: Yup.string().matches(/^[0-9]+$/, 'Must be numeric').required('Required')}),
    onSubmit: (values: any) => {submit(values.code)}
  });

  const resendCode = () => {
    window.location.replace(withBasePath(pathname))
  }

  return (
    <form onSubmit={formik.handleSubmit}>
    <Box display={'flex'} flexDirection={'column'} gap={3}>
      {errorText && <Alert severity='error'>{errorText}</Alert>}
      <Typography variant='body2' color='text.secondary'>
        We&apos;ve emailed you a verification code. Enter it below. If you can&apos;t find it, check your spam folder. The code expires after 60 minutes.
      </Typography>
      <TextField
              fullWidth
              id="code"
              name="code"
              label="Verification code"
              autoFocus
              value={formik.values.code}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              slotProps={{htmlInput: {'inputMode': 'numeric'}, input: {inputMode: 'numeric'}}}
              helperText={formik.errors.code?.toString()}
              error={(formik.errors.code != undefined)}
              autoComplete='one-time-code'
              />
      <Button color="primary" variant="contained" size="large" fullWidth type="submit" disabled={formik.isSubmitting}>
        Verify
      </Button>
      <Box display="flex" justifyContent="space-between">
        <Button variant="text" onClick={() => {router.back()}} sx={{ color: 'text.secondary', fontWeight: 500 }}>
          Back
        </Button>
        <Button variant="text" onClick={resendCode} disabled={formik.isSubmitting}>
          Resend code
        </Button>
      </Box>
    </Box>
    </form>
  )
}

interface PassedChallengeComponentProps {}

function PassedChallengeComponent(props: PassedChallengeComponentProps): React.ReactElement<any> {
  return (
    <Alert severity='success'>Your email address is verified.</Alert>
    )
}

interface VerificationComponentProps {
  flow?: IOryVerificationFlow
}


export function VerificationComponent(props: VerificationComponentProps): React.ReactElement<any> {
  const pathname = usePathname()
  const [flow, setFlow] = useState<IOryVerificationFlow | undefined>(props.flow)
  const [content, setContent] = useState<React.ReactElement<any>>(<AuthLoading label='Loading…' />)
  useEffect(() => {
    if (flow) {
      window.history.replaceState(null, '', withBasePath(pathname + '?flow=' + flow.id))
      switch (flow.state) {
        case 'choose_method':
          setContent(<AuthLoading label='Sending your code…' />)
          break
        case 'sent_email':
          setContent(<EmailSentComponent flow={flow} setFlow={setFlow} />)
          break
        case 'passed_challenge':
          window.location.replace(withBasePath('/'))
          window.location.reload()
          setContent(<PassedChallengeComponent />)
          break
        default:
          setContent(<AuthLoading label='Loading…' />)
          break
      }
    }
  }, [flow])

  return (
    <AuthCard title='Verify your email'>
      {content}
    </AuthCard>
  )
}