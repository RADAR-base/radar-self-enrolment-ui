import { beforeEach, expect, test, vi } from 'vitest'

const { joinProject, getProjectStatus } = vi.hoisted(() => ({ joinProject: vi.fn(), getProjectStatus: vi.fn() }))
vi.mock('@/lib/backend', () => ({ joinProject, getProjectStatus }))
vi.mock('@/lib/study/protocol/repository', () => ({
  default: class {
    async getStudyProtocol() {
      return {
        name: 'Study One',
        enrolment: {
          version: '3',
          eligibility: { items: [{ id: 'adult' }] },
          consent: { requiredItems: [{ id: 'data' }], optionalItems: [{ id: 'contact' }] },
          additional: { items: [{ field_name: 'age' }] },
        },
      }
    }
  },
}))

import { NextRequest } from 'next/server'
import { POST } from './route'

const post = (body: any, headers: Record<string, string> = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }) => POST(
  new NextRequest('http://portal/api/study/study1/join', { method: 'POST', headers, body: JSON.stringify(body) }),
  { params: Promise.resolve({ studyId: 'study1' }) },
)
const call = (traits: any) => post({ email: 'a@b.c', password: 'p', traits })
const sent = () => joinProject.mock.calls[0][1].traits

beforeEach(() => {
  joinProject.mockReset().mockImplementation(async () => Response.json({ identity: { id: 'k1' } }))
  getProjectStatus.mockReset().mockImplementation(async () => Response.json({ acceptingEnrolment: true }))
})

test('caller id, name and version are replaced by the server', async () => {
  await call({ id: 'other', name: 'x', version: '0' })
  expect(sent()).toEqual({ id: 'study1', name: 'Study One', version: '3' })
})

test.each([
  [{ email: 'a@b.c', password: 'p', traits: { projects: [{ id: 'p', userId: 'victim' }] } }],
  [{ email: 'a@b.c', password: 'p', traits: { projects: [] } }],
  [{ email: 'a@b.c', password: 'p', traits: { userId: 'victim' } }],
  [{ email: 'a@b.c', password: 'p', traits: {}, projects: [{ id: 'p' }] }],
  [{ email: 'a@b.c', password: 'p', traits: {}, userId: 'victim' }],
])('a body that sets projects or userId is refused with 400 (spec §8, R83): %j', async (body) => {
  const res = await post(body)
  expect(res.status).toBe(400)
  expect(joinProject).not.toHaveBeenCalled()
})

test.each([
  [{ 'content-type': 'text/plain' }, 415],
  [{ 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' }, 403],
  [{ 'content-type': 'application/json', origin: 'https://evil.example' }, 403],
])('cross-site or non-JSON joins are refused (login CSRF, R65): %j', async (headers, status) => {
  expect((await post({ email: 'a@b.c', password: 'p', traits: {} }, headers)).status).toBe(status)
  expect(joinProject).not.toHaveBeenCalled()
})

test('acceptingEnrolment must be true, not merely truthy', async () => {
  getProjectStatus.mockImplementation(async () => Response.json({ acceptingEnrolment: 'false' }))
  expect((await call({})).status).toBe(403)
  expect(joinProject).not.toHaveBeenCalled()
})

test('status lookup unavailable -> 503 (not "No such project"); not found -> 404', async () => {
  getProjectStatus.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await call({})).status).toBe(503)
  getProjectStatus.mockImplementation(async () => new Response(null, { status: 404 }))
  expect((await call({})).status).toBe(404)
})

test('auth app unavailable -> 503', async () => {
  joinProject.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await call({})).status).toBe(503)
})

test('only protocol-declared answers are sent', async () => {
  await call({
    eligibility: { adult: true, evil: 1 },
    consent: { data: true, contact: false, signature: 'data:img', first_name: 'A', last_name: 'B', date: '1 Jan 2026', evil: 1 },
    additional: { age: 30, role: 'admin' },
    admin: true,
  })
  expect(sent()).toEqual({
    eligibility: { adult: true },
    consent: { data: true, contact: false, signature: 'data:img', first_name: 'A', last_name: 'B', date: '1 Jan 2026' },
    additional: { age: 30 },
    id: 'study1', name: 'Study One', version: '3',
  })
})

test('a closed study is refused before the auth app', async () => {
  getProjectStatus.mockImplementation(async () => Response.json({ acceptingEnrolment: false }))
  expect((await call({})).status).toBe(403)
  expect(joinProject).not.toHaveBeenCalled()
})
