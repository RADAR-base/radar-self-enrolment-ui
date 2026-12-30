import { AuthCard } from "@/app/_components/authCard"

/**
 * Accounts are only created by joining a study (the portal checks eligibility and consent);
 * Kratos's registration guard refuses any other sign-up.
 */
export default function Page() {
  return (
    <AuthCard
      title="Join a study to create an account"
      subtitle="Your account is created when you join a study. Go to the study's page and choose to take part."
    />
  )
}
