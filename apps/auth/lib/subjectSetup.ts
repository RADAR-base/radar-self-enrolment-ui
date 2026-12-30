/**
 * After a participant registers, Management Portal creates their subject from a Kratos webhook
 * that Kratos fires without waiting, then writes their login to the identity's metadata_public.
 * Until it has, they can't connect the study apps. waitForSubject checks for that for a few
 * seconds after joining, so the portal can tell the participant if their account isn't ready.
 * It only reads Kratos; creating missing subjects is up to Management Portal and platform-backend.
 *
 * Kept free of imports so it can be tested with plain `node --test`.
 */

export interface SubjectIdentity {
  id: string
  metadata_public?: { mp_login?: unknown } | null
}

export interface WaitForSubjectDeps {
  /** The identity as Kratos has it now; null if it can't be read. */
  getIdentity: (id: string) => Promise<SubjectIdentity | null>
  sleep: (ms: number) => Promise<void>
  attempts?: number
  delayMs?: number
}

/** Whether Management Portal has set up the identity (written its login). */
export const hasSubject = (identity: SubjectIdentity | null | undefined): boolean => {
  const login = identity?.metadata_public?.mp_login
  return typeof login === 'string' && login !== ''
}

export async function waitForSubject(id: string, deps: WaitForSubjectDeps): Promise<boolean> {
  const attempts = deps.attempts ?? 10
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await deps.sleep(deps.delayMs ?? 500)
    if (hasSubject(await deps.getIdentity(id))) return true
  }
  return false
}
