"use client"
import { withBasePath } from "@radar/shared/util/links"
import { NotEnrolledNotice, UnavailableNotice } from "@radar/shared/ui/refusal"
import { Box, CircularProgress, Link, Stack, Typography } from "@mui/material"
import { useState, useEffect, useContext } from "react"
import { ProtocolContext } from "@/lib/study/protocol/provider.client"
import { studyContact } from "@/lib/study/contact"

export function GetOauthToken() {
  const [error, setError] = useState<false | 'failed' | 'not_enrolled' | 'unavailable'>(false)
  const contact = studyContact(useContext(ProtocolContext))

  useEffect(() => {
    fetch(withBasePath('/api/oauth/authorize?client=sep'), { method: 'POST' })
      .then(async res => {
        if (res.ok) {
          window.location.reload()
          return
        }
        // The account is not linked to this study yet: retrying cannot help, so say so.
        const body = await res.json().catch(() => undefined)
        setError(res.status === 403 && body?.error?.type === 'not_enrolled' ? 'not_enrolled'
          : res.status === 503 ? 'unavailable' : 'failed')
      })
      .catch(() => setError('failed'))
  }, [])

  if (error === 'not_enrolled') {
    return (
      <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16, maxWidth: 600 }}>
        <Box m={4}><NotEnrolledNotice contact={contact} /></Box>
      </Box>
    )
  }

  if (error === 'unavailable') {
    return (
      <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16, maxWidth: 600 }}>
        <Box m={4}><UnavailableNotice contact={contact} retryHref={typeof window === 'undefined' ? undefined : window.location.href} /></Box>
      </Box>
    )
  }

  if (error) {
    return (
      <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16 }}>
        <Typography m={4}>
          There was a problem connecting to RADAR-base. Please try again later.
          If the problem persists, please reach out to us at{' '}
          <Link href='mailto:radar-base@kcl.ac.uk'>radar-base@kcl.ac.uk</Link>
        </Typography>
      </Box>
    )
  }

  return (
    <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16 }}>
      <Stack alignContent='center' alignItems='center' justifyContent='center' textAlign='center' gap={2}>
        <CircularProgress />
        <Typography>Authenticating with RADAR-base</Typography>
      </Stack>
    </Box>
  )
}
