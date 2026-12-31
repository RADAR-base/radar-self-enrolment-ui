"use client"
import { withBasePath } from "@radar/shared/util/links"
import { Box, Button, CircularProgress, Stack, Typography } from "@mui/material"
import { useState, useEffect } from "react"

const GENERIC_ERROR = 'There was a problem connecting to RADAR-base. Please try again later. ' +
  'If the problem persists, contact the study team.'

// When the page last reloaded after getting a token. If it shows this page again straight away,
// the new token didn't give access either: reloading again would loop forever.
const RELOADED_AT = 'radar.sepTokenReloadedAt'
const RELOAD_WINDOW_MS = 10_000

function reloadedJustNow(): boolean {
  try {
    const at = Number(sessionStorage.getItem(RELOADED_AT))
    return at > 0 && Date.now() - at < RELOAD_WINDOW_MS
  } catch {
    return false
  }
}

function markReload() {
  try {
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
  } catch { /* storage unavailable: no loop protection */ }
}

function clearReload() {
  try {
    sessionStorage.removeItem(RELOADED_AT)
  } catch { /* storage unavailable */ }
}

export function GetOauthToken() {
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (reloadedJustNow()) {
      clearReload()
      setError(GENERIC_ERROR)
      return
    }
    fetch(withBasePath('/api/oauth/authorize?client=sep'), { method: 'POST' })
      .then(async (res) => {
        if (res.ok) {
          markReload()
          window.location.reload()
          return
        }
        const body = await res.json().catch(() => null)
        setError(typeof body?.message === 'string' && body.message ? body.message : GENERIC_ERROR)
      })
      .catch(() => setError(GENERIC_ERROR))
  }, [])

  if (error) {
    return (
      <Box sx={{ alignSelf: 'center', margin: 'auto', pt: 16, pb: 16 }}>
        <Stack alignItems='center' textAlign='center' gap={2} m={4}>
          <Typography>{error}</Typography>
          <Button variant='outlined' onClick={() => window.location.reload()}>Try again</Button>
        </Stack>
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
