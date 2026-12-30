/**
 * What joining a study stores, and where. Traits (which participants could edit while Kratos
 * profile updates were on) only say which study the account is for. What the participant
 * agreed to and answered goes to metadata_admin, which they can't change:
 *   metadata_admin.study[studyId] = { status, consent, additional, tasks }
 *
 * Kept free of imports so it can be tested with plain `node --test`.
 */

type Answers = { [key: string]: unknown }

export interface ProjectTraits {
  id: string
  userId: string
  name?: string
  version?: string
}

export interface StudyRecord {
  status: 'enrolled'
  consent?: Answers
  additional?: Answers
}

const isAnswers = (value: unknown): value is Answers => value != null && typeof value === 'object' && !Array.isArray(value)
const optionalString = (value: unknown) => (typeof value === 'string' && value !== '' ? value : undefined)

/** traits.projects[] entry for a new participant: only which study, whatever else the caller sent. */
export function projectTraits(studyId: string, userId: string, traits: unknown): ProjectTraits {
  const given = isAnswers(traits) ? traits : {}
  const project: ProjectTraits = { id: studyId, userId }
  const name = optionalString(given.name)
  const version = optionalString(given.version)
  if (name) project.name = name
  if (version) project.version = version
  return project
}

/** metadata_admin.study[studyId] for a new participant. */
export function newStudyRecord(request: { consent?: unknown, additional?: unknown }): StudyRecord {
  const record: StudyRecord = { status: 'enrolled' }
  if (isAnswers(request.consent)) record.consent = request.consent
  if (isAnswers(request.additional)) record.additional = request.additional
  return record
}
