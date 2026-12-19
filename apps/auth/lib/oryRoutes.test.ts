import { beforeEach, expect, test, vi } from 'vitest'

const kratos = vi.hoisted(() => ({
  updateRegistrationFlow: vi.fn(), createLoginFlow: vi.fn(), submitLoginFlow: vi.fn(), completeSettingsFlow: vi.fn(),
}))
const { updateRegistrationFlow } = kratos
vi.mock('./kratos', () => kratos)
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], delete: () => {} }) }))

import { NextRequest } from 'next/server'
import { handleOry } from './oryRoutes'

const register = (traits: any) => handleOry('POST', 'registration', new NextRequest('http://auth/api/ory/registration?flow=f1', {
  method: 'POST', body: JSON.stringify({ email: 'a@b.c', password: 'p', csrf_token: 't', traits }),
}))

beforeEach(() => Object.values(kratos).forEach((fn) => fn.mockReset().mockImplementation(async () => new Response('{}'))))

const get = (path: string) => handleOry('GET', path.split('?')[0], new NextRequest(`http://auth/api/ory/${path}`))
const post = (path: string, body: unknown) => handleOry('POST', path, new NextRequest(`http://auth/api/ory/${path}?flow=f1`, {
  method: 'POST', body: JSON.stringify(body),
}))

test('a login flow can ask for the second factor, and for nothing else', async () => {
  await get('login/browser?aal=aal2')
  expect(kratos.createLoginFlow).toHaveBeenLastCalledWith({ login_challenge: undefined, aal: 'aal2' })
  await get('login/browser?aal=aal3')
  expect(kratos.createLoginFlow).toHaveBeenLastCalledWith({ login_challenge: undefined, aal: undefined })
})

test('a code from an authenticator app signs in with the totp method', async () => {
  await post('login', { totp_code: '123456', csrf_token: 't' })
  expect(kratos.submitLoginFlow).toHaveBeenCalledWith('f1', { method: 'totp', totp_code: '123456', csrf_token: 't' })
  await post('login', { email: 'a@b.c', password: 'p', csrf_token: 't' })
  expect(kratos.submitLoginFlow).toHaveBeenLastCalledWith('f1', { method: 'password', identifier: 'a@b.c', password: 'p', csrf_token: 't' })
})

test('settings set up or remove an authenticator app, or change the password', async () => {
  await post('settings', { totp_code: '123456', csrf_token: 't' })
  expect(kratos.completeSettingsFlow).toHaveBeenLastCalledWith('f1', { method: 'totp', totp_code: '123456', csrf_token: 't' })
  await post('settings', { totp_unlink: true, csrf_token: 't' })
  expect(kratos.completeSettingsFlow).toHaveBeenLastCalledWith('f1', { method: 'totp', totp_unlink: true, csrf_token: 't' })
  await post('settings', { password: 'p', csrf_token: 't' })
  expect(kratos.completeSettingsFlow).toHaveBeenLastCalledWith('f1', { method: 'password', password: 'p', csrf_token: 't' })
})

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
