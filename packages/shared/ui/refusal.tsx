import { Alert, Button, Link, Typography } from "@mui/material"

const RADAR_CONTACT = "radar-base@kcl.ac.uk"

/** `contact` is the study team's address when the page knows it; RADAR-base support otherwise. */
export interface NoticeProps {
  contact?: string
}

function Email({ address }: { address: string }) {
  // nowrap: at 390 px the address otherwise breaks at its hyphen.
  return <Link href={`mailto:${address}`} sx={{ whiteSpace: "nowrap" }}>{address}</Link>
}

function Contact({ contact }: NoticeProps) {
  return contact
    ? <>the study team at <Email address={contact} /></>
    : <>the study team or <Email address={RADAR_CONTACT} /></>
}

/**
 * The account exists but ManagementPortal has not linked it to this study. Announces itself
 * (role="alert"); render it in a view with no other live region.
 */
export function NotEnrolledNotice({ contact }: NoticeProps) {
  return (
    <Alert severity="info" role="alert" sx={{ textAlign: "left" }}>
      <Typography fontWeight={600}>We could not finish signing you in</Typography>
      <Typography>Your account is not linked to this study yet. Please contact <Contact contact={contact} />.</Typography>
    </Alert>
  )
}

/**
 * Enrolment refused because the study is closed. By default it has no role of its own: inside the
 * enrolment form's aria-live region it is announced once. Pass role="alert" when it stands alone.
 */
export function StudyClosedNotice({ contact, studyHref, role = "none" }: NoticeProps & { studyHref?: string, role?: "none" | "alert" }) {
  return (
    <Alert severity="info" role={role} sx={{ mb: 2, textAlign: "left" }}>
      <Typography fontWeight={600}>This study is not taking new participants</Typography>
      <Typography>
        We could not create your account. If you think this is a mistake, please contact <Contact contact={contact} />.
      </Typography>
      {studyHref && <Button href={studyHref} variant="outlined" size="small" sx={{ mt: 2 }}>Back to the study page</Button>}
    </Alert>
  )
}

/**
 * The sign-in service (Kratos, Hydra or the auth app) did not answer (503). Says so plainly instead of
 * an empty card or a "please sign in" redirect, and offers a retry. Announces itself unless rendered
 * inside a live region (role="none").
 */
export function UnavailableNotice({ contact, retryHref, role = "alert" }: NoticeProps & { retryHref?: string, role?: "none" | "alert" }) {
  return (
    <Alert severity="warning" role={role} sx={{ mb: 2, textAlign: "left" }}>
      <Typography fontWeight={600}>We can&apos;t reach the sign-in service right now</Typography>
      <Typography>
        Nothing is wrong with your account. Please try again in a few minutes. If it keeps happening, contact <Contact contact={contact} />.
      </Typography>
      {retryHref && <Button href={retryHref} variant="outlined" size="small" sx={{ mt: 2 }}>Try again</Button>}
    </Alert>
  )
}
