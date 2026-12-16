import { afterEach, beforeEach, expect, test, vi } from 'vitest'

vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [{ name: 'ory_session', value: 's' }], set: () => {} }) }))

const fetch = vi.fn()
beforeEach(() => {
  vi.resetModules()
  vi.stubEnv('AUTH_INTERNAL_URL', 'http://auth:3001')
  vi.stubEnv('INTERNAL_API_KEY', 'k')
  vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend')
  fetch.mockReset()
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test.each(['direct', 'delegate'])('%s mode: every backend call has a deadline and fails 503', async (mode) => {
  vi.stubEnv('BACKEND_MODE', mode)
  const backend = await import('./backend')
  fetch.mockResolvedValue(Response.json({}))
  await backend.getSession()
  await backend.joinProject('s1', { email: 'a@b.c', password: 'p', traits: {} })
  await backend.getProjectStatus('s1')
  for (const call of fetch.mock.calls) expect(call[1].signal).toBeInstanceOf(AbortSignal)

  fetch.mockRejectedValue(new DOMException('t', 'TimeoutError'))
  expect((await backend.getSession()).status).toBe(503)
  expect((await backend.getProjectStatus('s1')).status).toBe(503)
})
