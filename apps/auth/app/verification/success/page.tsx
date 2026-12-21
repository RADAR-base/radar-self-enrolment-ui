import { Alert } from '@mui/material'
import { AuthCard } from '@/app/_components/authCard'

export default function Page() {
  return (
    <AuthCard title="Email verified">
      <Alert severity="success">
        Your email address has been verified.
      </Alert>
    </AuthCard>
  )
}
