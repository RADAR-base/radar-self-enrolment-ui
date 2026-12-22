"use client"
import { ReactNode } from "react"
import { Box, CircularProgress, Stack, Typography } from "@mui/material"
import { RadarCard } from "@radar/shared/ui/card"

interface AuthCardProps {
  title?: ReactNode
  subtitle?: ReactNode
  children?: ReactNode
}

/** The card every auth page sits in: one heading, optional subtitle, then content. */
export function AuthCard({ title, subtitle, children }: AuthCardProps) {
  return (
    <RadarCard>
      <Box sx={{ p: { xs: 2.5, sm: 4 }, textAlign: "left" }}>
        <Stack spacing={3}>
          {(title || subtitle) && (
            <Box>
              {title && <Typography variant="h1">{title}</Typography>}
              {subtitle && (
                <Typography variant="body2" color="text.secondary" mt={1}>
                  {subtitle}
                </Typography>
              )}
            </Box>
          )}
          {children}
        </Stack>
      </Box>
    </RadarCard>
  )
}

/** Centred spinner with a short status line, for pages that are only redirecting. */
export function AuthLoading({ label }: { label: string }) {
  return (
    <Stack alignItems="center" spacing={2} py={3} role="status" aria-live="polite">
      <CircularProgress size={28} />
      <Typography variant="body2" color="text.secondary">{label}</Typography>
    </Stack>
  )
}

export default AuthCard
