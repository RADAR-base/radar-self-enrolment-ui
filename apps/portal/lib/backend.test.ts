import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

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

test('delegate mode: only project status reaches platform-backend; the R55 endpoints answer 503 not_available', async () => {
  vi.stubEnv('BACKEND_MODE', 'delegate')
  const backend = await import('./backend')
  fetch.mockResolvedValue(Response.json({ acceptingEnrolment: true }))
  const calls = [
    backend.getSession(), backend.getStudyStatus('s1', 'u1'), backend.getStudyTasks('s1', 'u1'), backend.getStudyTask('s1', 'u1', 't1'),
    backend.submitStudyTask('s1', 'u1', 't1', {}), backend.joinProject('s1', { email: 'a@b.c', password: 'p', traits: {} }),
    backend.getParticipantConsent('s1', 'u1'), backend.authorize('sep', null),
  ]
  for (const res of await Promise.all(calls)) {
    expect(res.status).toBe(503)
    expect((await res.json()).error.type).toBe('not_available')
  }
  expect(fetch).not.toHaveBeenCalled()
  expect((await backend.getProjectStatus('s1')).status).toBe(200)
  expect(String(fetch.mock.calls[0][0])).toBe('http://backend/projects/s1/status')
})

test.each(['..', '.', '%2e%2e', 'a/../../admin', 'a\\b'])('delegate project status never leaves /projects/<id>/status (%j)', async (id) => {
  vi.stubEnv('BACKEND_MODE', 'delegate')
  vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend/base')
  const backend = await import('./backend')
  fetch.mockResolvedValue(Response.json({ acceptingEnrolment: true }))
  const res = await backend.getProjectStatus(decodeURIComponent(id))
  for (const call of fetch.mock.calls) expect(new URL(String(call[0])).pathname).toMatch(/^\/base\/projects\/[^/]+\/status$/)
  if (fetch.mock.calls.length === 0) expect(res.status).toBe(404)
})

describe('direct mode without PLATFORM_BACKEND_URL fails closed', () => {
  const status = async () => { vi.stubEnv('PLATFORM_BACKEND_URL', ''); return (await (await import('./backend')).getProjectStatus('s1')).json() }

  test.each([undefined, '', 'TRUE', '1'])('ALLOW_ENROLMENT_WITHOUT_STATUS=%j -> closed', async (v) => {
    if (v !== undefined) vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', v)
    expect((await status()).acceptingEnrolment).toBe(false)
  })

  test('exact true opens it, with no backend call', async () => {
    vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', 'true')
    expect((await status()).acceptingEnrolment).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })
})
