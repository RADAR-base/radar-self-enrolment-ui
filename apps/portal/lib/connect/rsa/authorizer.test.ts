import { afterEach, beforeEach, expect, test, vi } from 'vitest'

beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('RSA_BACKEND_URL', 'http://rsa'); vi.stubEnv('RSA_FRONTEND_URL', 'http://rsa-ui')
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test.each([
  ['stopped', () => Promise.reject(new TypeError('fetch failed'))],
  ['answering 500', async () => new Response('secret upstream body', { status: 500 })],
])('rest-source-auth %s -> RSA_UNAVAILABLE, and its body is never logged', async (_, impl) => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(impl))
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {})
  const rsa = await import('./authorizer')
  expect(await rsa.makeRestSourceUser('tok', 'mp1', 'paprka', 'Oura')).toBe(rsa.RSA_UNAVAILABLE)
  expect(await rsa.getRestSourceAuthLink('tok', 'rsa1', '/x')).toBe(rsa.RSA_UNAVAILABLE)
  expect(JSON.stringify(logs.mock.calls.map((c) => c.map(String)))).not.toMatch(/secret upstream body|tok|mp1/)
})

test('a refusal (4xx) is null, with no upstream body in the logs', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('participant mp1 body', { status: 400 })))
  const logs = vi.spyOn(console, 'error').mockImplementation(() => {})
  const rsa = await import('./authorizer')
  expect(await rsa.makeRestSourceUser('tok', 'mp1', 'paprka', 'Oura')).toBeNull()
  expect(JSON.stringify(logs.mock.calls.map((c) => c.map(String)))).not.toMatch(/participant mp1 body/)
})
