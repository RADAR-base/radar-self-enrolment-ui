import * as Yup from "yup";
import { IOryErrorFlow, IOryRecoveryFlow } from "@radar/shared/types/ory";
import { Stack, Typography, TextField, Button } from "@mui/material";
import { useFormik } from "formik";
import { ChangeEventHandler, FocusEventHandler, FormEventHandler } from "react";
import { errorTextFromFlow, FlowErrors } from "../displayErrors";
import { RecoveryEmailFormValues } from "./recovery.interfaces";
import { SubmitRecoveryEmail } from "./requests";



interface RecoveryEmailFormProps {
  values: RecoveryEmailFormValues,
  errors?: FlowErrors,
  onChange?: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>,
  onBlur?: FocusEventHandler<HTMLInputElement | HTMLTextAreaElement>,
  onSubmit?: FormEventHandler<HTMLFormElement>,
  disabled?: boolean
}

function RecoveryEmailForm({
  values, errors, onChange, onBlur, onSubmit, disabled
}: RecoveryEmailFormProps) {
  const onBackClick = () => window.history.back()

  return (
    <form onSubmit={onSubmit}>
      <Stack spacing={3}>
        <Typography variant="body2" color="text.secondary">
          Enter the email address for your account and we&apos;ll send you a code to reset your password.
        </Typography>
        <TextField
            fullWidth
            id="email"
            name="email"
            label="Email"
            value={values.email}
            onChange={onChange}
            onBlur={onBlur}
            helperText={errors?.fields['email']}
            autoComplete="email"
            autoFocus
            error={(errors?.fields['email'] != undefined)}
            />
          <Button color="primary" variant="contained" size="large" fullWidth type="submit" disabled={disabled}>
            Send reset code
          </Button>
          <Button variant="text" onClick={onBackClick} sx={{ alignSelf: 'center', color: 'text.secondary', fontWeight: 500 }}>
            Back
          </Button>
        </Stack>
    </form>)
}

interface EnterEmailRecoveryComponentProps {
  flow: IOryRecoveryFlow
  email?: string
  setFlow: (flow: IOryRecoveryFlow | IOryErrorFlow) => void
}

export function EnterEmailRecoveryComponent(props: EnterEmailRecoveryComponentProps) {
  const formik = useFormik<RecoveryEmailFormValues>({
      initialValues: {
          email: props.email ?? '',
      },
      validationSchema: Yup.object({
        email: Yup.string().email("Please enter a valid email").required()
      }),
      onSubmit: (values) => {
        SubmitRecoveryEmail(values, props.flow).then(
          (flow) => {
            if (flow) {
              props.setFlow(flow)
            }
            formik.setSubmitting(false)
          }
        )
      }
  });

  const errors = errorTextFromFlow(props.flow)

  return <RecoveryEmailForm 
              values={formik.values}
              errors={errors}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              onSubmit={formik.handleSubmit}
              disabled={(props.flow == undefined) || (formik.isSubmitting)}
  
    />
}