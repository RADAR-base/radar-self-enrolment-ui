// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { asksForConsent } from './consent.ts'

test('a consent section means the study asks for consent', () => {
  assert.equal(asksForConsent({ consent: { requiredItems: [{ fieldType: 'yesno', id: 'a' }] } }), true)
  // "Read this and sign", with nothing to tick
  assert.equal(asksForConsent({ consent: { requiredItems: [] } }), true)
  assert.equal(asksForConsent({ consent: { optionalItems: [] } as any }), true)
})

test('no consent section, no consent', () => {
  assert.equal(asksForConsent(undefined), false)
  assert.equal(asksForConsent({} as any), false)
  assert.equal(asksForConsent({ consent: null } as any), false)
  assert.equal(asksForConsent({ consent: { title: 'Consent' } } as any), false)
})
