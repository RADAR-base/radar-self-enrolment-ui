import type { Metadata } from "next"
import { AppRouterCacheProvider } from "@mui/material-nextjs/v13-appRouter"
import { Box, Typography } from "@mui/material"
import { headers } from "next/headers"
import { basePathFromEnv, withBasePath } from "@radar/shared/util/links"
import DefaultThemeProvider from "@radar/shared/ui/defaultThemeProvider"

export const metadata: Metadata = {
  title: "Sign in · RADAR-base",
  description: "Sign in to RADAR-base",
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const nonce = (await headers()).get("x-nonce") ?? ""

  return (
    <html lang="en">
      <head>
        <meta name="viewport" content="initial-scale=1, width=device-width" />
        <link rel="icon" href={withBasePath("/auth/radar/icon.png")} />
      </head>
      <body>
        {/* Lets client-side withBasePath() use the runtime base path */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `window.__BASE_PATH__=${JSON.stringify(basePathFromEnv())}` }} />
        <AppRouterCacheProvider options={{ nonce }}>
          <DefaultThemeProvider>
            <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column", bgcolor: "background.default" }}>
              <Box component="header" sx={{ display: "flex", justifyContent: "center", pt: { xs: 4, sm: 6 }, pb: 3 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={withBasePath("/auth/radar/rb-logo-100.avif")} width={36} height={36} alt="" />
                  <Typography component="span" sx={{ fontWeight: 700, fontSize: "1.125rem", color: "text.primary", letterSpacing: "-0.01em" }}>
                    RADAR-base
                  </Typography>
                </Box>
              </Box>
              <Box sx={{ flex: 1, display: "flex", justifyContent: "center", px: 2 }}>
                <Box sx={{ width: "100%", maxWidth: 440 }}>{children}</Box>
              </Box>
              <Box component="footer" sx={{ py: 4, textAlign: "center" }}>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  RADAR-base · Secure sign-in
                </Typography>
              </Box>
            </Box>
          </DefaultThemeProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}
