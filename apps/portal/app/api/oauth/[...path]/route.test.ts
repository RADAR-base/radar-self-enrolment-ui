import { afterEach, expect, test, vi } from 'vitest'

const fetch = vi.fn(async () => Response.json({ leaked: true }))
vi.stubGlobal('fetch', fetch)
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }))

import { GET, POST } from './route'

afterEach(() => { vi.unstubAllEnvs(); fetch.mockClear() })

test.each([['..', '..', 'admin', 'users'], ['../../actuator/env'], ['login', 'accept'], ['consent']])(
  'delegate mode: /api/oauth/%s never reaches platform-backend (R55, R64)', async () => {
    vi.stubEnv('BACKEND_MODE', 'delegate'); vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend/base')
    // The handlers take no arguments: whatever the path, nothing is forwarded.
    const g = await GET()
    const p = await POST()
    expect([g.status, p.status]).toEqual([503, 503])
    expect((await g.json()).error.type).toBe('not_available')
    expect(fetch).not.toHaveBeenCalled()
  })

test('direct mode: 404, served by the auth app', async () => {
  vi.stubEnv('BACKEND_MODE', 'direct')
  expect((await GET()).status).toBe(404)
  expect(fetch).not.toHaveBeenCalled()
})
