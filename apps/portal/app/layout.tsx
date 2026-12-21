import type { Metadata } from "next"
import { AppRouterCacheProvider } from "@mui/material-nextjs/v13-appRouter"
import { CssBaseline } from "@mui/material"
import { headers } from "next/headers"
import { basePathFromEnv } from "@radar/shared/util/links"
import { Montserrat } from "next/font/google"

import ParticipantProvider, { Participant } from "@radar/shared/auth/provider.client"
import { getSession } from "@/lib/backend"

const msrt = Montserrat({
  subsets: ["latin"],
  variable: "--font-montserrat",
})

export const metadata: Metadata = {
  title: "RADAR WebPortal",
  description: "Webportal for RADAR-base remote monitoring research studies",
}

/** Whether someone is signed in, so the navbar shows their account instead of "Sign In". */
async function currentParticipant(): Promise<Participant> {
  try {
    const response = await getSession()
    if (response.ok) {
      const session = await response.json()
      return { loggedIn: true, userId: session.userId }
    }
  } catch (e) {
    console.warn("Session check failed", e instanceof Error ? e.message : String(e))
  }
  return { loggedIn: false }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const nonce = (await headers()).get("x-nonce") ?? ""
  const participant = await currentParticipant()

  return (
    <html lang="en">
      <meta name="viewport" content="initial-scale=1, width=device-width" />
      <body className={msrt.variable}>
        {/* Lets client-side withBasePath() use the runtime base path */}
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `window.__BASE_PATH__=${JSON.stringify(basePathFromEnv())}` }} />
        <AppRouterCacheProvider options={{ nonce }}>
          <CssBaseline />
          <ParticipantProvider participant={participant}>
            {children}
          </ParticipantProvider>
        </AppRouterCacheProvider>
      </body>
    </html>
  )
}
