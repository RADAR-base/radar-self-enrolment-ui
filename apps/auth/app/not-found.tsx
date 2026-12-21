import { Button } from "@mui/material"
import { withBasePath } from "@radar/shared/util/links"
import { AuthCard } from "@/app/_components/authCard"

export default function NotFound() {
  return (
    <AuthCard title="Page not found" subtitle="This link may be out of date. Start again from the app or study site you came from.">
      <Button variant="contained" size="large" fullWidth href={withBasePath("/auth/login")}>Go to sign in</Button>
    </AuthCard>
  )
}
