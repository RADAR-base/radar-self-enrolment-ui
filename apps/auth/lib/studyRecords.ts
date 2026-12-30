/**
 * Per-study participant records (enrolment status, task responses) stored on the
 * Kratos identity's metadata_admin, in the layout origin/dev already writes:
 *   metadata_admin.study[studyId] = { status, consent, additional, tasks: { [taskId]: ... } }
 * where a task is the full response (direct mode) or { completedAt } (answers sent elsewhere).
 * Uses the Kratos admin API. Server-side only.
 *
 * Writes change only their own value with JSON Patch (./metadataPatch), so concurrent
 * writes to different values don't overwrite each other.
 */
import { setInMetadataAdmin } from "./metadataPatch"

type StudyStatus = "enrolled" | "active" | "complete"

interface StudyRecord {
  status?: StudyStatus
  consent?: Record<string, unknown>
  additional?: Record<string, unknown>
  tasks?: Record<string, unknown>
}

// A write is retried when another write changed a parent it had to create
const WRITE_ATTEMPTS = 3

function adminUrl(kratosId: string): string {
  const base = process.env.KRATOS_ADMIN_URL
  if (!base) throw new Error("KRATOS_ADMIN_URL is not configured")
  return `${base}/identities/${encodeURIComponent(kratosId)}`
}

async function readMetadataAdmin(kratosId: string): Promise<Record<string, any>> {
  const res = await fetch(adminUrl(kratosId), { cache: "no-store", headers: { accept: "application/json" } })
  if (!res.ok) throw new Error(`Failed to read identity ${kratosId}: ${res.status}`)
  return (await res.json()).metadata_admin ?? {}
}

/** Sets metadata_admin[...path] = value, leaving everything else as it is. */
export async function setMetadataAdmin(kratosId: string, path: string[], value: unknown): Promise<void> {
  let lastError = ""
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt++) {
    const patch = setInMetadataAdmin(await readMetadataAdmin(kratosId), path, value)
    const res = await fetch(adminUrl(kratosId), {
      method: "PATCH",
      cache: "no-store",
      headers: { accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    })
    if (res.ok) return
    lastError = `${res.status} ${await res.text()}`
    // A failed "test" means another write changed the record since it was read: read it again
    if (!patch.some((op) => op.op === "test")) break
  }
  throw new Error(`Failed to update identity ${kratosId}: ${lastError}`)
}

export async function getStudyRecord(kratosId: string, studyId: string): Promise<StudyRecord> {
  return (await readMetadataAdmin(kratosId)).study?.[studyId] ?? {}
}

export async function setStudyStatus(kratosId: string, studyId: string, status: StudyStatus): Promise<void> {
  await setMetadataAdmin(kratosId, ["study", studyId, "status"], status)
}

export async function saveTask(kratosId: string, studyId: string, taskId: string, task: unknown): Promise<void> {
  await setMetadataAdmin(kratosId, ["study", studyId, "tasks", taskId], task)
}
