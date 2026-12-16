/**
 * Per-study participant records (enrolment status, task responses) stored on the
 * Kratos identity's metadata_admin, in the layout origin/dev already writes:
 *   metadata_admin.study[studyId] = { status, tasks: { [taskId]: ActiveTaskResponse } }
 * Uses the Kratos admin API. Server-side only.
 */

import { upstreamFetch } from "@radar/shared/util/upstream"

type StudyStatus = "enrolled" | "active" | "complete"

interface StudyRecord {
  status?: StudyStatus
  consent?: unknown
  tasks?: Record<string, unknown>
}

function adminUrl(kratosId: string): string {
  const base = process.env.KRATOS_ADMIN_URL
  if (!base) throw new Error("KRATOS_ADMIN_URL is not configured")
  return `${base}/identities/${encodeURIComponent(kratosId)}`
}

/** The identity's metadata_admin exactly as Kratos holds it (null when unset). */
async function readMetadataAdmin(kratosId: string): Promise<Record<string, any> | null> {
  const res = await upstreamFetch(adminUrl(kratosId), { cache: "no-store", headers: { accept: "application/json" } })
  if (!res.ok) throw new Error(`Failed to read identity ${kratosId}: ${res.status}`)
  return (await res.json()).metadata_admin ?? null
}

// Kratos' PATCH reads the identity and writes the whole row back without a lock, so two overlapping
// writers lose an update (R78). Writes from this process are queued per identity; writers elsewhere
// (another replica, MP) are caught by the JSON-Patch "test" on the value we read, and we retry.
const queues = new Map<string, Promise<unknown>>()
function serialised<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn)
  queues.set(key, run)
  run.catch(() => {}).finally(() => { if (queues.get(key) === run) queues.delete(key) })
  return run
}

const MAX_ATTEMPTS = 5

async function updateStudy(kratosId: string, studyId: string, update: (record: StudyRecord) => StudyRecord) {
  await serialised(kratosId, async () => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const current = await readMetadataAdmin(kratosId)
      const studies = current?.study ?? {}
      const next = { ...current, study: { ...studies, [studyId]: update(studies[studyId] ?? {}) } }
      // Replaces metadata_admin as a whole: a JSON-Patch "add" at a nested path fails when its
      // parents do not exist yet (e.g. a participant's first task).
      const res = await upstreamFetch(adminUrl(kratosId), {
        method: "PATCH",
        cache: "no-store",
        headers: { accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify([
          { op: "test", path: "/metadata_admin", value: current },
          { op: "add", path: "/metadata_admin", value: next },
        ]),
      })
      if (res.ok) return
      // Kratos answers 400 when the "test" fails: someone else wrote first. Ids and status only in errors.
      if (res.status !== 400) throw new Error(`Failed to update identity ${kratosId}: ${res.status}`)
    }
    throw new Error(`Failed to update identity ${kratosId}: still conflicting after ${MAX_ATTEMPTS} attempts`)
  })
}

export async function getStudyRecord(kratosId: string, studyId: string): Promise<StudyRecord> {
  return (await readMetadataAdmin(kratosId))?.study?.[studyId] ?? {}
}

export async function setStudyStatus(kratosId: string, studyId: string, status: StudyStatus): Promise<void> {
  await updateStudy(kratosId, studyId, (record) => ({ ...record, status }))
}

/** Enrolment plus the signed consent, kept where the participant cannot edit it (unlike traits). */
export async function recordEnrolment(kratosId: string, studyId: string, consent: unknown): Promise<void> {
  await updateStudy(kratosId, studyId, (record) => ({ ...record, status: "enrolled", ...(consent === undefined ? {} : { consent }) }))
}

export async function saveTask(kratosId: string, studyId: string, taskId: string, task: unknown): Promise<void> {
  await updateStudy(kratosId, studyId, (record) => ({
    ...record,
    tasks: { ...(record.tasks ?? {}), [taskId]: task },
  }))
}
