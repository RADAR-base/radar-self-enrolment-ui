import { beforeEach, expect, test, vi } from 'vitest'

const { updateRegistrationFlow } = vi.hoisted(() => ({ updateRegistrationFlow: vi.fn() }))
vi.mock('./kratos', () => ({ updateRegistrationFlow }))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], delete: () => {} }) }))

import { NextRequest } from 'next/server'
import { handleOry } from './oryRoutes'

const register = (traits: any) => handleOry('POST', 'registration', new NextRequest('http://auth/api/ory/registration?flow=f1', {
  method: 'POST', body: JSON.stringify({ email: 'a@b.c', password: 'p', csrf_token: 't', traits }),
}))

beforeEach(() => updateRegistrationFlow.mockReset().mockImplementation(async () => new Response('{}')))

test.each([
  { projects: [{ id: 'p1', userId: 'victim' }] }, { projects: [] }, { projects: null }, { userId: 'victim' },
])('registration that sets %j is refused and never reaches Kratos', async (traits) => {
  const res = await register(traits)
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ error: 'Use the study join route to enrol' })
  expect(updateRegistrationFlow).not.toHaveBeenCalled()
})

test('registration without projects still forwards', async () => {
  expect((await register({})).status).toBe(200)
  expect(updateRegistrationFlow).toHaveBeenCalledOnce()
  expect(updateRegistrationFlow.mock.calls[0][1].traits).toEqual({ email: 'a@b.c' })
})

test.each([{ projects: [{ id: 'p1' }] }, { userId: 'victim' }])('registration with top-level %j is refused too (R83)', async (extra) => {
  const res = await handleOry('POST', 'registration', new NextRequest('http://auth/api/ory/registration?flow=f1', {
    method: 'POST', body: JSON.stringify({ email: 'a@b.c', password: 'p', csrf_token: 't', traits: {}, ...extra }),
  }))
  expect(res.status).toBe(400)
  expect(updateRegistrationFlow).not.toHaveBeenCalled()
})

test('there is no GET that wipes CSRF cookies (security M2)', async () => {
  expect((await handleOry('GET', 'clearCsrf', new NextRequest('http://auth/api/ory/clearCsrf'))).status).toBe(404)
})
