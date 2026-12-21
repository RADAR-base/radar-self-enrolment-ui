"use client"
import { ReactNode } from 'react'
import { CssBaseline, ThemeProvider } from '@mui/material'
import defaultTheme from '../theme/default'

/** Applies the RADAR-base default theme. A client component, since a theme holds functions. */
export default function DefaultThemeProvider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={defaultTheme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
