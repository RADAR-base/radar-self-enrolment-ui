"use client";
import { Alert, Box, Button, Collapse, Divider, List, ListItem, ListItemText, Stack, Switch, Typography } from "@mui/material";
import { ExpandMoreRounded } from "@mui/icons-material";
import { useSearchParams, useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { withBasePath } from "@radar/shared/util/links";
import { AuthCard, AuthLoading } from "@/app/_components/authCard";


function getUserSession(setSession: (value: any) => void) {
  fetch(withBasePath('/auth/api/ory/whoAmI'), {cache: 'no-store'}).then(
    (response) => {
      if (response.status == 200) {
        response.json().then(
          (data) => setSession(data)
        )
      } else {
        setSession(null)
      }
    }
  ).catch(() => setSession(null))
}

function getConsentRequest(consentChallenge: string,
                           setConsent: (value: any) => void,
                           setScopes: (value: string[]) => void) {
  fetch(withBasePath('/auth/api/oauth/consent?consent_challenge=' + consentChallenge)).then(
    (response) => {
      if (response.ok) {
        response.json().then((data => {
          setConsent(data)
          setScopes(data['requested_scope'] ?? [])
        }))
      } else {
        setConsent(null)
      }
    }
  )
}

// Plain-language names for the standard OpenID Connect scopes. Anything else is
// shown by its scope name only.
const KNOWN_SCOPES: {[scope: string]: string} = {
  openid: 'Confirm who you are',
  offline: 'Stay signed in',
  offline_access: 'Stay signed in',
  profile: 'See your basic profile',
  email: 'See your email address',
}

interface ConsentFormProps {
  clientName: string
  accountEmail?: string
  accept: (grantScopes: string[]) => void
  reject: () => void
  scopes: string[]
  busy: boolean
}

function ConsentForm(props: ConsentFormProps) {
  // Everything requested is granted unless the user switches it off.
  const [granted, setGranted] = useState<{[scope: string]: boolean}>(
    () => Object.fromEntries(props.scopes.map((s) => [s, true]))
  )
  const [showDetails, setShowDetails] = useState(false)
  const detailsId = useId()

  const grantedScopes = props.scopes.filter((s) => granted[s])
  const allGranted = grantedScopes.length === props.scopes.length
  const count = props.scopes.length

  return (
    <AuthCard
      title={`${props.clientName} wants to access your account`}
      subtitle={props.accountEmail ? <>Signed in as <strong>{props.accountEmail}</strong></> : undefined}
    >
      <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 2 }}>
        <Button
          fullWidth
          onClick={() => setShowDetails((v) => !v)}
          aria-expanded={showDetails}
          aria-controls={detailsId}
          endIcon={<ExpandMoreRounded sx={{ transition: 'transform 150ms', transform: showDetails ? 'rotate(180deg)' : 'none' }} />}
          sx={{ justifyContent: 'space-between', px: 2, py: 1.5, color: 'text.primary', fontWeight: 500 }}
        >
          {allGranted
            ? `Allow all ${count} permission${count === 1 ? '' : 's'}`
            : `${grantedScopes.length} of ${count} permissions selected`}
        </Button>
        <Collapse in={showDetails} id={detailsId}>
          <Divider />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', px: 2, pt: 1 }}>
            <Typography variant="body2" color="text.secondary">Choose what to share</Typography>
            <Button
              size="small"
              onClick={() => setGranted(Object.fromEntries(props.scopes.map((s) => [s, !allGranted])))}
              sx={{ minHeight: 32 }}
            >
              {allGranted ? 'Deselect all' : 'Select all'}
            </Button>
          </Box>
          <List dense disablePadding sx={{ pb: 1 }}>
            {props.scopes.map((scope) => {
              const labelId = `${detailsId}-${scope}`
              const known = KNOWN_SCOPES[scope]
              return (
                <ListItem
                  key={scope}
                  sx={{ px: 2 }}
                  secondaryAction={
                    <Switch
                      edge="end"
                      checked={granted[scope] ?? false}
                      onChange={(_, checked) => setGranted((prev) => ({ ...prev, [scope]: checked }))}
                      slotProps={{ input: { 'aria-labelledby': labelId } }}
                    />
                  }
                >
                  <ListItemText
                    id={labelId}
                    primary={known ?? scope}
                    secondary={known ? scope : undefined}
                    slotProps={{
                      primary: { variant: 'body2', sx: { fontWeight: 500, wordBreak: 'break-all' } },
                      secondary: { variant: 'caption', sx: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } },
                    }}
                  />
                </ListItem>
              )
            })}
          </List>
        </Collapse>
      </Box>

      <Stack spacing={1.5}>
        <Button
          variant="contained"
          size="large"
          fullWidth
          disabled={props.busy || grantedScopes.length === 0}
          onClick={() => props.accept(grantedScopes)}
        >
          Allow
        </Button>
        <Button variant="outlined" size="large" fullWidth disabled={props.busy} onClick={() => props.reject()}>
          Deny
        </Button>
      </Stack>
    </AuthCard>
  )
}


const FAILED = 'Something went wrong. Please try again.'

export default function Page() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [userSession, setUserSession] = useState<any>(undefined)
  const [consent, setConsent] = useState<any>(undefined)
  const [scopes, setScopes] = useState<string[]>([])
  const [accepted, setAccepted] = useState<boolean>(false)
  const [failed, setFailed] = useState<string | false>(false)

  const consentChallenge = searchParams.get('consent_challenge') ?? ""

  function send(consentAction: 'accept' | 'reject', grantScope: string[]) {
    if (accepted) { return }
    setAccepted(true)
    setFailed(false)
    fetch(withBasePath('/auth/api/oauth/consent?' + new URLSearchParams({
      consent_challenge: consentChallenge
    })), {
      method: 'POST',
      body: JSON.stringify({ consentAction, grantScope, remember: 'true' })
    }).then(
      (r) => {
        if (r.ok) {
          r.json().then((d) => window.location.replace(d.redirect_to))
        } else {
          setAccepted(false)
          r.json().then(
            (d) => setFailed(d?.error?.content?.message || FAILED),
            () => setFailed(FAILED),
          )
        }
      }
    ).catch(() => {
      setAccepted(false)
      setFailed(FAILED)
    })
  }

  const accept = (grantScopes?: string[]) => send('accept', grantScopes ?? scopes)
  const reject = () => send('reject', scopes)

  // Grant without asking when Hydra says so: `skip` means this user already
  // consented and asked to be remembered; `client.skip_consent` is set on
  // first-party clients in their Hydra registration.
  const autoAccept = (scopes.length > 0) && (!!userSession) &&
    (consent?.skip === true || consent?.client?.skip_consent === true)

  useEffect(() => {
    if (consentChallenge == "") {
      router.replace(withBasePath('/'))
      return
    }
    if (userSession === undefined) {
      getUserSession(setUserSession)
    }
    if (consent === undefined) {
      getConsentRequest(consentChallenge, setConsent, setScopes)
    }
    if (autoAccept) {
      accept()
    }
  }, [consent, userSession])

  if (consent === null) {
    return (
      <AuthCard title="This request has expired" subtitle="The app's sign-in request is no longer valid. Go back to the app and sign in again." />
    )
  }

  if (consent === undefined || userSession === undefined || autoAccept || accepted) {
    return <AuthCard><AuthLoading label={accepted ? 'Returning to the app…' : 'Loading…'} /></AuthCard>
  }

  const clientName = consent?.client?.client_name || consent?.client?.client_id || 'This app'
  return (
    <Stack spacing={2}>
      {failed && <Alert severity="error">{failed}</Alert>}
      <ConsentForm
        clientName={clientName}
        accountEmail={userSession?.identity?.traits?.email}
        accept={accept}
        reject={reject}
        scopes={scopes}
        busy={accepted}
      />
    </Stack>
  )
}
