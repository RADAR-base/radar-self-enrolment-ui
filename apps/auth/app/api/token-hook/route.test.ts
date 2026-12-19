import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'

const payload = { session: { extra: { kratos_id: 'k1' } },
  request: { client_id: 'SEP', granted_scopes: ['A'], grant_types: ['authorization_code'] } }
const req = (body: unknown = payload, authorization = 'Bearer secret') =>
  new NextRequest('http://auth/api/token-hook', { method: 'POST', headers: { authorization }, body: JSON.stringify(body) })
const identity = (state: string) => new Response(JSON.stringify({ id: 'k1', state, traits: { email: 'a@b.c' },
  metadata_public: { roles: [], authorities: [], sources: [], mp_login: 'mp1' } }))

let logs: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.stubEnv('TOKEN_HOOK_API_KEY', 'secret')
  vi.stubEnv('KRATOS_ADMIN_URL', 'http://kratos-admin')
  logs = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

test.each([['', 'Bearer secret'], ['secret', 'Bearer wrong!'], ['secret', 'Bearer secre'], ['secret', '']])(
  'key %j / header %j -> 401', async (key, header) => {
    vi.stubEnv('TOKEN_HOOK_API_KEY', key)
    expect((await POST(req(payload, header))).status).toBe(401)
  })

test('active identities get fresh claims, fetched with a deadline', async () => {
  const fetch = vi.fn().mockResolvedValue(identity('active'))
  vi.stubGlobal('fetch', fetch)
  const res = await POST(req())
  expect(res.status).toBe(200)
  expect((await res.json()).session.access_token.user_name).toBe('mp1')
  expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
})

test('a refreshed token keeps the assurance level of the sign-in it came from', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(identity('active')))
  const signedInWithTotp = { ...payload, session: { extra: { kratos_id: 'k1', aal: 'aal2' } } }
  expect((await (await POST(req(signedInWithTotp))).json()).session.access_token.aal).toBe('aal2')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(identity('active')))
  expect((await (await POST(req())).json()).session.access_token.aal).toBeUndefined()
})

test('inactive identities get no token', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(identity('inactive')))
  expect((await POST(req())).status).toBe(403)
})

test.each([
  ['unreachable', () => Promise.reject(new TypeError('fetch failed'))],
  ['timed out', () => Promise.reject(new DOMException('t', 'TimeoutError'))],
  ['answering 500', async () => new Response('{}', { status: 500 })],
])('Kratos %s -> 503 (an outage, not an authentication failure)', async (_, impl) => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(impl))
  const res = await POST(req())
  expect(res.status).toBe(503)
  expect((await res.json()).error.type).toBe('unavailable')
})

test('a key of the right length with a non-ASCII byte is 401, not a 500', async () => {
  const res = await POST(req(payload, 'Bearer secre\u00e9'))
  expect(res.status).toBe(401)
})

test('logs carry ids only, never the payload, email or secret', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":"a@b.c not found"}', { status: 404 })))
  await POST(req())
  await POST(req({ nonsense: 'a@b.c' }))
  await POST(req(payload, 'Bearer a@b.c'))
  const logged = JSON.stringify(logs.mock.calls.map((c: unknown[]) => c.map(String)))
  expect(logged).not.toContain('a@b.c')
  expect(logged).not.toContain('secret')
})
