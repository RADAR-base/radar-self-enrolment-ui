// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toQuestionnaireResponse } from './questionnaireResponse.ts'

const START = Date.parse('2026-12-31T10:00:00Z')
const DONE = new Date('2026-12-31T10:02:00Z')

test('times in seconds, answers in order, values numbers or strings', () => {
  const request = toQuestionnaireResponse(
    { name: 'PHQ8', version: '', time: START, answers: { q1: 2, q2: 'often', q3: true, q4: ['a', 'b'], q5: { x: 1 } } },
    'v3',
    DONE,
  )
  assert.deepEqual(request, {
    name: 'PHQ8',
    version: 'v3',
    time: START / 1000,
    timeCompleted: DONE.getTime() / 1000,
    answers: [
      { questionId: 'q1', value: 2, startTime: START / 1000, endTime: DONE.getTime() / 1000 },
      { questionId: 'q2', value: 'often', startTime: START / 1000, endTime: DONE.getTime() / 1000 },
      { questionId: 'q3', value: 1, startTime: START / 1000, endTime: DONE.getTime() / 1000 },
      { questionId: 'q4', value: 'a,b', startTime: START / 1000, endTime: DONE.getTime() / 1000 },
      { questionId: 'q5', value: '{"x":1}', startTime: START / 1000, endTime: DONE.getTime() / 1000 },
    ],
  })
})

test('unanswered questions are left out, and nothing answered is no record', () => {
  const request = toQuestionnaireResponse({ name: 'T', time: START, answers: { a: null, b: '', c: [], d: 0 } }, '', DONE)
  assert.deepEqual(request?.answers.map((a) => a.questionId), ['d'])
  assert.equal(request?.version, '1')
  assert.equal(toQuestionnaireResponse({ name: 'T', time: START, answers: { a: undefined } }, 'v', DONE), null)
})

test('completion is never before the start', () => {
  const request = toQuestionnaireResponse({ name: 'T', time: START, answers: { a: 1 } }, 'v', new Date(START - 5000))
  assert.equal(request?.timeCompleted, request?.time)
})
