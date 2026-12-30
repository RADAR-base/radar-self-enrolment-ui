// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isEnrolledIn, isTaskId } from './studyAccess.ts'

test('enrolled only in the studies among their projects', () => {
  const identity = { traits: { projects: [{ id: 'study-a', userId: 'u' }] } }
  assert.equal(isEnrolledIn(identity, 'study-a'), true)
  assert.equal(isEnrolledIn(identity, 'study-b'), false)
  assert.equal(isEnrolledIn({ traits: {} }, 'study-a'), false)
  assert.equal(isEnrolledIn({ traits: { projects: [null, 'study-a'] } }, 'study-a'), false)
  assert.equal(isEnrolledIn(undefined, 'study-a'), false)
})

test('task IDs are protocol names', () => {
  assert.equal(isTaskId('PHQ8_v2.1'), true)
  for (const bad of ['', 'a/b', '../x', 'a b', 'x'.repeat(101)]) assert.equal(isTaskId(bad), false, bad)
})
