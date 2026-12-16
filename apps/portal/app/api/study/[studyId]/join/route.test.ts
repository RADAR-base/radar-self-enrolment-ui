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

const call = (traits: any) => POST(
  new NextRequest('http://portal/api/study/study1/join', { method: 'POST', body: JSON.stringify({ email: 'a@b.c', password: 'p', traits }) }),
  { params: Promise.resolve({ studyId: 'study1' }) },
)
const sent = () => joinProject.mock.calls[0][1].traits

beforeEach(() => {
  joinProject.mockReset().mockImplementation(async () => Response.json({ identity: { id: 'k1' } }))
  getProjectStatus.mockReset().mockImplementation(async () => Response.json({ acceptingEnrolment: true }))
})

test('caller id, userId, name, version and projects never reach the auth app', async () => {
  await call({ id: 'other', userId: 'victim', name: 'x', version: '0', projects: [{ id: 'p', userId: 'victim' }] })
  expect(sent()).toEqual({ id: 'study1', name: 'Study One', version: '3' })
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
