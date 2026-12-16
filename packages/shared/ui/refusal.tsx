import { Alert, Link, Typography } from "@mui/material"

const CONTACT = "radar-base@kcl.ac.uk"

function Contact() {
  return <>the study team or <Link href={`mailto:${CONTACT}`}>{CONTACT}</Link></>
}

/**
 * The account exists but ManagementPortal has not linked it to this study. Announces itself
 * (role="alert"); render it in a view with no other live region.
 */
export function NotEnrolledNotice() {
  return (
    <Alert severity="info" role="alert" sx={{ textAlign: "left" }}>
      <Typography fontWeight={600}>We could not finish signing you in</Typography>
      <Typography>Your account is not linked to this study yet. Please contact <Contact />.</Typography>
    </Alert>
  )
}

/**
 * Enrolment refused because the study is closed. It has no role of its own: it is rendered inside
 * the enrolment form's aria-live region, which announces it once.
 */
export function StudyClosedNotice() {
  return (
    <Alert severity="info" role="none" sx={{ mb: 2, textAlign: "left" }}>
      <Typography fontWeight={600}>This study is not taking new participants</Typography>
      <Typography>We could not create your account. If you think this is a mistake, please contact <Contact />.</Typography>
    </Alert>
  )
}
