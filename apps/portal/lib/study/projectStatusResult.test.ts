// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projectStatusResult } from './projectStatusResult.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

test('a study accepting enrolment, or not', async () => {
  const open = { projectName: 's', acceptingEnrolment: true, tags: [] }
  assert.deepEqual(await projectStatusResult(json(open)), { status: 'found', data: open })
  const closed = await projectStatusResult(json({ ...open, acceptingEnrolment: false }))
  assert.equal(closed.status === 'found' && closed.data.acceptingEnrolment, false)
})

test('only a 404 means the study does not exist', async () => {
  assert.deepEqual(await projectStatusResult(json({ error: 'Project not found' }, 404)), { status: 'not_found' })
})

test('an outage or a bad answer is not "no such study"', async () => {
  for (const response of [null, json({}, 502), json({}, 503), new Response('<html>', { status: 200 }), json({ projectName: 's' })]) {
    assert.deepEqual(await projectStatusResult(response), { status: 'unavailable' })
  }
})
