import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getStudyRecord, saveTask, setStudyStatus } from './studyRecords'

/**
 * A fake Kratos admin API with Kratos' real behaviour: PATCH reads the identity, applies the JSON Patch,
 * and writes the whole row back later, without a lock, so overlapping writers can lose an update. Like
 * Kratos (ory/x jsonx.ApplyJSONPatch), it accepts only add, remove and replace: "test" is a 400.
 */
let stored: any
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const rand = () => Math.floor(Math.random() * 5)
const unescape = (s: string) => s.replace(/~1/g, '/').replace(/~0/g, '~')
function applyAdd(doc: any, path: string, value: unknown) {
  const keys = path.slice(1).split('/').map(unescape)
  let node = doc
  for (const k of keys.slice(0, -1)) {
    if (node[k] === undefined || node[k] === null) throw new Error('missing parent')
    node = node[k]
  }
  node[keys.at(-1)!] = value
}
function fakeKratos(otherWriter?: () => void) {
  return vi.fn(async (_url: string, init: RequestInit = {}) => {
    await sleep(rand())
    if (!init.method || init.method === 'GET') return Response.json(structuredClone(stored))
    const snapshot = structuredClone(stored)
    await sleep(rand())
    for (const op of JSON.parse(String(init.body))) {
      if (!['add', 'remove', 'replace'].includes(op.op)) return Response.json({ error: { message: `unsupported operation: ${op.op}` } }, { status: 400 })
      try { applyAdd(snapshot, op.path, op.value) } catch { return Response.json({ error: { message: 'bad path' } }, { status: 400 }) }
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

test('another writer (another replica, MP) between our read and our write is not overwritten', async () => {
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

test('the first write creates the parents; study ids are escaped as JSON pointers', async () => {
  stored = { id: 'k1', metadata_admin: null }
  vi.stubGlobal('fetch', fakeKratos())
  await saveTask('k1', 'a/b~c', 't1', 1)
  await setStudyStatus('k1', 'a/b~c', 'active')
  await saveTask('k1', 'other', 't2', 2)
  expect(stored.metadata_admin.study).toEqual({ 'a/b~c': { status: 'active', tasks: { t1: 1 } }, other: { tasks: { t2: 2 } } })
})

test('a write overwritten by another replica is detected on read-back and redone', async () => {
  const kratos = fakeKratos()
  let clobber = true
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    const res = await kratos(url, init)
    if (init.method === 'PATCH' && clobber) {
      // Another replica's whole-row write, from a read taken before ours, lands right after ours.
      clobber = false
      stored = { id: 'k1', metadata_admin: { other: { kept: true }, study: { paprka: { tasks: { theirs: 1 } } } } }
    }
    return res
  }))
  await saveTask('k1', 'paprka', 'mine', 1)
  expect(stored.metadata_admin.study.paprka.tasks).toEqual({ theirs: 1, mine: 1 })
})

test('Kratos errors never log the response body', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init: RequestInit = {}) => init.method === 'PATCH'
    ? new Response('{"error":"a@b.c is invalid"}', { status: 422 }) : Response.json(stored)))
  await expect(saveTask('k1', 'paprka', 't1', 1)).rejects.toThrow()
  const msg = await saveTask('k1', 'paprka', 't1', 1).catch((e) => String(e))
  expect(msg).not.toContain('a@b.c')
})

test('two loaded copies of the module share one queue per identity', async () => {
  let inFlight = 0, peak = 0
  const kratos = fakeKratos()
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    inFlight++; peak = Math.max(peak, inFlight)
    try { return await kratos(url, init) } finally { inFlight-- }
  }))
  vi.resetModules()
  const a = await import('./studyRecords')
  vi.resetModules()
  const b = await import('./studyRecords')
  expect(b.saveTask).not.toBe(a.saveTask)
  await Promise.all([a.saveTask('k1', 'paprka', 't0', 0), b.saveTask('k1', 'paprka', 't1', 1), a.saveTask('k1', 'paprka', 't2', 2), b.saveTask('k1', 'paprka', 't3', 3)])
  expect(peak).toBe(1)
})
