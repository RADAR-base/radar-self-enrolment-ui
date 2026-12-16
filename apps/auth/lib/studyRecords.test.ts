import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getStudyRecord, saveTask, setStudyStatus } from './studyRecords'

/**
 * A fake Kratos admin API with Kratos' real weakness: PATCH reads the identity, applies the JSON Patch
 * (including "test"), and writes the whole row back later, without a lock. Two overlapping writers
 * therefore lose an update unless the caller guards against it.
 */
let stored: any
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rand = () => Math.floor(Math.random() * 5)
function fakeKratos(otherWriter?: () => void) {
  return vi.fn(async (_url: string, init: RequestInit = {}) => {
    await sleep(rand())
    if (!init.method || init.method === 'GET') return Response.json(structuredClone(stored))
    const snapshot = structuredClone(stored)
    await sleep(rand())
    for (const op of JSON.parse(String(init.body))) {
      const path = op.path.slice(1)
      if (op.op === 'test' && JSON.stringify(snapshot[path] ?? null) !== JSON.stringify(op.value)) {
        return Response.json({ error: { message: 'test failed' } }, { status: 400 })
      }
      if (op.op === 'add' || op.op === 'replace') snapshot[path] = op.value
    }
    otherWriter?.()
    await sleep(rand())
    stored = snapshot
    return Response.json(snapshot)
  })
}

beforeEach(() => {
  stored = { id: 'k1', metadata_admin: { other: { kept: true } } }
  vi.stubEnv('KRATOS_ADMIN_URL', 'http://kratos-admin')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('8 concurrent task saves for one participant: all 8 are stored (R78)', async () => {
  vi.stubGlobal('fetch', fakeKratos())
  await Promise.all(Array.from({ length: 8 }, (_, i) => saveTask('k1', 'paprka', `t${i}`, { n: i })))
  expect(Object.keys((await getStudyRecord('k1', 'paprka')).tasks ?? {}).sort()).toEqual(['t0', 't1', 't2', 't3', 't4', 't5', 't6', 't7'])
  expect(stored.metadata_admin.other).toEqual({ kept: true })
})

test('a status write racing the task saves is kept too', async () => {
  vi.stubGlobal('fetch', fakeKratos())
  await Promise.all([setStudyStatus('k1', 'paprka', 'active'), ...Array.from({ length: 4 }, (_, i) => saveTask('k1', 'paprka', `t${i}`, i))])
  const record = await getStudyRecord('k1', 'paprka')
  expect(record.status).toBe('active')
  expect(Object.keys(record.tasks ?? {})).toHaveLength(4)
})

test('another writer (another replica, MP) between our read and our write is detected and retried, not overwritten', async () => {
  const kratos = fakeKratos()
  let first = true
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    if (init.method === 'PATCH' && first) { // lands after our GET, before our PATCH
      first = false
      stored = { ...stored, metadata_admin: { ...stored.metadata_admin, mp: 'wrote' } }
    }
    return kratos(url, init)
  }))
  await saveTask('k1', 'paprka', 't1', 1)
  expect(stored.metadata_admin.mp).toBe('wrote')
  expect(stored.metadata_admin.study.paprka.tasks).toEqual({ t1: 1 })
})

test('Kratos errors never log the response body', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit = {}) => init.method === 'PATCH'
    ? new Response('{"error":"a@b.c is invalid"}', { status: 422 }) : Response.json(stored)))
  await expect(saveTask('k1', 'paprka', 't1', 1)).rejects.toThrow()
  const msg = await saveTask('k1', 'paprka', 't1', 1).catch((e) => String(e))
  expect(msg).not.toContain('a@b.c')
})
