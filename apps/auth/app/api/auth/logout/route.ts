import { logoutCurrentUser } from "@/lib/logout"

export async function GET() {
  return logoutCurrentUser()
}
