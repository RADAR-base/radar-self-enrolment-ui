import type { Metadata } from "next"
import { AppRouterCacheProvider } from "@mui/material-nextjs/v13-appRouter"
import { Box, Typography } from "@mui/material"
import { headers } from "next/headers"
import { basePathFromEnv, withBasePath } from "@radar/shared/util/links"
import DefaultThemeProvider from "@radar/shared/ui/defaultThemeProvider"
import { getStudyBranding, STUDY_HEADER } from "@/lib/branding"

async function currentBranding() {
  return getStudyBranding((await headers()).get(STUDY_HEADER))
}

export async function generateMetadata(): Promise<Metadata> {
  const study = await currentBranding()
  const favicon = study?.faviconSrc ?? withBasePath("/auth/radar/icon.png")
  return {
    title: study ? `Sign in · ${study.name}` : "Sign in · RADAR-base",
    description: study ? `Sign in to ${study.name}` : "Sign in to RADAR-base",
    icons: [{ url: favicon }],
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const nonce = (await headers()).get("x-nonce") ?? ""
  const study = await currentBranding()

  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="initial-scale=1, width=device-width" />
      </head>
      <body>
        {/* Lets client-side withBasePath() use the runtime base path */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `window.__BASE_PATH__=${JSON.stringify(basePathFromEnv())}` }} />
        <AppRouterCacheProvider options={{ nonce }}>
          <DefaultThemeProvider studyTheme={study?.theme}>
            <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
              <Box component="header" sx={{ display: "flex", justifyContent: "center", pt: { xs: 4, sm: 6 }, pb: 3, px: 2 }}>
                {study ? <StudyMark name={study.name} logoSrc={study.logoSrc} /> : <RadarMark />}
              </Box>
              <Box sx={{ flex: 1, display: "flex", justifyContent: "center", px: 2 }}>
                <Box sx={{ width: "100%", maxWidth: 440 }}>{children}</Box>
              </Box>
              <Box component="footer" sx={{ py: 4, px: 2, textAlign: "center" }}>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {study ? "Secure sign-in by RADAR-base" : "RADAR-base · Secure sign-in"}
                </Typography>
              </Box>
            </Box>
          </DefaultThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}

const wordmark = { fontWeight: 700, fontSize: "1.125rem", color: "text.primary", letterSpacing: "-0.01em" } as const

function RadarMark() {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={withBasePath("/auth/radar/rb-logo-100.avif")} width={36} height={36} alt="" />
      <Typography component="span" sx={wordmark}>RADAR-base</Typography>
    </Box>
  )
}

function StudyMark({ name, logoSrc }: { name: string, logoSrc?: string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0, maxWidth: 440 }}>
      {logoSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoSrc} alt="" style={{ height: 40, width: "auto", maxWidth: 160, objectFit: "contain", flexShrink: 0 }} />
      )}
      <Typography component="span" sx={{ ...wordmark, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {name}
      </Typography>
    </Box>
  )
}
