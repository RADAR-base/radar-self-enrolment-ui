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
  tasks?: Record<string, unknown>
}

function adminUrl(kratosId: string): string {
  const base = process.env.KRATOS_ADMIN_URL
  if (!base) throw new Error("KRATOS_ADMIN_URL is not configured")
  return `${base}/identities/${encodeURIComponent(kratosId)}`
}

async function readMetadataAdmin(kratosId: string): Promise<Record<string, any>> {
  const res = await upstreamFetch(adminUrl(kratosId), { cache: "no-store", headers: { accept: "application/json" } })
  if (!res.ok) throw new Error(`Failed to read identity ${kratosId}: ${res.status}`)
  return (await res.json()).metadata_admin ?? {}
}

/**
 * Replaces metadata_admin as a whole: a JSON-Patch "add" at a nested path fails
 * when its parents do not exist yet (e.g. a participant's first task).
 */
async function writeMetadataAdmin(kratosId: string, metadataAdmin: Record<string, any>): Promise<void> {
  const res = await upstreamFetch(adminUrl(kratosId), {
    method: "PATCH",
    cache: "no-store",
    headers: { accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify([{ op: "add", path: "/metadata_admin", value: metadataAdmin }]),
  })
  if (!res.ok) throw new Error(`Failed to update identity ${kratosId}: ${res.status} ${await res.text()}`)
}

async function updateStudy(kratosId: string, studyId: string, update: (record: StudyRecord) => StudyRecord) {
  const metadata = await readMetadataAdmin(kratosId)
  const studies = metadata.study ?? {}
  await writeMetadataAdmin(kratosId, {
    ...metadata,
    study: { ...studies, [studyId]: update(studies[studyId] ?? {}) },
  })
}

export async function getStudyRecord(kratosId: string, studyId: string): Promise<StudyRecord> {
  return (await readMetadataAdmin(kratosId)).study?.[studyId] ?? {}
}

export async function setStudyStatus(kratosId: string, studyId: string, status: StudyStatus): Promise<void> {
  await updateStudy(kratosId, studyId, (record) => ({ ...record, status }))
}

export async function saveTask(kratosId: string, studyId: string, taskId: string, task: unknown): Promise<void> {
  await updateStudy(kratosId, studyId, (record) => ({
    ...record,
    tasks: { ...(record.tasks ?? {}), [taskId]: task },
  }))
}
