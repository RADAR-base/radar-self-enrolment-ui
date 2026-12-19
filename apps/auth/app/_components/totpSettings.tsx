"use client"
import { IOrySettingsFlow } from "@radar/shared/types/ory"
import { getCsrfToken } from "@radar/shared/auth/util"
import { withBasePath } from "@radar/shared/util/links"
import { Alert, Box, Button, TextField, Typography } from "@mui/material"
import { FormEvent, useEffect, useState } from "react"

const node = (flow: IOrySettingsFlow | undefined, name: string): any =>
  flow?.ui.nodes.find((n: any) => n.attributes?.id === name || n.attributes?.name === name)

/** Set up an authenticator app (TOTP) as a second sign-in factor, or remove it. */
export default function TotpSettings(props: { flow?: IOrySettingsFlow }) {
  const [flow, setFlow] = useState<IOrySettingsFlow | undefined>(props.flow)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string, error: boolean } | undefined>()

  useEffect(() => {
    if (flow === undefined) {
      fetch(withBasePath("/auth/api/ory/settings/browser"), { cache: "no-store" })
        .then((r) => (r.ok ? r.json().then(setFlow) : undefined), () => undefined)
    }
  }, [flow])

  const submit = async (body: Record<string, unknown>, done: string) => {
    if (!flow) return
    setBusy(true)
    setMessage(undefined)
    try {
      const res = await fetch(withBasePath("/auth/api/ory/settings?" + new URLSearchParams({ flow: flow.id })), {
        method: "POST",
        body: JSON.stringify({ ...body, csrf_token: getCsrfToken(flow) }),
      })
      const data = await res.json().catch(() => undefined)
      if (data?.redirect_browser_to) {
        // Kratos wants a recent sign-in before this change.
        window.location.assign(data.redirect_browser_to)
        return
      }
      if (data?.ui) setFlow(data)
      const error = data?.ui?.nodes?.flatMap((n: any) => n.messages ?? []).find((m: any) => m.type === "error")
        ?? data?.ui?.messages?.find((m: any) => m.type === "error")
      if (!res.ok || error) {
        setMessage({ text: error?.text ?? "That did not work. Try again.", error: true })
      } else {
        setCode("")
        setMessage({ text: done, error: false })
      }
    } catch {
      setMessage({ text: "Could not reach the sign-in service. Try again.", error: true })
    } finally {
      setBusy(false)
    }
  }

  const qr = node(flow, "totp_qr")
  const secret = node(flow, "totp_secret_key")
  const linked = node(flow, "totp_unlink") !== undefined

  if (flow !== undefined && !qr && !linked) return null // the authenticator method is not enabled here

  return (
    <Box display="flex" flexDirection="column" gap={2} textAlign="left">
      <Typography variant="h2">Authenticator app</Typography>
      {message && <Alert severity={message.error ? "error" : "success"}>{message.text}</Alert>}
      {flow === undefined ? (
        <Typography>Loading…</Typography>
      ) : linked ? (
        <>
          <Typography>Your account asks for a code from your authenticator app when a service needs it.</Typography>
          <Button variant="outlined" color="error" disabled={busy} style={{ alignSelf: "start" }}
            onClick={() => submit({ totp_unlink: true }, "Your authenticator app is removed.")}>
            Remove authenticator app
          </Button>
        </>
      ) : (
        <form onSubmit={(e: FormEvent) => { e.preventDefault(); submit({ totp_code: code.trim() }, "Your authenticator app is set up.") }}>
          <Box display="flex" flexDirection="column" gap={2}>
            <Typography>Scan this code with an authenticator app, then enter the 6-digit code it shows.</Typography>
            {qr?.attributes?.src && <img src={qr.attributes.src} alt="QR code to add this account to an authenticator app" width={200} height={200} />}
            {secret?.attributes?.text?.text && (
              <Typography variant="body2">Or enter this key by hand: <code>{secret.attributes.text.text}</code></Typography>
            )}
            <TextField id="totp_code" label="Code from your app" value={code} onChange={(e) => setCode(e.target.value)}
              inputProps={{ inputMode: "numeric", autoComplete: "one-time-code", pattern: "[0-9]*" }} />
            <Button color="primary" variant="contained" type="submit" disabled={busy || code.trim().length < 6} style={{ alignSelf: "end" }}>
              Turn on
            </Button>
          </Box>
        </form>
      )}
    </Box>
  )
}
