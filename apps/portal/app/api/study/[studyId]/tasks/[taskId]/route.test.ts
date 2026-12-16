import { beforeEach, expect, test, vi } from 'vitest'

const { getSession, getStudyTask, submitStudyTask } = vi.hoisted(() => ({ getSession: vi.fn(), getStudyTask: vi.fn(), submitStudyTask: vi.fn() }))
vi.mock('@/lib/backend', () => ({ getSession, getStudyTask, submitStudyTask }))
vi.mock('@/lib/study/protocol/repository', () => ({
  default: class { async getStudyProtocol() { return { protocols: [{ id: 'connect', metadata: { type: 'inbuilt' } }] } } },
}))

import { NextRequest } from 'next/server'
import { POST, PUT } from './route'

const JSON_SAME = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
const call = (handler: typeof POST, headers: Record<string, string> = JSON_SAME) => handler(
  new NextRequest('http://portal/api/study/paprka/tasks/connect', { method: 'POST', headers, body: JSON.stringify({ fitbit: true }) }),
  { params: Promise.resolve({ studyId: 'paprka', taskId: 'connect' }) },
) as Promise<Response>

beforeEach(() => {
  getSession.mockReset().mockImplementation(async () => Response.json({ userId: 'mp1' }))
  getStudyTask.mockReset().mockImplementation(async () => Response.json({ answers: {} }))
  submitStudyTask.mockReset().mockImplementation(async () => new Response(null, { status: 204 }))
})

test.each([POST, PUT])('a same-origin JSON save is stored', async (handler) => {
  expect((await call(handler)).status).toBe(200)
  expect(submitStudyTask).toHaveBeenCalledOnce()
})

test.each([
  [{ 'content-type': 'text/plain' }, 415],
  [{ 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' }, 403],
])('cross-site or non-JSON saves are refused (R65): %j', async (headers, status) => {
  expect((await call(POST, headers)).status).toBe(status)
  expect((await call(PUT, headers)).status).toBe(status)
  expect(submitStudyTask).not.toHaveBeenCalled()
})

test('auth app unavailable while saving -> 503, not 500', async () => {
  submitStudyTask.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await call(POST)).status).toBe(503)
})

test('PUT merges onto the stored answers; if those cannot be read it is 503, never an overwrite', async () => {
  getStudyTask.mockImplementation(async () => new Response(null, { status: 503 }))
  expect((await call(PUT)).status).toBe(503)
  expect(submitStudyTask).not.toHaveBeenCalled()
})
