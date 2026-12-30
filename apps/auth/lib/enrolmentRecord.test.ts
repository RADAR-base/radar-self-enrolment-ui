// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newStudyRecord, projectTraits } from './enrolmentRecord.ts'

test('traits only say which study, even if more is sent', () => {
  const traits = { id: 'other', name: 'Study A', version: 'v2', consent: { read: true }, eligibility: { adult: true } }
  assert.deepEqual(projectTraits('study-a', 'u-1', traits), { id: 'study-a', userId: 'u-1', name: 'Study A', version: 'v2' })
  assert.deepEqual(projectTraits('study-a', 'u-1', null), { id: 'study-a', userId: 'u-1' })
})

test('consent and additional answers go to the study record', () => {
  assert.deepEqual(newStudyRecord({ consent: { read: true }, additional: { postcode: 'SE1' } }), {
    status: 'enrolled', consent: { read: true }, additional: { postcode: 'SE1' },
  })
  assert.deepEqual(newStudyRecord({ consent: 'yes', additional: [] }), { status: 'enrolled' })
})
