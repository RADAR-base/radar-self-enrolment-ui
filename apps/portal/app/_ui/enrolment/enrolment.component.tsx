"use client"
import React, { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation'
import Yup from '@/lib/armt/validation/yup'
import { useFormik } from 'formik';
import { Alert, Box, Button, Container, Divider, Stack } from '@mui/material';
import { StudyClosedNotice, UnavailableNotice } from '@radar/shared/ui/refusal';
import { studyContact } from '@/lib/study/contact';

import { EnrolmentStudyInformation } from './information.component';
import { EnrolmentEligibility } from './eligibility.component';
import { EnrolmentConsent } from './consent.component';
import { EnrolmentProtocol, StudyProtocol } from '@/lib/study/protocol';
import fromRedcapDefinition from '@/lib/armt/definition/fromRedcapDefinition';
import { ArmtForm } from '../components/form/form';
import { ArmtDefinition } from '@/lib/armt/definition/definition.types';
import { schemaFromDefinition } from '@/lib/armt/validation/parser';
import { EnrolmentRegister } from './register.component';
import { withBasePath } from '@radar/shared/util/links';
import { sendGAEvent } from '@next/third-parties/google'
import StepperProgress from '@radar/shared/ui/stepperProgress';
import { buildAdditionalInitialValues, clearCapturedParams } from '@/_ui/components/base/searchParamsCapture';


function generateEligibilitySchema(protocol: EnrolmentProtocol): Yup.Schema {
  const schema: {[key: string]: Yup.Schema} = {};
  protocol.eligibility?.items.forEach(
    (item) => schema[item.id] = Yup.boolean().required().isTrue(item.errorText ?? "This must be true to take part in the study")
  )
  return Yup.object(schema)
}

function generateConsentSchema(protocol: EnrolmentProtocol): Yup.Schema {
  const schema: {[key: string]: Yup.Schema} = {};
  if (protocol.consent) {
    protocol.consent?.requiredItems.forEach(
      (item) => schema[item.id] = Yup.boolean().required().isTrue(item.errorText ?? "You must agree to this item to take part in the study")
    )
    schema['signature'] = Yup.string().required()
    schema['first_name'] = Yup.string().required()
    schema['last_name'] = Yup.string().required()
    schema['date'] = Yup.string().required()
  }

  return Yup.object(schema)
}

function generateEligibilityInitialValues(protocol: EnrolmentProtocol): {[key: string]: boolean | undefined} {
  const values: {[key: string]: boolean | undefined} = {}
  protocol.eligibility?.items.forEach(
    (item) => values[item.id] = undefined
  )
  return values
}

function generateConsentInitialValues(protocol: EnrolmentProtocol): {[key: string]: any} {
  const values: {[key: string]: any} = {}
  protocol.consent?.requiredItems.forEach(
    (item) => values[item.id] = undefined
  )
  protocol.consent?.optionalItems?.forEach(
    (item) => values[item.id] = undefined
  )
  values['signature'] = undefined
  values['first_name'] = undefined
  values['last_name'] = undefined
  values['date'] = (new Date()).toLocaleDateString('en-GB', {day:'numeric', month: 'short', year: 'numeric'})

  return values
}

const registerSchema = Yup.object().shape({
  email: Yup.string().email("Invalid Email").required(""),
  password: Yup.string().min(12, "Password must be at least 12 characters").required("")
})

interface NextButtonProps {
  disabled: boolean,
  onClick: () => void
}

function NextButton(props: NextButtonProps) {
  let text = "Next"
  return  <Button color="primary" variant="contained" disabled={props.disabled} onClick={props.onClick}>
            {text}
          </Button>
}

interface BackButtonProps {
  exit?: boolean,
  onClick: () => void
}

function BackButton(props: BackButtonProps) {
  let text = props.exit ? "Exit" : "Back"
  return  <Button color="primary" variant="contained" onClick={props.onClick}>
            {text}
          </Button>
}

interface SubmitButtonProps {
  disabled?: boolean
  onClick: () => void
}

function SubmitButton(props: SubmitButtonProps) {
  return  <Button color="primary" variant="contained" disabled={props.disabled} onClick={props.onClick} type={'submit'}>
            Join
          </Button>
}

function generateSteps(protocol: EnrolmentProtocol, stepContent: {[key: string]: React.ReactNode}) {
  const steps: string[] = [];
  if (stepContent["eligibility"]) {
    steps.push("eligibility")
  }
  if (protocol.studyInformation && stepContent["studyInformation"]) {
    steps.push("studyInformation")
  }
  if (stepContent["consent"]) {
    steps.push("consent")
  }
  if (protocol.additional && stepContent["additional"]) {
    steps.push("additional")
  }
  steps.push("register")
  return steps
}

interface EnrolmentContentProps {
  studyProtocol: StudyProtocol
}
const isBrowser = () => typeof window !== 'undefined';

type ContinueWithFlow = {
  id?: string
}

type ContinueWithItem = {
  action?: string
  flow?: ContinueWithFlow | ContinueWithFlow[]
}

type JoinResponse = {
  continue_with?: ContinueWithItem[]
}

function getVerificationFlowId(data: JoinResponse): string | undefined {
  const continueWith = Array.isArray(data?.continue_with) ? data.continue_with : []

  for (const item of continueWith) {
    if (item?.action !== 'show_verification_ui') continue
    const flow = item?.flow
    if (!flow) continue

    if (Array.isArray(flow)) {
      if (flow[0]?.id) return flow[0].id
    } else if (flow.id) {
      return flow.id
    }
  }

  return undefined
}

function scrollToTop() {
    if (!isBrowser()) return;
    setTimeout(function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },2);
}

export function EnrolmentContent({studyProtocol}: EnrolmentContentProps) {
  const protocol = studyProtocol.enrolment
  const router = useRouter();
  const searchParams = useSearchParams();
  const [disabled, setDisabled] = React.useState(true)
  const [stepIdx, setStep] = React.useState(0)
  let [errorText, setErrorText] = useState<string>('');
  // closed: the study refused enrolment (403); unavailable: the sign-in service did not answer (503).
  let [refusal, setRefusal] = useState<'closed' | 'unavailable' | undefined>(undefined);
  const closed = refusal === 'closed'
  const contact = studyContact(studyProtocol)
  const contentRef = useRef<HTMLElement>(undefined)

  let additionalDefinition: ArmtDefinition | undefined;
  if (protocol.additional) {
    additionalDefinition = fromRedcapDefinition(protocol.additional?.items)
  }

  const eligibilitySchema = generateEligibilitySchema(protocol)
  const consentSchema = generateConsentSchema(protocol)
  let schemas: {[key: string]: Yup.Schema} = {
    eligibility: eligibilitySchema,
    consent: consentSchema,
    register: registerSchema
  }
  if (additionalDefinition) {
    schemas['additional'] = schemaFromDefinition(additionalDefinition)
  }
  
  const displayErrors = (data: any) => {
    if (!data) return
    if (data.error) {
      setErrorText(typeof data.error === 'string' ? data.error : data.error.message ?? 'Registration failed')
      return
    }
    if (data.ui?.messages?.length > 0) {
      setErrorText(data.ui.messages[0].text)
    }
    if (data.ui?.nodes) {
      data.ui.nodes.filter((node: any) => node.messages?.length > 0).forEach(
        (node: any) => {
          if (node.attributes?.name === 'traits.email') {
            formik.setErrors({register: {email: node.messages[0].text}})
          } else if (node.attributes?.name === 'password') {
            formik.setErrors({register: {password: node.messages[0].text}})
          }
        }
      )
    }
  }

  const formik = useFormik({
    validateOnChange: true,
    validateOnMount: false,
    validateOnBlur: false,
    initialValues: {
      'eligibility': generateEligibilityInitialValues(protocol),
      'consent': generateConsentInitialValues(protocol),
      'additional': protocol.additional
        ? buildAdditionalInitialValues(protocol.additional.items, searchParams, studyProtocol.studyId)
        : {},
      'register': {'email': undefined, 'password': undefined}
    },
    validationSchema: Yup.object(schemas),
    onSubmit: (values) => {
      const {register, ...traits} = values
      const body = {
        email: register.email,
        password: register.password,
        traits: traits,
      }
      sendGAEvent('event', 'study_enrolment', {status: 'submitting'})
      fetch(withBasePath(`/api/study/${studyProtocol.studyId}/join`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      }).then(
        (res) => {
          if (res.ok) {
            clearCapturedParams(studyProtocol.studyId)
            sendGAEvent('event', 'study_enrolment', {status: 'joined'})
            res.json().then(
              (data) => {
                const verificationFlow = getVerificationFlowId(data as JoinResponse)

                if (verificationFlow) {
                  router.push(withBasePath(`/auth/verification?flow=${encodeURIComponent(verificationFlow)}&return_to=${encodeURIComponent(withBasePath(`/${studyProtocol.studyId}/portal`))}`))
                  router.refresh()
                } else {
                  router.push(withBasePath(`/${studyProtocol.studyId}/portal`))
                  router.refresh()
                }
              }
            )
            return
          }
          if (res.status == 403) {
            sendGAEvent('event', 'study_enrolment', {status: 'closed'})
            setRefusal('closed')
            scrollToTop()
            return
          }
          if (res.status == 503) {
            setRefusal('unavailable')
            scrollToTop()
            return
          }
          setRefusal(undefined)
          if (res.status == 400) {
            sendGAEvent('event', 'study_enrolment', {status: 'submission_error'})
            return res.json().then(
              (data) => {
                displayErrors(data)
                scrollToTop()
              }
            )
          }
          setErrorText('We could not create your account. Please try again.')
          scrollToTop()
        }
      ).catch(
        () => { setRefusal('unavailable'); scrollToTop() }
      ).finally(
        () => formik.setSubmitting(false)
      )
    },
  })

  const stepContent: { [key: string]: React.ReactNode } = {
    ...(protocol.studyInformation && protocol.studyInformation.content
      ? {
          studyInformation: (
            <EnrolmentStudyInformation
              title={protocol.studyInformation.title}
              content={protocol.studyInformation.content}
            />
          ),
        }
      : {}),
  
    ...(protocol.eligibility && protocol.eligibility?.items
      ? {
          eligibility: (
            <EnrolmentEligibility
              setFieldValue={formik.setFieldValue}
              errors={(formik.errors['eligibility']) ? formik.errors['eligibility'] : {}}
              values={formik.values["eligibility"]}
              title={protocol.eligibility.title}
              description={protocol.eligibility.description}
              items={protocol.eligibility.items}
            />
          ),
        }
      : {}),
  
    ...(protocol.consent && (protocol.consent?.requiredItems || protocol.consent?.optionalItems)
      ? {
          consent: (
            <EnrolmentConsent
              setFieldValue={formik.setFieldValue}
              errors={(formik.errors['consent']) ? formik.errors['consent'] : {}}
              values={formik.values["consent"]}
              title={protocol.consent.title}
              description={protocol.consent.description}
              requiredItems={protocol.consent.requiredItems}
              optionalItems={protocol.consent.optionalItems}
              signatureDescription={protocol.consent.signatureDescription}
            />
          ),
        }
      : {}),
  
    ...(protocol.additional && protocol.additional?.items 
      ? {
          additional: (
            <ArmtForm
              title={protocol.additional.title}
              definition={fromRedcapDefinition(protocol.additional.items)}
              values={formik.values.additional}
              errors={formik.errors['additional']}
              setFieldValue={(id, value) => formik.setFieldValue("additional." + id, value)}
            />
          ),
        }
      : {}),
  
    register: (
      <EnrolmentRegister
        setFieldValue={formik.setFieldValue}
        title={protocol.account?.title}
        description={protocol.account?.description}
        errors={(formik.errors['register']) ? formik.errors['register'] : {}}
        values={formik.values["register"]}
      />
    ), 
  }

  const steps = generateSteps(protocol, stepContent)

  const _getKeyValue_ = (key: string) => (obj: Record<string, any>) => obj[key];
  function validateStep() {
    if (schemas[steps[stepIdx]]) {
      let vals = _getKeyValue_(steps[stepIdx])(formik.values)
      schemas[steps[stepIdx]].validate(vals, {abortEarly: false})
        .then(() => setDisabled(false))
        .catch(() =>setDisabled(true))
    } else {
      setDisabled(false)
    }}

  function nextStep() {
    if ((stepIdx + 1) < steps.length) {
      scrollToTop()
      setStep(stepIdx + 1)
      contentRef.current?.focus()
    }
  }
  
  function previousStep() {
    if (stepIdx > 0) {
      setStep(stepIdx - 1)
      scrollToTop()
    } else {
      router.back()
    }
  }

  useEffect(() => {
    sendGAEvent('event', 'study_enrolment', {'step': steps[stepIdx], status: 'start'})
  }, [])

  useEffect(() => {
    validateStep()
  }, [formik.values])

  useEffect(() => {
    validateStep()
    sendGAEvent('event', 'study_enrolment', {'step': steps[stepIdx], status: 'ongoing'})
  }, [stepIdx])

  const ControlButtons = (
    <Box 
      width={"100%"}
      position={'sticky'}
      bottom={0}
      zIndex={1000}>
      <Divider />
      <Box
        paddingTop={4}
        paddingBottom={4}
        display={"flex"}
        alignItems={'center'}
        sx={{ 
          justifyContent: 'space-between', 
          background: 'white'
        }}
        >
        <BackButton exit={stepIdx == 0} onClick={previousStep}/>
        <StepperProgress numSteps={steps.length} currentStep={stepIdx} />
        {((stepIdx+1) == steps.length) ? 
          <SubmitButton disabled={disabled || formik.isSubmitting || closed} onClick={formik.submitForm} /> : 
          <NextButton disabled={disabled} onClick={nextStep} />
        }
      </Box>
    </Box>
  )

  return (
    <Container 
      sx={{
        paddingRight: 4,
        paddingLeft: 4,
        paddingTop: 4
      }}
    >
      <form onSubmit={formik.handleSubmit}>
        <Box display={'inline'} gap={2} margin={"auto"} aria-live="polite">
          {closed
            ? <StudyClosedNotice contact={contact} studyHref={withBasePath(`/${studyProtocol.studyId}`)} />
            : refusal === 'unavailable'
              ? <UnavailableNotice contact={contact} role="none" />
              : errorText && <Alert severity="error" role="none" sx={{ mb: 2 }}>{errorText}</Alert>}
          <Box  ref={contentRef}> 
           {stepContent[steps[stepIdx]]}
          </Box>
          <br />
          {ControlButtons}
        </Box>  
      </form>
    </Container>
  )
}