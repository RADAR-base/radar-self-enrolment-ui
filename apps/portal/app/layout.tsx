import type { Metadata } from "next"
import { AppRouterCacheProvider } from "@mui/material-nextjs/v13-appRouter"
import { CssBaseline } from "@mui/material"
import { headers } from "next/headers"
import { basePathFromEnv } from "@radar/shared/util/links"
import { Montserrat } from "next/font/google"

// TODO: import from @radar/shared once shared package is wired
// import defaultTheme from "@radar/shared/theme/default"
// import ParticipantProvider from "@radar/shared/auth/provider.client"

const msrt = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
})

export const metadata: Metadata = {
  title: "RADAR WebPortal",
  description: "Webportal for RADAR-base remote monitoring research studies",
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const nonce = (await headers()).get("x-nonce") ?? ""

  return (
    <html lang="en">
      <meta name="viewport" content="initial-scale=1, width=device-width" />
      <body className={msrt.variable}>
        {/* Lets client-side withBasePath() use the runtime base path */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `window.__BASE_PATH__=${JSON.stringify(basePathFromEnv())}` }} />
        <AppRouterCacheProvider options={{ nonce }}>
          {/* <ThemeProvider theme={defaultTheme}> */}
          <CssBaseline />
          {children}
          {/* </ThemeProvider> */}
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}
