"use client"
import { Button } from "@mui/material"
import DefaultThemeProvider from "@radar/shared/ui/defaultThemeProvider"
import { StatusPage } from "@/_ui/components/base/statusPage"

/** Errors in the root layout itself, which replace the whole document. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }, reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <DefaultThemeProvider>
          <StatusPage
            fullScreen
            title="Something went wrong"
            message="The site couldn't be loaded. It's usually temporary, so please try again in a moment."
            reference={error.digest}
          >
            <Button variant="contained" size="large" onClick={reset}>Try again</Button>
          </StatusPage>
        </DefaultThemeProvider>
      </body>
    </html>
  )
}
