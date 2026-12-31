"use client"
import { ReactNode, useMemo } from 'react'
import { CssBaseline, ThemeProvider } from '@mui/material'
import type { ThemeOptions } from '@mui/material/styles'
import { createStudyTheme } from '../theme/default'

interface DefaultThemeProviderProps {
  children: ReactNode
  /** A study's theme (colours, shape, fonts) to apply over the RADAR-base default */
  studyTheme?: ThemeOptions
}

/** Applies the RADAR-base default theme. A client component, since a theme holds functions. */
export default function DefaultThemeProvider({ children, studyTheme }: DefaultThemeProviderProps) {
  const theme = useMemo(() => createStudyTheme(studyTheme), [studyTheme])
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  )
}
