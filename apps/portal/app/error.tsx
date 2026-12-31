"use client"
import { Button } from "@mui/material"
import DefaultThemeProvider from "@radar/shared/ui/defaultThemeProvider"
import { BackButton, StatusPage } from "@/_ui/components/base/statusPage"

/** Errors outside a study's pages (and in a study's layout, e.g. its definition failing to load). */
export default function Error({ error, reset }: { error: Error & { digest?: string }, reset: () => void }) {
  return (
    <DefaultThemeProvider>
      <StatusPage
        fullScreen
        title="Something went wrong"
        message="This page couldn't be loaded. It's usually temporary, so please try again in a moment."
        reference={error.digest}
      >
        <Button variant="contained" size="large" onClick={reset}>Try again</Button>
        <BackButton />
      </StatusPage>
    </DefaultThemeProvider>
  )
}
