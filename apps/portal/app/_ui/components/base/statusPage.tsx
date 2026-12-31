"use client"
import { ReactNode } from "react"
import { Box, Button, Stack, Typography } from "@mui/material"
import { RadarCard } from "@radar/shared/ui/card"

interface StatusPageProps {
  title: string
  message: ReactNode
  /** Buttons under the message */
  children?: ReactNode
  /** An error's reference, to quote when contacting the study team */
  reference?: string
  /** Fill the whole window (pages outside a study's layout) rather than the space between its navbar and footer */
  fullScreen?: boolean
}

/** A card explaining why a page can't be shown, with what to do next. */
export function StatusPage({ title, message, children, reference, fullScreen }: StatusPageProps) {
  return (
    <Box
      component="main"
      sx={{
        flex: 1,
        minHeight: fullScreen ? "100vh" : undefined,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        px: 2,
        py: { xs: 6, sm: 10 },
        bgcolor: fullScreen ? "background.default" : undefined,
      }}
    >
      <Box sx={{ width: "100%", maxWidth: 480 }}>
        <RadarCard>
          <Stack spacing={3} sx={{ p: { xs: 2.5, sm: 4 }, textAlign: "left" }}>
            <Box>
              <Typography variant="h1" sx={{ fontSize: "1.75rem" }}>{title}</Typography>
              <Typography variant="body1" color="text.secondary" mt={1}>{message}</Typography>
            </Box>
            {children && <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>{children}</Stack>}
            {reference && (
              <Typography variant="caption" color="text.secondary">
                Reference: <Box component="span" sx={{ fontFamily: "monospace" }}>{reference}</Box>
              </Typography>
            )}
          </Stack>
        </RadarCard>
      </Box>
    </Box>
  )
}

/** Returns to the previous page, for links that led nowhere. */
export function BackButton({ variant = "outlined" }: { variant?: "outlined" | "contained" }) {
  return (
    <Button variant={variant} size="large" onClick={() => window.history.back()}>
      Go back
    </Button>
  )
}
