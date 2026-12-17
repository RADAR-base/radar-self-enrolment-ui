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

// Kratos' PATCH reads the identity and writes the whole row back without a lock, and it refuses the
// JSON-Patch "test" op (ory/x jsonx.ApplyJSONPatch allows add/remove/replace only), so there is no
// compare-and-swap (R78). Instead:
//  - writes from this process are queued per identity, so they never overlap;
//  - each write patches only /metadata_admin/study/<id>, so Kratos applies it to the row it has just
//    read and a writer of other fields (MP) is not clobbered by a stale copy of ours;
//  - the record is read back, and the write redone if another replica's whole-row write replaced it.
// shortcut: two replicas writing one participant's study record can still race between the
// read-back and the other write; move study records to a store with transactions if that matters.
// On globalThis because Next.js can load this module more than once in one process.
const g = globalThis as { [k: symbol]: Map<string, Promise<unknown>> | undefined }
const QUEUES = Symbol.for("radar.auth.studyRecords.queues")
const queues = (g[QUEUES] ??= new Map<string, Promise<unknown>>())
function serialised<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn)
  queues.set(key, run)
  run.catch(() => {}).finally(() => { if (queues.get(key) === run) queues.delete(key) })
  return run
}

const MAX_ATTEMPTS = 5
const pointer = (s: string) => s.replace(/~/g, "~0").replace(/\//g, "~1")
// Postgres stores metadata as JSONB, which reorders keys: compare with sorted keys.
const canonical = (v: unknown): string => JSON.stringify(v, (_k, x) =>
  x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x)

async function updateStudy(kratosId: string, studyId: string, update: (record: StudyRecord) => StudyRecord) {
  await serialised(kratosId, async () => {
    let current = await readMetadataAdmin(kratosId)
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const next = update(current?.study?.[studyId] ?? {})
      // A nested "add" fails when its parents are missing, so the first write creates them.
      const op = !current ? { op: "add", path: "/metadata_admin", value: { study: { [studyId]: next } } }
        : !current.study ? { op: "add", path: "/metadata_admin/study", value: { [studyId]: next } }
        : { op: "add", path: `/metadata_admin/study/${pointer(studyId)}`, value: next }
      const res = await upstreamFetch(adminUrl(kratosId), {
        method: "PATCH",
        cache: "no-store",
        headers: { accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify([op]),
      })
      // Ids and status only in errors: Kratos' body can echo traits (R66).
      if (!res.ok) throw new Error(`Failed to update identity ${kratosId}: ${res.status}`)
      current = await readMetadataAdmin(kratosId)
      if (canonical(current?.study?.[studyId]) === canonical(next)) return
    }
    throw new Error(`Failed to update identity ${kratosId}: overwritten ${MAX_ATTEMPTS} times`)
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
