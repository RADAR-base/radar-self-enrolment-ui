import { afterEach, expect, test, vi } from 'vitest'

// keto.ts reads KETO_READ_URL when it loads.
const load = async (url?: string) => {
  vi.resetModules()
  vi.stubEnv('KETO_READ_URL', url as any)
  return import('./keto')
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test('Keto not configured: claims cannot be built (no silent "no relationships")', async () => {
  const keto = await load(undefined)
  await expect(keto.buildClaimsFromKeto('u1')).rejects.toThrow(/KETO_READ_URL/)
  await expect(keto.checkRelationship({ namespace: 'n', object: 'o', relation: 'r', subject_id: 'u1' })).rejects.toThrow()
})

test.each([500, 403])('Keto answering %i fails closed: list throws, check throws', async (status) => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('err', { status })))
  const keto = await load('http://keto')
  await expect(keto.buildClaimsFromKeto('u1')).rejects.toThrow()
  await expect(keto.checkRelationship({ namespace: 'n', object: 'o', relation: 'r', subject_id: 'u1' })).rejects.toThrow()
})

test('Keto unreachable fails closed', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('t', 'TimeoutError')))
  const keto = await load('http://keto')
  await expect(keto.listRelationships({ subject_id: 'u1' })).rejects.toThrow()
})

test('a check that Keto denies is false; allowed is true; calls carry a deadline', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ allowed: false }))
    .mockResolvedValueOnce(Response.json({ allowed: true }))
    .mockResolvedValueOnce(Response.json({ relation_tuples: [{ namespace: 'roles', object: 'ROLE_X', relation: 'member', subject_id: 'u1' }] }))
  vi.stubGlobal('fetch', fetch)
  const keto = await load('http://keto')
  const q = { namespace: 'n', object: 'o', relation: 'r', subject_id: 'u1' }
  expect(await keto.checkRelationship(q)).toBe(false)
  expect(await keto.checkRelationship(q)).toBe(true)
  expect((await keto.buildClaimsFromKeto('u1')).roles).toEqual(['ROLE_X'])
  expect(String(fetch.mock.calls[0][0])).toContain('/relation-tuples/check/openapi?')
  for (const call of fetch.mock.calls) expect(call[1].signal).toBeInstanceOf(AbortSignal)
})

test('a Keto that keeps returning a next_page_token is cut off (fails closed, no endless loop)', async () => {
  const fetch = vi.fn().mockImplementation(async () => Response.json({ relation_tuples: [], next_page_token: 'again' }))
  vi.stubGlobal('fetch', fetch)
  const keto = await load('http://keto')
  await expect(keto.listAllRelationships({ subject_id: 'u1' })).rejects.toThrow(/pages/)
  expect(fetch.mock.calls.length).toBeLessThanOrEqual(100)
})
