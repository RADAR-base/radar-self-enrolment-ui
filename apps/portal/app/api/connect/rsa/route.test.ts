import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const { getSession, makeRestSourceUser, getRestSourceAuthLink, mode } = vi.hoisted(() => ({
  getSession: vi.fn(), makeRestSourceUser: vi.fn(), getRestSourceAuthLink: vi.fn(), mode: { delegate: false },
}))
vi.mock('@/lib/backend', () => ({ getSession }))
vi.mock('@/lib/mode', () => ({ isDelegateMode: () => mode.delegate }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => ({ value: 'tok' }) }) }))
vi.mock('@/lib/connect/rsa/authorizer', () => ({ makeRestSourceUser, getRestSourceAuthLink, RSA_UNAVAILABLE: Symbol.for('rsa-unavailable') }))

import { NextRequest } from 'next/server'
import { GET } from './route'

// Session summary as the auth app now builds it: projects and userId from MP's metadata_public.
const summary = (projects: string[], userId: string | undefined = 'mp1') =>
  Response.json({ userId, projects: projects.map((id) => ({ id, name: id, userId })) })
const req = (qs = '') => new NextRequest('http://portal/api/connect/rsa?device=Oura' + qs)

beforeEach(() => {
  mode.delegate = false
  getSession.mockReset().mockImplementation(async () => summary(['study1']))
  makeRestSourceUser.mockReset().mockResolvedValue('rsa1')
  getRestSourceAuthLink.mockReset().mockResolvedValue('http://rsa/link')
})
afterEach(() => vi.unstubAllGlobals())

test('participant id and project come from the session summary', async () => {
  expect((await GET(req())).status).toBe(307)
  expect(makeRestSourceUser).toHaveBeenCalledWith('tok', 'mp1', 'study1', 'Oura')
})

test('a study the participant is not in is refused', async () => {
  expect((await GET(req('&study=victim-study'))).status).toBe(403)
  expect(makeRestSourceUser).not.toHaveBeenCalled()
})

test('no participant id (not linked by MP) is refused', async () => {
  getSession.mockImplementation(async () => summary([], undefined))
  expect((await GET(req())).status).toBe(403)
})

test('a participant in two studies connects the one named by ?study=, and must name one', async () => {
  getSession.mockImplementation(async () => summary(['study1', 'study2']))
  await GET(req('&study=study2'))
  expect(makeRestSourceUser).toHaveBeenCalledWith('tok', 'mp1', 'study2', 'Oura')
  makeRestSourceUser.mockClear()
  expect((await GET(req())).status).toBe(400)
  expect(makeRestSourceUser).not.toHaveBeenCalled()
})

test.each(['/\t/evil.example', '/\n/evil.example', '/%09/evil.example', '/.//evil.example', '/a/..//evil.example',
  '/%2e//evil.example', '/..//evil.example', '//evil.example', 'https://evil.example', '/\\evil.example'])(
  'redirect_uri %j falls back to the portal', async (bad) => {
    await GET(req('&redirect_uri=' + encodeURIComponent(bad)))
    expect(getRestSourceAuthLink.mock.calls[0][2]).toBe('/study1/portal/connect?success=Oura')
  })

test('a same-origin redirect_uri is kept', async () => {
  await GET(req('&redirect_uri=' + encodeURIComponent('/study1/portal/connect?x=1')))
  expect(getRestSourceAuthLink.mock.calls[0][2]).toBe('/study1/portal/connect?x=1')
})

test('auth app unavailable is 503', async () => {
  getSession.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await GET(req())).status).toBe(503)
})

test('delegate mode: /sources is not in project 1 (R55): 503 not_available, nothing fetched', async () => {
  mode.delegate = true
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const res = await GET(req())
  expect(res.status).toBe(503)
  expect((await res.json()).error.type).toBe('not_available')
  expect(fetch).not.toHaveBeenCalled()
})

test.each(['user', 'link'])('rest-source-auth unavailable (%s step) is 503, not 500 (R80)', async (step) => {
  if (step === 'user') makeRestSourceUser.mockResolvedValue(Symbol.for('rsa-unavailable'))
  else getRestSourceAuthLink.mockResolvedValue(Symbol.for('rsa-unavailable'))
  expect((await GET(req())).status).toBe(503)
})
