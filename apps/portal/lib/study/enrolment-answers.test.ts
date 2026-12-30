// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkEnrolmentAnswers, consentDate } from './enrolment-answers.ts'

const SIGNATURE = 'data:image/png;base64,iVBORw0KGgo='
const NOW = new Date('2026-12-30T23:30:00Z')
const enrolment = {
  eligibility: { items: [{ fieldType: 'yesno' as const, id: 'adult' }, { fieldType: 'yesno' as const, id: 'uk' }] },
  consent: {
    requiredItems: [{ fieldType: 'yesno' as const, id: 'read', label: 'I have read the **information sheet**' }],
    optionalItems: [{ fieldType: 'yesno' as const, id: 'contact', description: 'You may contact me' }],
  },
  version: 'v3',
}
const consent = { read: true, contact: false, first_name: 'Ada', last_name: 'Lovelace', signature: SIGNATURE, date: '1 Jan 1999' }
const answers = (overrides: { eligibility?: object, consent?: object } = {}) => ({
  eligibility: { adult: true, uk: true, ...overrides.eligibility },
  consent: { ...consent, ...overrides.consent },
  additional: { postcode: 'SE1' },
})

test('accepts eligible, consenting participants, dating consent on the server', () => {
  const result = checkEnrolmentAnswers(enrolment, answers(), NOW)
  assert.ok(result.ok)
  const stored = result.consent as Record<string, unknown>
  assert.equal(stored.date, '30 Dec 2026', "the participant's own date is replaced")
  assert.equal(stored.consentedAt, '2026-12-30T23:30:00.000Z')
  assert.equal(stored.contact, false, 'optional statements may be declined')
  assert.equal(stored.version, 'v3')
  assert.deepEqual(result.additional, { postcode: 'SE1' })
  assert.equal('eligibility' in result, false, 'eligibility is not stored')
})

test('consent keeps the wording each item had when signed', () => {
  const result = checkEnrolmentAnswers(enrolment, answers(), NOW)
  assert.ok(result.ok)
  assert.deepEqual(result.consent?.items, [
    { id: 'read', text: 'I have read the information sheet', required: true, answer: true },
    { id: 'contact', text: 'You may contact me', required: false, answer: false },
  ])
})

test('refuses participants who are not eligible', () => {
  for (const eligibility of [{ uk: false }, { uk: undefined }, { uk: 'true' }]) {
    const result = checkEnrolmentAnswers(enrolment, answers({ eligibility }), NOW)
    assert.equal(result.ok, false)
  }
  assert.equal(checkEnrolmentAnswers(enrolment, { consent }, NOW).ok, false)
})

test('refuses incomplete consent', () => {
  for (const c of [{ read: false }, { read: undefined }, { first_name: ' ' }, { last_name: undefined }, { signature: '' }, { signature: 'not an image' }, { signature: 'data:image/png;base64,' + 'A'.repeat(600 * 1024) }]) {
    assert.equal(checkEnrolmentAnswers(enrolment, answers({ consent: c }), NOW).ok, false, JSON.stringify(c).slice(0, 60))
  }
  assert.equal(checkEnrolmentAnswers(enrolment, { eligibility: { adult: true, uk: true } }, NOW).ok, false)
})

test('"read and sign" consent still needs a name and signature', () => {
  const signOnly = { consent: { requiredItems: [] } }
  assert.ok(checkEnrolmentAnswers(signOnly, { consent: { first_name: 'A', last_name: 'B', signature: SIGNATURE } }, NOW).ok)
  assert.equal(checkEnrolmentAnswers(signOnly, { consent: { first_name: 'A', last_name: 'B' } }, NOW).ok, false)
})

test('studies without eligibility or consent accept anyone, and keep no consent', () => {
  const result = checkEnrolmentAnswers({}, { consent: { date: '30 Dec 2026' }, additional: {} }, NOW)
  assert.ok(result.ok)
  assert.equal(result.consent, undefined)
  assert.equal(result.additional, undefined, 'no additional answers, nothing to store')
  assert.ok(checkEnrolmentAnswers(undefined, undefined, NOW).ok)
})

test('consent dates use UTC', () => {
  assert.equal(consentDate(new Date('2026-01-01T00:30:00+01:00')), '31 Dec 2025')
})
