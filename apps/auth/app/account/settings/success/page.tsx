import { Alert } from '@mui/material'
import { AuthCard } from '@/app/_components/authCard'

export default function Page() {
  return (
    <AuthCard title="Password updated">
      <Alert severity="success">
        Your new password is set. You can close this page and sign in again from the app or study site you came from.
      </Alert>
    </AuthCard>
  )
}
