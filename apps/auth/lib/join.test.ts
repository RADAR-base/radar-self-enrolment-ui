import { beforeEach, expect, test, vi } from 'vitest'

const { setStudyStatus } = vi.hoisted(() => {
  process.env.KRATOS_URL = 'http://kratos'
  return { setStudyStatus: vi.fn() }
})
vi.mock('./cookies', () => ({ getCookieString: async () => '', setCookiesFromResponse: async () => {} }))
vi.mock('./studyRecords', () => ({ setStudyStatus }))

import { joinStudy } from './join'

const fetch = vi.fn()
const flow = () => new Response(JSON.stringify({ id: 'f1', ui: { nodes: [{ attributes: { name: 'csrf_token', value: 'c' } }] } }))
const join = (traits: any) => joinStudy('study1', { email: 'a@b.c', password: 'p', traits })
const submitted = () => JSON.parse(fetch.mock.calls[1][1].body).traits

beforeEach(() => {
  fetch.mockReset().mockImplementation(async (url: string) =>
    String(url).includes('/browser') ? flow() : new Response(JSON.stringify({ identity: { id: 'k1' } })))
  vi.stubGlobal('fetch', fetch)
  setStudyStatus.mockReset()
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
  expect(setStudyStatus).not.toHaveBeenCalled()
})
