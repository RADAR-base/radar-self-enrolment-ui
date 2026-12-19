import { expect, test, vi } from 'vitest'

const { logoutCurrentUser } = vi.hoisted(() => ({ logoutCurrentUser: vi.fn(async () => new Response(null, { status: 200 })) }))
vi.mock('@/lib/logout', () => ({ logoutCurrentUser }))

import { NextRequest } from 'next/server'
import * as route from './route'

const post = (headers: Record<string, string>) =>
  route.POST(new NextRequest('http://auth/api/auth/logout', { method: 'POST', headers, body: '{}' }))

test('POST only, same-origin JSON only (R65)', async () => {
  expect((route as any).GET).toBeUndefined()
  expect((await post({ 'content-type': 'text/plain' })).status).toBe(415)
  expect((await post({ 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' })).status).toBe(403)
  expect(logoutCurrentUser).not.toHaveBeenCalled()
  expect((await post({ 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' })).status).toBe(200)
  expect(logoutCurrentUser).toHaveBeenCalledOnce()
})

test('passes a Hydra logout challenge on', async () => {
  logoutCurrentUser.mockClear()
  await route.POST(new NextRequest('http://auth/api/auth/logout?logout_challenge=c1', {
    method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: '{}',
  }))
  expect(logoutCurrentUser).toHaveBeenCalledWith('c1')
})
