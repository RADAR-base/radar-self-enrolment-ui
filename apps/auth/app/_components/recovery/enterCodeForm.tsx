import * as Yup from "yup"
import { IOryErrorFlow, IOryRecoveryFlow } from "@radar/shared/types/ory"
import { Box, Typography, TextField, Button } from "@mui/material"
import { useFormik } from "formik"
import { useState} from "react"
import { SubmitRecoveryCode, SubmitRecoveryEmail } from "./requests"

function emailFromFlow(flow: IOryRecoveryFlow): string | undefined {
  if (flow.state == 'sent_email') {
    const node = flow.ui.nodes.find((node) => node.attributes.name == 'email')
    if (node) {
      return node.attributes.value
    }
  }
  return undefined
}

interface RecoveryCodeComponentProps {
  flow: IOryRecoveryFlow
  setFlow: (flow: IOryRecoveryFlow | IOryErrorFlow) => void
  errors?: {[key: string]: string}
  email?: string
}

export function RecoveryCodeComponent(props: RecoveryCodeComponentProps) {  
  const [disabled, setDisabled] = useState<boolean>(false)
  const formik = useFormik({
    initialValues: {code: ''},
    validationSchema: Yup.object({
      code: Yup.string()
               .matches(/^[0-9]+$/, 'Please enter the six digit code from the recovery email')
               .required('Please enter the six digit code from the recovery email')
    }),
    initialErrors: props.errors,
    onSubmit: (values) => {
       SubmitRecoveryCode(values, props.flow).then(
          (flow) => {
            if (flow) {
              props.setFlow(flow)
            }
            formik.setSubmitting(false)
          }
        )
      }
  });

  
  const onBackClick = () => window.history.back()

  const onResendClick = async () => {
    setDisabled(true)
    const email = emailFromFlow(props.flow)
    if (email) {
      const newFlow = await SubmitRecoveryEmail({email}, props.flow)
      if (newFlow) {
        props.setFlow(newFlow)
      }
    }
    setDisabled(false)
  }

  return (
    <form onSubmit={formik.handleSubmit}>
    <Box display={'flex'} flexDirection={'column'} gap={3}>
      <Typography variant="body2" color="text.secondary">
        We&apos;ve sent a code to {emailFromFlow(props.flow) ?? 'your email address'}. Enter it below. If you can&apos;t find it, check your spam folder.
      </Typography>
      <TextField
              fullWidth
              id="code"
              name="code"
              label="Recovery code"
              autoFocus
              value={formik.values.code}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              slotProps={{htmlInput: {'inputMode': 'numeric'}, input: {inputMode: 'numeric'}}}
              helperText={formik.errors.code?.toString()}
              error={(formik.errors.code != undefined)}
              autoComplete='one-time-code'
              />
      <Button color="primary" variant="contained" size="large" fullWidth type="submit" disabled={formik.isSubmitting || disabled}>
        Continue
      </Button>
      <Box display="flex" justifyContent="space-between">
        <Button variant="text" onClick={onBackClick} sx={{ color: 'text.secondary', fontWeight: 500 }}>
          Back
        </Button>
        <Button variant="text" onClick={onResendClick} disabled={disabled}>
          Resend code
        </Button>
      </Box>
    </Box>
    </form>
  )
}