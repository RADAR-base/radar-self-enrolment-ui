import 'server-only'
import { whoAmI } from "./kratos"
import { participantSubject } from "./participant"

export type UserSession = {
  session: any
  identity: any
  kratosId: string
  /** Participants: metadata_public.mp_login (undefined until MP links the account); others: Kratos id. */
  userId: string | undefined
  schemaId: string
}

export async function getSession(): Promise<UserSession | null> {
  const res = await whoAmI()
  if (!res.ok) return null

  const session = await res.json()
  const identity = session.identity

  return {
    session,
    identity,
    kratosId: identity.id,
    userId: participantSubject(identity),
    schemaId: identity.schema_id,
  }
}

export function isParticipant(session: UserSession): boolean {
  return session.schemaId === "subject"
}
