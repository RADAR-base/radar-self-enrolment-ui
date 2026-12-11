import { Card, CardContent, Link, Typography } from "@mui/material"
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
    <Card sx={{ width: 380 }}>
      <CardContent>
        <Typography variant="h1" gutterBottom>Something went wrong</Typography>
        <Typography gutterBottom>{error?.reason ?? error?.message ?? "An unexpected error occurred. Please try again."}</Typography>
        <Link href={withBasePath("/auth/login")}>Back to sign in</Link>
      </CardContent>
    </Card>
  )
}
