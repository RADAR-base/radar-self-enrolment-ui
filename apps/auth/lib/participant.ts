/**
 * Who a Kratos identity is to RADAR. Participants are identified only by what ManagementPortal
 * writes to metadata_public (not user-editable); traits are editable through Kratos' settings
 * flow, so they are never used for identity or enrolment.
 */
export interface ParticipantIdentity {
  id: string
  schema_id?: string
  metadata_public?: { mp_login?: unknown, roles?: unknown } | null
}

/** Hydra subject: participants -> metadata_public.mp_login (undefined: refuse), others -> identity id. */
export function participantSubject(identity: ParticipantIdentity): string | undefined {
  if (identity?.schema_id === "subject") {
    const login = identity.metadata_public?.mp_login
    return typeof login === "string" && login ? login : undefined
  }
  return identity?.id
}

const PARTICIPANT_SUFFIX = ":ROLE_PARTICIPANT"

/** Projects the identity participates in, from MP's roles (`<project>:ROLE_PARTICIPANT`). */
export function participantProjects(identity: ParticipantIdentity): string[] {
  const roles = identity?.metadata_public?.roles
  return (Array.isArray(roles) ? roles : [])
    .filter((r): r is string => typeof r === "string" && r.endsWith(PARTICIPANT_SUFFIX))
    .map((r) => r.slice(0, -PARTICIPANT_SUFFIX.length))
}
