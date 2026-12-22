import { createTheme, alpha, ThemeOptions } from '@mui/material/styles';
import './configOverrides';

// RADAR-base brand colours (from the logo). Navy carries text and actions
// (white on navy is 9:1); the light blue is used for accents and focus only,
// since white on it is under 3:1.
const brand = {
  navy: '#024f6d',
  navyDark: '#013a51',
  navyLight: '#0a6a8f',
  blue: '#23a2c9',
  grey: '#858784',
}

const text = {
  primary: '#1a1f2b',
  secondary: '#5b6473',
}

const border = '#dde2e8'

// System fonts: no download at build or run time, and they render like the
// user's own OS, which is what sign-in pages from established services do.
const fontFamily = [
  'Inter',
  'system-ui',
  '-apple-system',
  '"Segoe UI"',
  'Roboto',
  '"Helvetica Neue"',
  'Arial',
  'sans-serif',
].join(',')

export const defaultThemeOptions: ThemeOptions = {
  palette: {
    mode: 'light',
    background: {
      default: '#f5f7fa',
      paper: '#ffffff',
    },
    primary: {
      main: brand.navy,
      dark: brand.navyDark,
      light: brand.navyLight,
      contrastText: '#ffffff',
    },
    secondary: {
      main: brand.blue,
      dark: '#1a7fa0',
      light: '#84d8f4',
      contrastText: '#0b1d26',
    },
    error: { main: '#c62828' },
    text,
    divider: border,
  },
  shape: {
    borderRadius: 8,
  },
  typography: {
    fontFamily,
    allVariants: {
      wordBreak: 'break-word',
    },
    h1: {
      fontSize: '1.75rem',
      fontWeight: 700,
      lineHeight: 1.25,
      letterSpacing: '-0.01em',
      color: text.primary,
      wordBreak: 'normal',
    },
    h2: {
      fontSize: '1.375rem',
      fontWeight: 600,
      lineHeight: 1.3,
      color: text.primary,
    },
    h3: {
      fontSize: '1.0625rem',
      fontWeight: 600,
      lineHeight: 1.4,
    },
    body1: {
      fontSize: '1rem',
      lineHeight: 1.55,
    },
    body2: {
      fontSize: '0.9375rem',
      lineHeight: 1.5,
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
      fontSize: '1rem',
      letterSpacing: 0,
    },
    overline: {
      textTransform: 'none',
      letterSpacing: 0,
      fontSize: '0.9375rem',
      lineHeight: 1.5,
    },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          WebkitFontSmoothing: 'antialiased',
          MozOsxFontSmoothing: 'grayscale',
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      // Colours come from the theme palette, so a study's colours apply here too
      styleOverrides: {
        root: ({ theme }) => ({
          minHeight: 44,
          paddingInline: 20,
          '&.Mui-focusVisible': {
            outline: `3px solid ${alpha(theme.palette.primary.main, 0.4)}`,
            outlineOffset: 2,
          },
        }),
        outlined: ({ theme }) => ({
          borderColor: theme.palette.divider,
          color: theme.palette.text.primary,
          '&:hover': {
            borderColor: theme.palette.primary.main,
            backgroundColor: alpha(theme.palette.primary.main, 0.04),
          },
        }),
      },
    },
    MuiTextField: {
      defaultProps: {
        variant: 'outlined',
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme }) => ({
          backgroundColor: '#ffffff',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#c5ccd5',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: theme.palette.text.secondary,
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: theme.palette.primary.main,
            borderWidth: 2,
          },
          '&.Mui-focused': {
            boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.18)}`,
          },
        }),
      },
    },
    MuiLink: {
      defaultProps: {
        underline: 'hover',
      },
      styleOverrides: {
        root: ({ theme }) => ({
          color: theme.palette.primary.main,
          fontWeight: 500,
          '&:focus-visible': {
            outline: `3px solid ${alpha(theme.palette.primary.main, 0.4)}`,
            outlineOffset: 2,
            borderRadius: 2,
          },
        }),
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: {
          borderRadius: 12,
        },
      },
    },
    MuiAppBar: {
      defaultProps: {
        elevation: 0,
        position: 'static',
        color: 'inherit',
      },
      styleOverrides: {
        root: {
          backgroundColor: '#ffffff',
          borderBottom: `1px solid ${border}`,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 8,
        },
      },
    },
    RadarCard: {
      styleOverrides: {
        root: {
          border: `1px solid ${border}`,
          borderRadius: 12,
          boxShadow: '0 1px 2px rgba(16, 24, 40, 0.04), 0 4px 16px rgba(16, 24, 40, 0.06)',
          color: text.primary,
        },
      },
    },
  },
}

export const defaultTheme = createTheme(defaultThemeOptions)

/**
 * The default theme with a study's colours, shape and fonts merged over it.
 * Component overrides are deliberately not taken from the study, so the
 * sign-in controls always look and behave the same.
 */
export function createStudyTheme(study?: ThemeOptions) {
  if (!study) return defaultTheme
  // Only keys the study sets: a key set to undefined would replace the default
  const picked = Object.fromEntries(
    (['palette', 'shape', 'typography'] as const)
      .filter((key) => study[key] != null)
      .map((key) => [key, study[key]])
  )
  return createTheme(defaultThemeOptions, picked)
}

export default defaultTheme
