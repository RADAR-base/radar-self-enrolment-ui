"use client"
import { Button, Stack } from "@mui/material"
import { AuthCard } from "./authCard"
import { LogoutButton } from "./logout"

interface AlreadySignedInProps {
  email?: string
  /** Where "Continue" goes: the page that sent the user to sign in */
  continueTo: string
}

/** Shown on the login page when there is already a session, as on the OAuth sign-in page. */
export function AlreadySignedIn({ email, continueTo }: AlreadySignedInProps) {
  return (
    <AuthCard
      title="You're already signed in"
      subtitle={email ? <>Signed in as <strong>{email}</strong>.</> : undefined}
    >
      <Stack spacing={1.5}>
        <Button variant="contained" size="large" fullWidth href={continueTo}>
          {email ? `Continue as ${email}` : "Continue"}
        </Button>
        {/* Signing out reloads this page, which then shows the sign-in form */}
        <LogoutButton label="Use a different account" fullWidth />
      </Stack>
    </AuthCard>
  )
}
