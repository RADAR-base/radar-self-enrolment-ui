// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { connectLinks, directLink, restSourceAuthPage } from './authLink.ts'

const FRONTEND = 'https://radar.example.org/rest-sources/authorizer/'
const RETURN = '/study/s1/portal/connect?success=FitBit'
const PROVIDER = 'https://www.fitbit.com/oauth2/authorize?x=1'

test("the authorizer's sign-in page carries the registration and where to come back to", () => {
  const url = new URL(restSourceAuthPage(FRONTEND, 'tok', 's&c', RETURN))
  assert.equal(url.origin + url.pathname, 'https://radar.example.org/rest-sources/authorizer/users:auth')
  assert.equal(url.searchParams.get('token'), 'tok')
  assert.equal(url.searchParams.get('secret'), 's&c')
  assert.equal(url.searchParams.get('redirect'), 'true')
  assert.equal(url.searchParams.get('return_to'), RETURN)
  assert.equal(new URL(restSourceAuthPage(FRONTEND, 'tok', 'sec', RETURN, false)).searchParams.has('redirect'), false)
})

test('a registration gives the visible page, the hidden one and the provider', () => {
  const links = connectLinks({ token: 'tok', secret: 'sec', authEndpointUrl: PROVIDER }, FRONTEND, RETURN)
  assert.match(links.page!, /redirect=true/)
  assert.doesNotMatch(links.hidden!, /redirect=/)
  assert.equal(links.provider, PROVIDER)
  assert.equal(directLink(links), links.page, 'back to the portal when possible')
})

test("without the authorizer's URL or credentials, only the provider; never a non-https link", () => {
  assert.deepEqual(connectLinks({ authEndpointUrl: PROVIDER }, FRONTEND, RETURN), { page: null, hidden: null, provider: PROVIDER })
  const noFrontend = connectLinks({ token: 'tok', secret: 'sec', authEndpointUrl: PROVIDER }, undefined, RETURN)
  assert.equal(directLink(noFrontend), PROVIDER)
  assert.equal(connectLinks({ authEndpointUrl: 'javascript:alert(1)' }, undefined, RETURN).provider, null)
  assert.equal(directLink(connectLinks(null, FRONTEND, RETURN)), null)
})
