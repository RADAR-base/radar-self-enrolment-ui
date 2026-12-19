import { beforeEach, expect, test, vi } from 'vitest'

const { createLogoutFlow, updateLogoutFlow, jar } = vi.hoisted(() => {
  process.env.HYDRA_ADMIN_URL = 'http://hydra-admin'
  return {
    createLogoutFlow: vi.fn(),
    updateLogoutFlow: vi.fn(),
    jar: { delete: vi.fn(), getAll: vi.fn(() => []) },
  }
})
vi.mock('./kratos', () => ({ createLogoutFlow, updateLogoutFlow }))
vi.mock('next/headers', () => ({ cookies: async () => jar }))

import { logoutCurrentUser } from './logout'

const hydra = vi.fn()

beforeEach(() => {
  createLogoutFlow.mockReset().mockResolvedValue(new Response('{"logout_token":"t"}'))
  updateLogoutFlow.mockReset().mockResolvedValue(new Response(null, { status: 204 }))
  hydra.mockReset().mockResolvedValue(new Response('{"redirect_to":"http://app/after"}'))
  vi.stubGlobal('fetch', hydra)
})

test('without a logout challenge only the Kratos session ends', async () => {
  const res = await logoutCurrentUser()
  expect(res.status).toBe(200)
  expect(updateLogoutFlow).toHaveBeenCalledWith('t')
  expect(hydra).not.toHaveBeenCalled()
})

test('a logout challenge is accepted at Hydra and its redirect returned', async () => {
  const res = await logoutCurrentUser('c&1')
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ redirect_to: 'http://app/after' })
  const [url, init] = hydra.mock.calls[0]
  expect(String(url)).toBe('http://hydra-admin/oauth2/auth/requests/logout/accept?logout_challenge=c%261')
  expect(init.method).toBe('PUT')
})

test('a logout challenge is still accepted when there was no Kratos session', async () => {
  createLogoutFlow.mockResolvedValue(new Response(null, { status: 401 }))
  const res = await logoutCurrentUser('c1')
  expect(await res.json()).toEqual({ redirect_to: 'http://app/after' })
})

test('a refused logout challenge is reported, not swallowed', async () => {
  hydra.mockResolvedValue(new Response('{}', { status: 404 }))
  expect((await logoutCurrentUser('c1')).status).toBe(404)
})
