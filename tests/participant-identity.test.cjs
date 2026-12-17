const { test, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { stub } = require('./register.cjs')

process.env.HYDRA_ADMIN_URL = 'http://hydra'
process.env.KRATOS_INTERNAL_URL = 'http://kratos'

let cookieValues
let restSourceCalls
const notEnrolled = () => null
const getOauthToken = () => null

stub('next/headers', {
  cookies: async () => ({
    getAll: () => Object.entries(cookieValues).map(([name, value]) => ({ name, value })),
    get: (name) => (name in cookieValues ? { name, value: cookieValues[name] } : undefined),
    set: () => {},
  }),
})
stub('@/app/_lib/study/protocol/repository', {
  default: class {
    async getStudyProtocol() {
      return { name: 'Study A', enrolment: { version: '1' } }
    }
  },
})
stub('@/app/_lib/study/status', { setStudyStatus: async () => {} })
stub('@/app/_lib/study/projectStatus', {
  getProjectStatus: async () => ({ status: 'found', data: { acceptingEnrolment: true } }),
})
stub('@/app/_lib/connect/rsa/authorizer', {
  makeRestSourceUser: async (...args) => {
    restSourceCalls.push(args)
    return 'rsa-user'
  },
  getRestSourceAuthLink: async () => 'http://rest-source/link',
})
stub('@/app/_ui/auth/oauthToken', { GetOauthToken: getOauthToken })
stub('@/app/_ui/auth/notEnrolled', { NotEnrolled: notEnrolled })

const { NextRequest } = require('next/server')
const login = require('@/app/api/(auth)/oauth-login/route')
const consent = require('@/app/api/(auth)/consent/route')
const rsa = require('@/app/api/(auth)/connect/rsa/route')
const join = require('@/app/api/study/[studyId]/join/route')
const registration = require('@/app/api/ory/registration/route')
const { default: PortalLayout } = require('@/app/[studyId]/portal/layout')

let identity
let consentSubject
let calls

const participant = () => ({
  id: 'kratos-1',
  schema_id: 'subject',
  verifiable_addresses: [],
  traits: { email: 'a@example.org', projects: [{ id: 'study-a', name: 'Study A', userId: 'login-1' }] },
  metadata_public: {
    mp_login: 'login-1',
    roles: ['study-a:ROLE_PARTICIPANT'],
    authorities: ['ROLE_PARTICIPANT'],
    sources: [],
  },
})

beforeEach(() => {
  identity = participant()
  consentSubject = 'login-1'
  cookieValues = { ory_kratos_session: 'session', sep_access_token: 'token' }
  calls = []
  restSourceCalls = []
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input))
    if (url.pathname === '/sessions/whoami') return Response.json({ identity })
    if (url.pathname === '/oauth2/auth/requests/consent') {
      return Response.json({
        subject: consentSubject,
        requested_scope: ['PROJECT.READ', 'SUBJECT.READ'],
        requested_access_token_audience: ['res_ManagementPortal'],
      })
    }
    calls.push({ url, body: JSON.parse(init.body) })
    return Response.json({ redirect_to: 'http://app/next', identity: { id: 'kratos-new' } })
  }
})

const post = (path, body) =>
  new NextRequest(`http://app${path}`, { method: 'POST', body: JSON.stringify(body) })
const logIn = () => login.POST(post('/api/oauth-login?login_challenge=c1', { remember: false }))
const giveConsent = (body = {}) =>
  consent.POST(post('/api/consent?consent_challenge=c1', {
    consentAction: 'accept', grantScope: ['PROJECT.READ'], remember: false, ...body,
  }))
const forgeTraits = () => {
  identity.traits.projects = [{ id: 'study-b', name: 'Study B', userId: 'victim' }]
}

test('login uses the login that ManagementPortal assigned', async () => {
  assert.equal((await logIn()).status, 200)
  assert.equal(calls[0].body.subject, 'login-1')
})

test('login ignores a participant id that the user wrote in their traits', async () => {
  forgeTraits()
  await logIn()
  assert.equal(calls[0].body.subject, 'login-1')
})

test('login is refused for a participant without a ManagementPortal login', async () => {
  forgeTraits()
  identity.metadata_public = null
  assert.equal((await logIn()).status, 403)
  assert.equal(calls.length, 0)
})

test('login uses the identity id for other users', async () => {
  identity = { id: 'kratos-2', schema_id: 'researcher', traits: { email: 'r@example.org' } }
  await logIn()
  assert.equal(calls[0].body.subject, 'kratos-2')
})

test('consent is accepted for the user who signed in', async () => {
  assert.equal((await giveConsent()).status, 200)
  assert.equal(calls[0].url.pathname, '/oauth2/auth/requests/consent/accept')
  assert.deepEqual(calls[0].body.grant_scope, ['PROJECT.READ'])
  assert.equal(calls[0].body.session.access_token.user_name, 'login-1')
})

test('consent is refused when the request belongs to another subject', async () => {
  consentSubject = 'victim'
  assert.equal((await giveConsent()).status, 403)
  assert.equal(calls.length, 0)
})

test('consent grants only scopes that the client requested', async () => {
  await giveConsent({ grantScope: ['PROJECT.READ', 'USER.CREATE'] })
  assert.deepEqual(calls[0].body.grant_scope, ['PROJECT.READ'])
  assert.deepEqual(calls[0].body.session.access_token.scope, ['PROJECT.READ'])
})

test('denied consent is sent to the reject endpoint', async () => {
  await giveConsent({ consentAction: 'reject' })
  assert.equal(calls[0].url.pathname, '/oauth2/auth/requests/consent/reject')
})

test('joining a study ignores id, name and userId sent by the browser', async () => {
  await join.POST(
    post('/api/study/study-a/join?flow=f1', {
      email: 'a@example.org', password: 'p', csrf_token: 'c',
      traits: { id: 'study-b', name: 'Study B', userId: 'victim', consent: { ok: true } },
    }),
    { params: Promise.resolve({ studyId: 'study-a' }) },
  )
  const [project] = calls[0].body.traits.projects
  assert.equal(project.id, 'study-a')
  assert.equal(project.name, 'Study A')
  assert.match(project.userId, /^[0-9a-f-]{36}$/)
  assert.deepEqual(project.consent, { ok: true })
})

test('registration refuses projects sent by the browser', async () => {
  const response = await registration.POST(post('/api/ory/registration?flow=f1', {
    email: 'a@example.org', password: 'p', csrf_token: 'c',
    traits: { projects: [{ id: 'study-b', userId: 'victim' }] },
  }))
  assert.equal(response.status, 400)
  assert.equal(calls.length, 0)
})

test('registration without projects still works', async () => {
  const response = await registration.POST(post('/api/ory/registration?flow=f1', {
    email: 'a@example.org', password: 'p', csrf_token: 'c', traits: {},
  }))
  assert.equal(response.status, 200)
  assert.deepEqual(calls[0].body.traits, { email: 'a@example.org' })
})

test('device connection uses the ManagementPortal login and project', async () => {
  forgeTraits()
  await rsa.GET(new NextRequest('http://app/api/connect/rsa?device=FitBit'))
  assert.deepEqual(restSourceCalls[0], ['token', 'login-1', 'study-a', 'FitBit'])
})

test('device connection is refused for a participant without a ManagementPortal login', async () => {
  identity.metadata_public = null
  const response = await rsa.GET(new NextRequest('http://app/api/connect/rsa?device=FitBit'))
  assert.equal(response.status, 403)
  assert.equal(restSourceCalls.length, 0)
})

const portal = (studyId) =>
  PortalLayout({ params: Promise.resolve({ studyId }), children: 'portal content' })
const tokenFor = (sub) =>
  `e30.${Buffer.from(JSON.stringify({ sub })).toString('base64url')}.signature`

test('portal does not open a study that only appears in the traits', async () => {
  forgeTraits()
  const element = await portal('study-b')
  assert.equal(element.type, notEnrolled)
  assert.deepEqual(element.props.projects, [{ id: 'study-a', name: 'study-a' }])
})

test('portal opens for an enrolled participant with their own token', async () => {
  cookieValues.sep_access_token = tokenFor('login-1')
  assert.equal((await portal('study-a')).props.children.props.children, 'portal content')
})

test('portal asks for a new token when the token belongs to another participant', async () => {
  identity.traits.projects[0].userId = 'victim'
  cookieValues.sep_access_token = tokenFor('victim')
  assert.equal((await portal('study-a')).props.children.type, getOauthToken)
})
