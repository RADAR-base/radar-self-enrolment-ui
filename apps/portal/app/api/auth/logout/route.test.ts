import { beforeEach, expect, test, vi } from 'vitest'

const { directLogout, cookieJar } = vi.hoisted(() => ({
  directLogout: vi.fn(),
  cookieJar: { getAll: vi.fn(() => [{ name: 'sep_access_token' }, { name: 'ory_kratos_session' }, { name: 'other' }]), delete: vi.fn() },
}))
vi.mock('@/lib/backend.direct', () => ({ logout: directLogout }))
vi.mock('next/headers', () => ({ cookies: async () => cookieJar }))

import { NextRequest } from 'next/server'
import * as route from './route'

const JSON_SAME = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
const post = (headers: Record<string, string> = JSON_SAME) =>
  route.POST(new NextRequest('http://portal/api/auth/logout', { method: 'POST', headers, body: '{}' }))

beforeEach(() => {
  vi.unstubAllEnvs()
  directLogout.mockReset().mockImplementation(async () => new Response(null, { status: 200 }))
  cookieJar.delete.mockReset()
})

test('logout is POST only: a cross-site GET navigation cannot end the session (R65)', () => {
  expect((route as any).GET).toBeUndefined()
})

test.each([
  [{ 'content-type': 'text/plain' }, 415],
  [{ 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' }, 403],
])('cross-site or non-JSON logout is refused: %j', async (headers, status) => {
  expect((await post(headers)).status).toBe(status)
  expect(directLogout).not.toHaveBeenCalled()
})

test.each(['direct', 'delegate'])('%s mode revokes the Kratos session through the auth app (R81)', async (mode) => {
  vi.stubEnv('BACKEND_MODE', mode); vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend')
  expect((await post()).status).toBe(200)
  expect(directLogout).toHaveBeenCalledOnce()
  expect(cookieJar.delete.mock.calls.map((c) => c[0]).sort()).toEqual(['ory_kratos_session', 'sep_access_token'])
})

test('auth app unavailable -> 503, and the browser cookies are still cleared', async () => {
  directLogout.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await post()).status).toBe(503)
  expect(cookieJar.delete).toHaveBeenCalled()
})
