// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taskAnswers, taskCompletedAt } from './completion.ts'

test('completion time from a full response or a completion marker', () => {
  assert.equal(taskCompletedAt({ time: 1798675200000, answers: {} })?.toISOString(), '2026-12-31T00:00:00.000Z')
  assert.equal(taskCompletedAt({ completedAt: '2026-12-31T00:00:00Z' })?.toISOString(), '2026-12-31T00:00:00.000Z')
  assert.equal(taskCompletedAt({ completedAt: 'not a date' }), undefined)
  assert.equal(taskCompletedAt(null), undefined)
})

test('answers only from a full response', () => {
  assert.deepEqual(taskAnswers({ time: 1, answers: { q1: 2 } }), { q1: 2 })
  assert.equal(taskAnswers({ completedAt: '2026-12-31T00:00:00Z' }), undefined)
  assert.equal(taskAnswers(undefined), undefined)
})
