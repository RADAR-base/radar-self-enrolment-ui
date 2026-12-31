// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildClaims, ClaimsError } from './claims.ts'
import { consentSession, grantableScopes, oauthSubject } from './consentRules.ts'

const participant = {
  id: 'kratos-1',
  schema_id: 'subject',
  state: 'active',
  traits: { email: 'p@example.org', projects: [{ userId: 'edited-by-participant' }] },
  metadata_public: { roles: ['s:ROLE_PARTICIPANT'], authorities: ['ROLE_PARTICIPANT'], sources: [], mp_login: 'mp-login-1' },
}

test("a participant's subject is their Management Portal login, never their editable traits", () => {
  assert.equal(oauthSubject(participant), 'mp-login-1')
  assert.equal(oauthSubject({ ...participant, metadata_public: undefined }), undefined)
  assert.equal(oauthSubject({ ...participant, metadata_public: { mp_login: '' } }), undefined)
})

test('researchers and admins are their Kratos ID', () => {
  assert.equal(oauthSubject({ ...participant, schema_id: 'researcher' }), 'kratos-1')
  assert.equal(oauthSubject(undefined), undefined)
})

test('only scopes the client asked for are granted', () => {
  assert.deepEqual(grantableScopes(['SUBJECT.READ', 'PROJECT.READ'], ['SUBJECT.READ', 'MEASUREMENT.DELETE', 'SUBJECT.READ']), ['SUBJECT.READ'])
  assert.deepEqual(grantableScopes(undefined, ['SUBJECT.READ']), [])
  assert.deepEqual(grantableScopes(['SUBJECT.READ'], 'SUBJECT.READ'), [])
})

test('consent only records the Kratos identity; the token hook builds the claims', () => {
  const session = consentSession(participant, () => buildClaims(participant, { scopes: ['SUBJECT.READ'] }))
  assert.deepEqual(session, { access_token: { kratos_id: 'kratos-1' }, id_token: {} })
})

test('consent refuses accounts the token hook would refuse', () => {
  for (const identity of [{ ...participant, state: 'inactive' }, { ...participant, metadata_public: undefined }]) {
    assert.throws(() => consentSession(identity, () => buildClaims(identity, { scopes: [] })), ClaimsError)
  }
})
