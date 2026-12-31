import { Button } from "@mui/material"
import { AuthCard } from "@/app/_components/authCard"
import { withBasePath } from "@radar/shared/util/links"

// Kratos' error ui_url ({BASEPATH}/error, redirected here by the portal) receives ?id=<error id>.
async function getKratosError(id: string): Promise<{ message?: string, reason?: string } | null> {
  try {
    const res = await fetch(`${process.env.KRATOS_URL}/self-service/errors?id=${encodeURIComponent(id)}`, {
      cache: "no-store",
      headers: { accept: "application/json" },
    })
    if (!res.ok) return null
    return (await res.json())?.error ?? null
  } catch {
    return null
  }
}

export default async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams
  const error = id ? await getKratosError(id) : null
  return (
    <AuthCard
      title="Something went wrong"
      subtitle={error?.reason ?? error?.message ?? "An unexpected error occurred. Please try again."}
    >
      <Button variant="contained" size="large" fullWidth href={withBasePath("/auth/login")}>Back to sign in</Button>
    </AuthCard>
  )
}
