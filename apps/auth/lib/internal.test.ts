import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const { whoAmI } = vi.hoisted(() => ({ whoAmI: vi.fn() }))
vi.mock('./kratos', () => ({ whoAmI }))

import { NextRequest } from 'next/server'
import { internal, rejectUnlessInternal, sessionIdentity, sessionSummary } from './internal'

const req = (key?: string) =>
  new NextRequest('http://auth/api/internal/session', { headers: key === undefined ? {} : { 'x-internal-api-key': key } })

describe('INTERNAL_API_KEY', () => {
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks() })

  test.each([undefined, ''])('key not configured (%j) -> 503', (configured) => {
    vi.stubEnv('INTERNAL_API_KEY', configured as any)
    expect(rejectUnlessInternal(req('anything'))?.status).toBe(503)
    expect(rejectUnlessInternal(req(''))?.status).toBe(503)
  })

  test.each([undefined, '', 'secret-key-1', 'secret-key-12', 'secret-key', 'SECRET-KEY-123'])('wrong key %j -> 401', (given) => {
    vi.stubEnv('INTERNAL_API_KEY', 'secret-key-123')
    expect(rejectUnlessInternal(req(given))?.status).toBe(401)
  })

  test('right key passes, and the handler never sees a wrong one', async () => {
    vi.stubEnv('INTERNAL_API_KEY', 'secret-key-123')
    expect(rejectUnlessInternal(req('secret-key-123'))).toBeNull()
    const handler = vi.fn(async () => new Response('ok'))
    expect((await internal(handler)(req('nope'), {})).status).toBe(401)
    expect(handler).not.toHaveBeenCalled()
  })

  test('a key of the right length with a non-ASCII byte is 401, not a thrown RangeError', () => {
    vi.stubEnv('INTERNAL_API_KEY', 'secret-key-123')
    expect(rejectUnlessInternal(req('secret-key-12\u00e9'))?.status).toBe(401)
  })

  test.each([
    ['x-real-ip', '203.0.113.7'], ['forwarded', 'for=203.0.113.7'], ['x-forwarded-prefix', '/study/auth'],
    ['x-original-uri', '/study/auth/api/internal/session'], ['x-envoy-external-address', '203.0.113.7'], ['via', '1.1 google'],
    ['x-forwarded-server', 'traefik'], ['x-scheme', 'https'],
  ])('a request that came through a reverse proxy (%s) is 404 even with the right key', (header, value) => {
    vi.stubEnv('INTERNAL_API_KEY', 'secret-key-123')
    const r = new NextRequest('http://auth/api/internal/session', { headers: { 'x-internal-api-key': 'secret-key-123', [header]: value } })
    expect(rejectUnlessInternal(r)?.status).toBe(404)
  })

  test("Next's own x-forwarded-{host,port,proto,for} do not count as a proxy", () => {
    vi.stubEnv('INTERNAL_API_KEY', 'secret-key-123')
    const r = new NextRequest('http://auth/api/internal/session', { headers: { 'x-internal-api-key': 'secret-key-123',
      'x-forwarded-host': 'auth:3000', 'x-forwarded-port': '3000', 'x-forwarded-proto': 'http', 'x-forwarded-for': '10.0.0.5' } })
    expect(rejectUnlessInternal(r)).toBeNull()
  })

  test('a handler that throws (e.g. Kratos admin down) fails closed with 503', async () => {
    vi.stubEnv('INTERNAL_API_KEY', 'k')
    const res = await internal(async () => { throw new Error('Failed to read identity k1: 503') })(req('k'), {})
    expect(res.status).toBe(503)
  })
})

describe('sessionIdentity', () => {
  test('no session -> 403, Kratos unavailable -> 503', async () => {
    whoAmI.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    expect(((await sessionIdentity()) as Response).status).toBe(403)
    whoAmI.mockResolvedValueOnce(new Response('{}', { status: 503 }))
    expect(((await sessionIdentity()) as Response).status).toBe(503)
  })

  test('Kratos 500 or an unreadable body -> 503, never "No user session"', async () => {
    whoAmI.mockResolvedValueOnce(new Response('{}', { status: 500 }))
    expect(((await sessionIdentity()) as Response).status).toBe(503)
    whoAmI.mockResolvedValueOnce(new Response('not json', { status: 200 }))
    expect(((await sessionIdentity()) as Response).status).toBe(503)
    whoAmI.mockRejectedValueOnce(new Error('boom'))
    expect(((await sessionIdentity()) as Response).status).toBe(503)
  })
})

describe('sessionSummary', () => {
  const participant = {
    id: 'k1', schema_id: 'subject',
    traits: { email: 'a@b.c', projects: [{ id: 'study1', name: 'Study One', userId: 'attacker' }, { id: 'victim', name: 'V', userId: 'victim' }] },
    metadata_public: { mp_login: 'mp1', roles: ['study1:ROLE_PARTICIPANT', 'study2:ROLE_PARTICIPANT'] },
  }

  test('participant userId is mp_login and projects come from MP roles', () => {
    const s = sessionSummary(participant)
    expect(s.userId).toBe('mp1')
    expect(s.projects).toEqual([
      { id: 'study1', name: 'Study One', userId: 'mp1' },
      { id: 'study2', name: 'study2', userId: 'mp1' },
    ])
  })

  test('participant without mp_login has no userId and no projects', () => {
    const s = sessionSummary({ ...participant, metadata_public: { roles: ['study1:ROLE_PARTICIPANT'] } })
    expect(s.userId).toBeUndefined()
    expect(s.projects).toEqual([])
  })

  test('researcher userId is the identity id', () => {
    expect(sessionSummary({ id: 'k2', schema_id: 'researcher', traits: { email: 'r@b.c' } }).userId).toBe('k2')
  })
})
