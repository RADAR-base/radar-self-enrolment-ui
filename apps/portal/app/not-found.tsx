import DefaultThemeProvider from "@radar/shared/ui/defaultThemeProvider"
import { BackButton, StatusPage } from "@/_ui/components/base/statusPage"

export default function NotFound() {
  return (
    <DefaultThemeProvider>
      <StatusPage
        fullScreen
        title="Page not found"
        message="This link may be out of date, or the address may be mistyped. Start again from the study website or the email you were sent."
      >
        <BackButton variant="contained" />
      </StatusPage>
    </DefaultThemeProvider>
  )
}
