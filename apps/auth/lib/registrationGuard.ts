/**
 * Registration guard. Participants may only register by joining a study through the portal,
 * which checks eligibility, consent and that the study is open. Kratos's registration API is
 * public, though, so anyone could otherwise register straight there with any study in their
 * traits, and Management Portal would create a subject for it.
 *
 * When the auth app registers a participant (./join), it signs which study, study user ID and
 * email the registration is for, and sends that in the flow's transient payload. Kratos calls
 * the guard (app/api/registration-guard) before saving the identity; the guard refuses any
 * registration without a valid, matching signature, so Kratos saves nothing and Management
 * Portal's webhook never runs.
 *
 * The signing key is derived from TOKEN_HOOK_API_KEY and never leaves the auth app.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

/** Field of the Kratos flow's transient payload that carries the signature. */
export const TRANSIENT_FIELD = 'radar_registration'

// Long enough for the registration request, short enough that a leaked one is soon useless
const LIFETIME_SECONDS = 5 * 60

interface Claims {
  v: 1
  studyId: string
  userId: string
  email: string
  exp: number
}

const normalEmail = (email: string) => email.trim().toLowerCase()

function signingKey(secret: string): Buffer {
  // A key for this purpose only, so a signature can't be mistaken for the token hook's key
  return createHmac('sha256', secret).update('radar-registration-guard/v1').digest()
}

const mac = (secret: string, data: string) => createHmac('sha256', signingKey(secret)).update(data).digest('base64url')

export function signRegistration(
  registration: { studyId: string, userId: string, email: string },
  secret: string,
  now: Date = new Date(),
): string {
  const claims: Claims = {
    v: 1,
    studyId: registration.studyId,
    userId: registration.userId,
    email: normalEmail(registration.email),
    exp: Math.floor(now.getTime() / 1000) + LIFETIME_SECONDS,
  }
  const data = Buffer.from(JSON.stringify(claims)).toString('base64url')
  return `${data}.${mac(secret, data)}`
}

export type GuardResult = { ok: true } | { ok: false, reason: string }

/**
 * Checks what Kratos sends the guard: { identity, payload } where payload is the flow's
 * transient payload (see the radar-kratos chart's registration hook).
 */
export function checkRegistration(body: unknown, secret: string, now: Date = new Date()): GuardResult {
  const identity = (body as { identity?: any } | null)?.identity
  const token = (body as { payload?: any } | null)?.payload?.[TRANSIENT_FIELD]
  if (!secret) return { ok: false, reason: 'no signing key configured' }
  if (identity?.schema_id !== 'subject') return { ok: false, reason: `schema ${identity?.schema_id} can't self-register` }
  if (typeof token !== 'string') return { ok: false, reason: 'not registered through the portal (no signature)' }

  const [data, signature, ...rest] = token.split('.')
  if (!data || !signature || rest.length > 0) return { ok: false, reason: 'malformed signature' }
  const expected = Buffer.from(mac(secret, data))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: 'bad signature' }

  let claims: Claims
  try {
    claims = JSON.parse(Buffer.from(data, 'base64url').toString())
  } catch {
    return { ok: false, reason: 'malformed signature' }
  }
  if (claims.v !== 1 || typeof claims.exp !== 'number') return { ok: false, reason: 'unknown signature version' }
  if (claims.exp < now.getTime() / 1000) return { ok: false, reason: 'signature expired' }

  const projects = identity?.traits?.projects
  const email = identity?.traits?.email
  if (typeof email !== 'string' || normalEmail(email) !== claims.email) return { ok: false, reason: 'email differs from the signed one' }
  if (!Array.isArray(projects) || projects.length !== 1) return { ok: false, reason: 'must be exactly one study' }
  if (projects[0]?.id !== claims.studyId || projects[0]?.userId !== claims.userId) {
    return { ok: false, reason: 'study or user ID differs from the signed one' }
  }
  return { ok: true }
}
