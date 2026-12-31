"use client"
import { Button, ButtonProps, CircularProgress, Dialog, DialogActions, DialogContent, Stack, Typography } from "@mui/material"
import { withBasePath } from "@radar/shared/util/links"
import { ReactNode, useEffect, useRef, useState } from "react"

// rest-sources-authorizer keeps the address to come back to under this key, in the browser
// storage it shares with the portal (same host)
const AUTHORIZER_RETURN_KEY = 'externalReturnUrl'
// How long to wait for the authorizer's page, loaded out of sight, before going to it instead
const HIDDEN_PAGE_TIMEOUT_MS = 5000

const GENERIC_ERROR = "We couldn't start connecting your device. Please try again, or contact the study team if this keeps happening."

interface ConnectLinks {
  page: string | null
  hidden: string | null
  provider: string | null
  returnTo: string
}

const readStorage = (key: string) => {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

interface ConnectDeviceButtonProps extends Omit<ButtonProps, 'onClick' | 'href'> {
  /** rest-sources source type, e.g. "FitBit" */
  device: string
  /** How the device is called on screen, e.g. "Fitbit" */
  name: string
  children: ReactNode
}

/**
 * Connects a device through rest-sources-authorizer while the participant stays in the portal,
 * with a "Connecting…" dialog. The authorizer's sign-in page has to run in the browser first (it
 * remembers where to send the participant back to); it's loaded out of sight, and once it has,
 * the participant goes straight to the provider. If that doesn't happen in time (framing blocked,
 * a slow network, a changed authorizer), they go to the authorizer's page instead, as before.
 * Afterwards the provider and authorizer send them back to the portal's connect page.
 */
export function ConnectDeviceButton({ device, name, children, ...buttonProps }: ConnectDeviceButtonProps) {
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  const frame = useRef<HTMLIFrameElement>(null)
  const leaving = useRef(false)

  const cleanUp = () => {
    if (timer.current) clearInterval(timer.current)
    timer.current = undefined
    frame.current?.remove()
    frame.current = null
  }
  useEffect(() => cleanUp, [])

  const go = (url: string) => {
    if (leaving.current) return
    leaving.current = true
    cleanUp()
    window.location.assign(url)
  }

  async function connect() {
    setOpen(true)
    setError(null)
    leaving.current = false
    cleanUp()
    try {
      const res = await fetch(withBasePath(`/api/connect/rsa?${new URLSearchParams({ device, format: 'json' })}`), { cache: 'no-store' })
      if (!res.ok) {
        setError((await res.text().catch(() => '')) || GENERIC_ERROR)
        return
      }
      const links = await res.json() as ConnectLinks
      if (!links.hidden || !links.provider) {
        const link = links.page ?? links.provider
        if (link) go(link)
        else setError(GENERIC_ERROR)
        return
      }
      // A value left by an earlier attempt would look like this one was already stored
      try {
        localStorage.removeItem(AUTHORIZER_RETURN_KEY)
      } catch { /* storage unavailable: the timeout falls back to the authorizer's page */ }

      const hidden = document.createElement('iframe')
      hidden.src = links.hidden
      hidden.setAttribute('aria-hidden', 'true')
      hidden.tabIndex = -1
      hidden.style.display = 'none'
      document.body.appendChild(hidden)
      frame.current = hidden

      const begin = Date.now()
      timer.current = setInterval(() => {
        if (readStorage(AUTHORIZER_RETURN_KEY) === links.returnTo) {
          go(links.provider!)
        } else if (Date.now() - begin > HIDDEN_PAGE_TIMEOUT_MS) {
          go(links.page ?? links.provider!)
        }
      }, 100)
    } catch {
      setError(GENERIC_ERROR)
    }
  }

  const close = () => {
    cleanUp()
    setOpen(false)
  }

  return (
    <>
      <Button variant="contained" {...buttonProps} onClick={connect}>{children}</Button>
      <Dialog open={open} onClose={error ? close : undefined} maxWidth="xs" fullWidth aria-labelledby="connect-device-title">
        <DialogContent>
          <Stack alignItems="center" textAlign="center" gap={2} py={2}>
            {error ? (
              <>
                <Typography id="connect-device-title" variant="h3">Couldn&apos;t connect your {name}</Typography>
                <Typography>{error}</Typography>
              </>
            ) : (
              <>
                <CircularProgress />
                <Typography id="connect-device-title" variant="h3">Connecting to {name}…</Typography>
                <Typography variant="body2">You&apos;ll be taken to {name} to sign in and allow access.</Typography>
              </>
            )}
          </Stack>
        </DialogContent>
        {error && (
          <DialogActions>
            <Button onClick={close}>Close</Button>
            <Button variant="contained" onClick={connect}>Try again</Button>
          </DialogActions>
        )}
      </Dialog>
    </>
  )
}
