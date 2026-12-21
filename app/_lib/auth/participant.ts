/**
 * Who a Kratos identity is to RADAR. Participants are identified only by what ManagementPortal
 * writes to metadata_public. Traits can be edited by the user, so they never decide identity or
 * enrolment.
 */
export interface ParticipantIdentity {
  id: string
  schema_id?: string
  metadata_public?: { mp_login?: unknown, roles?: unknown } | null
}

/** OAuth subject: the ManagementPortal login for participants (undefined: refuse), else the identity id. */
export function participantSubject(identity: ParticipantIdentity): string | undefined {
  if (identity.schema_id === 'subject') {
    const login = identity.metadata_public?.mp_login
    return typeof login === 'string' && login ? login : undefined
  }
  return identity.id
}

const PARTICIPANT_SUFFIX = ':ROLE_PARTICIPANT'

/** Projects the identity participates in, from its ManagementPortal roles (`<project>:ROLE_PARTICIPANT`). */
export function participantProjects(identity: ParticipantIdentity): string[] {
  const roles = identity.metadata_public?.roles
  return (Array.isArray(roles) ? roles : [])
    .filter((role): role is string => typeof role === 'string' && role.endsWith(PARTICIPANT_SUFFIX))
    .map((role) => role.slice(0, -PARTICIPANT_SUFFIX.length))
}
