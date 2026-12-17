import { beforeEach, describe, expect, test, vi } from 'vitest'

const { recordEnrolment } = vi.hoisted(() => {
  process.env.KRATOS_URL = 'http://kratos'
  process.env.KRATOS_ADMIN_URL = 'http://kratos-admin/admin'
  return { recordEnrolment: vi.fn() }
})
vi.mock('./cookies', () => ({ getCookieString: async () => '', setCookiesFromResponse: async () => {} }))
vi.mock('./studyRecords', () => ({ recordEnrolment }))

import { joinStudy } from './join'

const fetch = vi.fn()
const flow = () => new Response(JSON.stringify({ id: 'f1', ui: { nodes: [{ attributes: { name: 'csrf_token', value: 'c' } }] } }))
const join = (traits: any) => joinStudy('study1', { email: 'a@b.c', password: 'p', traits })
const submitCall = () => fetch.mock.calls.find((c) => String(c[0]).includes('/self-service/registration?'))!
const submitted = () => JSON.parse(submitCall()[1].body).traits

beforeEach(() => {
  vi.unstubAllEnvs()
  vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', 'true') // the other tests are not about the gate
  fetch.mockReset().mockImplementation(async (url: string) =>
    String(url).includes('/browser') ? flow() : new Response(JSON.stringify({ identity: { id: 'k1' } })))
  vi.stubGlobal('fetch', fetch)
  recordEnrolment.mockReset()
})

test.each([{ id: 'study1', userId: 'victim' }, { id: 'study1', projects: [{ id: 'x', userId: 'victim' }] }])(
  'portal traits that set userId or projects are refused before Kratos: %j', async (traits) => {
    expect((await join(traits)).status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
  })

test('the study entry is built from server values: id from the path, a fresh userId', async () => {
  expect((await join({ id: 'other', name: 'Study One', version: '3', consent: { data: true } })).status).toBe(200)
  const t = submitted()
  expect(Object.keys(t).sort()).toEqual(['email', 'projects'])
  expect(t.projects).toHaveLength(1)
  expect(t.projects[0]).toMatchObject({ id: 'study1', name: 'Study One', version: '3', consent: { data: true } })
  expect(t.projects[0].userId).toMatch(/^[0-9a-f-]{36}$/)
  expect(fetch.mock.calls.every((c) => c[1].signal instanceof AbortSignal)).toBe(true)
})

test('Kratos unreachable -> 503, no enrolment recorded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fetch.mockRejectedValue(new TypeError('fetch failed'))
  expect((await join({ id: 'study1' })).status).toBe(503)
  expect(recordEnrolment).not.toHaveBeenCalled()
})

test('the signed consent is recorded in metadata_admin, where the participant cannot edit it (security M8)', async () => {
  await join({ id: 'study1', consent: { data: true, signature: 'sig' } })
  expect(recordEnrolment).toHaveBeenCalledWith('k1', 'study1', { data: true, signature: 'sig' })
})

describe('enrolment gate (R82): the internal join refuses what the public join refuses', () => {
  const status = (body: any, code = 200) => fetch.mockImplementation(async (url: string) =>
    String(url).startsWith('http://backend') ? Response.json(body, { status: code })
      : String(url).includes('/browser') ? flow() : Response.json({ identity: { id: 'k1' } }))
  beforeEach(() => vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend'))

  test.each([[{ acceptingEnrolment: false }, 200, 403], [{ acceptingEnrolment: 'false' }, 200, 403], [{}, 404, 404], [{}, 503, 503], [{}, 500, 503]])(
    'status %j (HTTP %i) -> %i, Kratos never called', async (body, code, expected) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      status(body, code)
      expect((await join({ id: 'study1' })).status).toBe(expected)
      expect(fetch.mock.calls.some((c) => String(c[0]).startsWith('http://kratos/'))).toBe(false)
    })

  test('an open study is joined; the status URL stays on /projects/<id>/status', async () => {
    status({ acceptingEnrolment: true })
    expect((await join({ id: 'study1' })).status).toBe(200)
    expect(String(fetch.mock.calls[0][0])).toBe('http://backend/projects/study1/status')
    expect((await joinStudy('..', { email: 'a@b.c', password: 'p', traits: { id: '..' } })).status).toBe(404)
  })
})

describe('enrolment gate without PLATFORM_BACKEND_URL fails closed', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', undefined as any)
  })

  test.each([undefined, '', 'TRUE', '1', 'yes'])('ALLOW_ENROLMENT_WITHOUT_STATUS=%j -> 503, Kratos never called', async (v) => {
    if (v !== undefined) vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', v)
    expect((await join({ id: 'study1' })).status).toBe(503)
    expect(fetch).not.toHaveBeenCalled()
  })

  test('only the exact value true opens it', async () => {
    vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', 'true')
    expect((await join({ id: 'study1' })).status).toBe(200)
  })

  test('with PLATFORM_BACKEND_URL set the variable is ignored', async () => {
    vi.stubEnv('PLATFORM_BACKEND_URL', 'http://backend')
    vi.stubEnv('ALLOW_ENROLMENT_WITHOUT_STATUS', 'true')
    fetch.mockImplementation(async () => Response.json({ acceptingEnrolment: false }))
    expect((await join({ id: 'study1' })).status).toBe(403)
  })
})

describe('MP outage during registration (R79): 503 and no orphan identity', () => {
  const identities: any[] = []
  const deleted: string[] = []
  beforeEach(() => {
    identities.length = 0; deleted.length = 0
    vi.spyOn(console, 'error').mockImplementation(() => {})
    fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      if (u.includes('/browser')) return flow()
      if (u.includes('/self-service/registration?')) {
        // Kratos persists the identity, then the after-registration web hook (MP) fails.
        identities.push({ id: 'k-new', traits: { email: 'a@b.c', projects: JSON.parse(String(init.body)).traits.projects } })
        return Response.json({ error: { message: 'web hook failed' } }, { status: 500 })
      }
      if (u.startsWith('http://kratos-admin/admin/identities?')) return Response.json(identities)
      if (init.method === 'DELETE') { deleted.push(u.split('/').pop()!); return new Response(null, { status: 204 }) }
      return new Response(null, { status: 404 })
    })
  })

  test('the identity this join created is deleted and the answer is 503', async () => {
    const res = await join({ id: 'study1' })
    expect(res.status).toBe(503)
    expect(deleted).toEqual(['k-new'])
    expect(recordEnrolment).not.toHaveBeenCalled()
  })

  test("someone else's identity with the same email is never deleted", async () => {
    fetch.mockImplementation(async (url: string, init: RequestInit = {}) => {
      const u = String(url)
      if (u.includes('/browser')) return flow()
      if (u.includes('/self-service/registration?')) return new Response(null, { status: 502 })
      if (u.includes('/identities?')) return Response.json([{ id: 'k-old', traits: { email: 'a@b.c', projects: [{ id: 'study1', userId: 'someone-else' }] } }])
      if (init.method === 'DELETE') { deleted.push(u); return new Response(null, { status: 204 }) }
      return new Response(null, { status: 404 })
    })
    expect((await join({ id: 'study1' })).status).toBe(503)
    expect(deleted).toEqual([])
  })

  test('the lookup goes by credentials identifier, encoded', async () => {
    await joinStudy('study1', { email: 'a+b@c.d', password: 'p', traits: { id: 'study1' } })
    const lookup = fetch.mock.calls.map((c) => String(c[0])).find((u) => u.includes('/identities?'))!
    expect(new URL(lookup).searchParams.get('credentials_identifier')).toBe('a+b@c.d')
  })
})
