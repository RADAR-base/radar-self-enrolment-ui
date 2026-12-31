"use server"
import { whoAmI } from "./kratos"

export type UserSession = {
  session: any
  identity: any
  kratosId: string
  userId: string
  schemaId: string
}

export async function getSession(): Promise<UserSession | null> {
  const res = await whoAmI()
  if (!res.ok) return null

  const session = await res.json()
  const identity = session.identity
  const projects: any[] = identity?.traits?.projects ?? []

  return {
    session,
    identity,
    kratosId: identity.id,
    userId: projects[0]?.userId ?? identity.id,
    schemaId: identity.schema_id,
  }
}

export function isParticipant(session: UserSession): boolean {
  return session.schemaId === "subject"
}
