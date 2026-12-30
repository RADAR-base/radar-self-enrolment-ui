/**
 * Whether an identity takes part in a study: one of its projects (traits.projects, set when
 * joining) is that study. Kept free of imports so it can be tested with plain `node --test`.
 */
export function isEnrolledIn(identity: { traits?: { projects?: unknown } } | undefined, studyId: string): boolean {
  const projects = identity?.traits?.projects
  return Array.isArray(projects) && projects.some((p) => p != null && typeof p === 'object' && (p as { id?: unknown }).id === studyId)
}

/** Task IDs end up in storage paths and URLs: protocol names, not arbitrary text. */
export function isTaskId(value: string): boolean {
  return /^[A-Za-z0-9._-]{1,100}$/.test(value)
}
