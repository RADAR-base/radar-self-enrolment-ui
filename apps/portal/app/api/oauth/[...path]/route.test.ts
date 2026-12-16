import { afterEach, expect, test, vi } from 'vitest'

const fetch = vi.fn(async () => Response.json({ leaked: true }))
vi.stubGlobal('fetch', fetch)
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }))

import { NextRequest } from 'next/server'
import { GET, POST } from './route'

afterEach(() => { vi.unstubAllEnvs(); fetch.mockClear() })

const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) })

test.each([['..', '..', 'admin', 'users'], ['../../actuator/env'], ['login', 'accept'], ['consent']])(
  'delegate mode: /api/oauth/%s never reaches platform-backend (R55, R64)', async (...path) => {
    vi.stubEnv('BACKEND_MODE', 'delegate'); vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend/base')
    const g = await GET(new NextRequest('http://portal/api/oauth/x'), ctx(path))
    const p = await POST(new NextRequest('http://portal/api/oauth/x', { method: 'POST', body: '{}' }), ctx(path))
    expect([g.status, p.status]).toEqual([503, 503])
    expect((await g.json()).error.type).toBe('not_available')
    expect(fetch).not.toHaveBeenCalled()
  })

test('direct mode: 404, served by the auth app', async () => {
  vi.stubEnv('BACKEND_MODE', 'direct')
  expect((await GET(new NextRequest('http://portal/api/oauth/x'), ctx(['consent']))).status).toBe(404)
  expect(fetch).not.toHaveBeenCalled()
})
