// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { delegateAuthLink, restSourceAuthPage } from './authLink.ts'

const FRONTEND = 'https://radar.example.org/rest-sources/authorizer/'
const RETURN = '/study/s1/portal/connect?success=FitBit'

test("the authorizer's sign-in page carries the registration and where to come back to", () => {
  const url = new URL(restSourceAuthPage(FRONTEND, 'tok', 's&c', RETURN))
  assert.equal(url.origin + url.pathname, 'https://radar.example.org/rest-sources/authorizer/users:auth')
  assert.equal(url.searchParams.get('token'), 'tok')
  assert.equal(url.searchParams.get('secret'), 's&c')
  assert.equal(url.searchParams.get('redirect'), 'true')
  assert.equal(url.searchParams.get('return_to'), RETURN)
})

test('a registration from platform-backend returns to the portal when it can', () => {
  const registration = { token: 'tok', secret: 'sec', authEndpointUrl: 'https://www.fitbit.com/oauth2/authorize?x=1' }
  assert.match(delegateAuthLink(registration, FRONTEND, RETURN)!, /users:auth\?.*return_to=/)
})

test("otherwise the provider's sign-in page, and never a non-https link", () => {
  const provider = 'https://www.fitbit.com/oauth2/authorize?x=1'
  assert.equal(delegateAuthLink({ authEndpointUrl: provider }, FRONTEND, RETURN), provider)
  assert.equal(delegateAuthLink({ token: 'tok', secret: 'sec', authEndpointUrl: provider }, undefined, RETURN), provider)
  assert.equal(delegateAuthLink({ authEndpointUrl: 'javascript:alert(1)' }, undefined, RETURN), null)
  assert.equal(delegateAuthLink(null, FRONTEND, RETURN), null)
})
