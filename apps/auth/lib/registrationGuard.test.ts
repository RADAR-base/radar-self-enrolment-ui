// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkRegistration, signRegistration, TRANSIENT_FIELD } from './registrationGuard.ts'

const SECRET = 'hook-secret'
const NOW = new Date('2026-12-31T12:00:00Z')
const registration = { studyId: 'study-a', userId: 'u-1', email: 'Ada@Example.org' }
const identity = (traits: object = {}) => ({
  schema_id: 'subject',
  traits: { email: 'ada@example.org ', projects: [{ id: 'study-a', userId: 'u-1', name: 'A' }], ...traits },
})
const body = (token: unknown, id: object = identity()) => ({ identity: id, payload: { [TRANSIENT_FIELD]: token } })
const signed = signRegistration(registration, SECRET, NOW)

test('a registration signed by the auth app for these details passes', () => {
  assert.deepEqual(checkRegistration(body(signed), SECRET, NOW), { ok: true })
})

test('registrations without a valid signature are refused', () => {
  for (const [what, b] of [
    ['no payload', { identity: identity() }],
    ['no signature', body(undefined)],
    ['other secret', body(signRegistration(registration, 'other', NOW))],
    ['tampered', body(signed.replace(/^./, (c) => (c === 'e' ? 'f' : 'e')))],
    ['malformed', body('abc')],
  ] as const) {
    assert.equal(checkRegistration(b, SECRET, NOW).ok, false, what)
  }
})

test('a signature only covers the registration it was made for', () => {
  for (const [what, id] of [
    ['other email', identity({ email: 'eve@example.org' })],
    ['other study', identity({ projects: [{ id: 'study-b', userId: 'u-1' }] })],
    ['other user ID', identity({ projects: [{ id: 'study-a', userId: 'u-2' }] })],
    ['extra study', identity({ projects: [{ id: 'study-a', userId: 'u-1' }, { id: 'study-b', userId: 'u-1' }] })],
    ['researcher', { ...identity(), schema_id: 'researcher' }],
  ] as const) {
    assert.equal(checkRegistration(body(signed, id), SECRET, NOW).ok, false, what)
  }
})

test('signatures expire', () => {
  const later = new Date(NOW.getTime() + 6 * 60 * 1000)
  assert.deepEqual(checkRegistration(body(signed), SECRET, later), { ok: false, reason: 'signature expired' })
})

test('nothing passes without a signing key', () => {
  assert.equal(checkRegistration(body(signRegistration(registration, '', NOW)), '', NOW).ok, false)
})
