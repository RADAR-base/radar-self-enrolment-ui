import { beforeEach, describe, expect, test, vi } from 'vitest'

const { whoAmI } = vi.hoisted(() => {
  process.env.HYDRA_ADMIN_URL = 'http://hydra-admin'
  process.env.HYDRA_PUBLIC_URL = 'http://hydra'
  return { whoAmI: vi.fn() }
})
vi.mock('./kratos', () => ({ whoAmI }))

import { NextRequest } from 'next/server'
import { authorizeForCurrentUser, handleConsentGet, handleConsentPost, handleLoginAccept } from './oauth'

const identity = (extra: any = {}) => ({
  id: 'k1', schema_id: 'subject', traits: { email: 'a@b.c', projects: [{ id: 'victim', userId: 'attacker' }] },
  metadata_public: { mp_login: 'mp1', roles: ['study1:ROLE_PARTICIPANT'], authorities: [], sources: [] }, ...extra,
})
const session = (extra: any = {}, aal = 'aal1', methods = ['password']) => new Response(JSON.stringify({
  identity: identity(extra), authenticator_assurance_level: aal,
  authentication_methods: methods.map((method) => ({ method })),
}))
/** Hydra's login request, as GET /oauth2/auth/requests/login answers it. */
const loginRequest = (acrValues: string[] = []) => new Response(JSON.stringify({ oidc_context: { acr_values: acrValues } }))
const hydra = vi.fn()
const post = (path: string, body: unknown) =>
  new NextRequest(`http://auth${path}`, { method: 'POST', body: JSON.stringify(body) })
const unavailable = () => new Response('{"error":{"type":"unavailable"}}', { status: 503 })

beforeEach(() => {
  whoAmI.mockReset().mockImplementation(async () => session())
  hydra.mockReset()
  vi.stubGlobal('fetch', hydra)
})

describe('login accept', () => {
  const accept = () => handleLoginAccept(post('/api/oauth/login/accept?login_challenge=a%26b', { remember: true }))

  test('subject is mp_login, never traits, and the challenge stays encoded', async () => {
    hydra.mockResolvedValueOnce(loginRequest()).mockResolvedValue(new Response('{"redirect_to":"http://hydra/x"}'))
    expect((await accept()).status).toBe(200)
    expect(String(hydra.mock.calls[1][0])).toContain('login_challenge=a%26b')
    expect(JSON.parse(hydra.mock.calls[1][1].body).subject).toBe('mp1')
    expect(hydra.mock.calls[1][1].signal).toBeInstanceOf(AbortSignal)
  })

  test('the session assurance level and methods become acr and amr', async () => {
    whoAmI.mockImplementation(async () => session({}, 'aal2', ['password', 'totp']))
    hydra.mockResolvedValueOnce(loginRequest()).mockResolvedValue(new Response('{"redirect_to":"http://hydra/x"}'))
    await accept()
    const body = JSON.parse(hydra.mock.calls[1][1].body)
    expect(body.acr).toBe('aal2')
    expect(body.amr).toEqual(['password', 'totp'])
  })

  test('a client asking for aal2 is not signed in on a one-factor session', async () => {
    hydra.mockResolvedValueOnce(loginRequest(['aal2']))
    const res = await accept()
    expect(res.status).toBe(403)
    expect((await res.json()).error.type).toBe('aal2_required')
    expect(hydra).toHaveBeenCalledTimes(1)
    whoAmI.mockImplementation(async () => session({}, 'aal2', ['password', 'totp']))
    hydra.mockReset().mockResolvedValueOnce(loginRequest(['aal2'])).mockResolvedValue(new Response('{"redirect_to":"http://hydra/x"}'))
    expect((await accept()).status).toBe(200)
  })

  test('participant without mp_login is refused with not_enrolled and Hydra is not called', async () => {
    whoAmI.mockImplementation(async () => session({ metadata_public: { roles: [] } }))
    const res = await accept()
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error.type).toBe('not_enrolled')
    expect(body.error.content.message).toMatch(/not linked to this study yet/)
    expect(hydra).not.toHaveBeenCalled()
  })

  test('researcher subject is the identity id', async () => {
    whoAmI.mockResolvedValue(session({ schema_id: 'researcher' }))
    hydra.mockResolvedValueOnce(loginRequest()).mockResolvedValue(new Response('{}'))
    await accept()
    expect(JSON.parse(hydra.mock.calls[1][1].body).subject).toBe('k1')
  })

  test('no session is 403; Kratos unavailable is 503; Hydra unavailable is 503', async () => {
    whoAmI.mockResolvedValueOnce(new Response('{}', { status: 401 }))
    expect((await accept()).status).toBe(403)
    whoAmI.mockResolvedValueOnce(unavailable())
    expect((await accept()).status).toBe(503)
    hydra.mockRejectedValue(new DOMException('t', 'TimeoutError'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await accept()).status).toBe(503)
  })
})

describe('consent', () => {
  const consentRequest = (o: any = {}) =>
    new Response(JSON.stringify({ subject: 'mp1', requested_scope: ['PROJECT.READ'], requested_access_token_audience: ['res'], ...o }))
  const consent = (body: any) => handleConsentPost(post('/api/oauth/consent?consent_challenge=c%261', body))

  test('scopes the client did not request are never granted', async () => {
    hydra.mockResolvedValueOnce(consentRequest()).mockResolvedValueOnce(new Response('{"redirect_to":"/x"}'))
    await consent({ consentAction: 'accept', grantScope: ['PROJECT.READ', 'SUBJECT.DELETE'] })
    const accept = JSON.parse(hydra.mock.calls[1][1].body)
    expect(accept.grant_scope).toEqual(['PROJECT.READ'])
    expect(accept.session.access_token.scope).toEqual(['PROJECT.READ'])
    expect(String(hydra.mock.calls[1][0])).toContain('/consent/accept?consent_challenge=c%261')
  })

  test('the token carries the session assurance level as aal', async () => {
    whoAmI.mockImplementation(async () => session({}, 'aal2', ['password', 'totp']))
    hydra.mockResolvedValueOnce(consentRequest()).mockResolvedValueOnce(new Response('{"redirect_to":"/x"}'))
    await consent({ consentAction: 'accept', grantScope: ['PROJECT.READ'] })
    const accept = JSON.parse(hydra.mock.calls[1][1].body)
    expect(accept.session.access_token.aal).toBe('aal2')
    expect(accept.session.id_token.aal).toBe('aal2')
  })

  test('deny calls Hydra reject', async () => {
    hydra.mockResolvedValueOnce(consentRequest()).mockResolvedValueOnce(new Response('{"redirect_to":"/x"}'))
    await consent({ consentAction: 'reject', grantScope: [] })
    expect(String(hydra.mock.calls.at(-1)![0])).toContain('/consent/reject')
  })

  test('a consent request for another subject is refused, accept or reject', async () => {
    for (const consentAction of ['accept', 'reject']) {
      hydra.mockReset().mockResolvedValueOnce(consentRequest({ subject: 'someone-else' }))
      const res = await consent({ consentAction, grantScope: ['PROJECT.READ'] })
      expect(res.status).toBe(403)
      expect(hydra).toHaveBeenCalledTimes(1)
    }
  })

  test('a participant without mp_login is told they are not enrolled', async () => {
    whoAmI.mockImplementation(async () => session({ metadata_public: { roles: [] } }))
    const res = await consent({ consentAction: 'accept', grantScope: [] })
    expect(res.status).toBe(403)
    expect((await res.json()).error.type).toBe('not_enrolled')
    expect(hydra).not.toHaveBeenCalled()
  })

  test('reading a consent request needs the session it was issued to (R66, security M5)', async () => {
    const read = () => handleConsentGet(new NextRequest('http://auth/api/oauth/consent?consent_challenge=c1'))
    hydra.mockImplementation(async () => consentRequest())
    expect((await read()).status).toBe(200)
    hydra.mockImplementation(async () => consentRequest({ subject: 'someone-else' }))
    const other = await read()
    expect(other.status).toBe(403)
    expect(JSON.stringify(await other.json())).not.toContain('someone-else')
    hydra.mockClear()
    whoAmI.mockImplementation(async () => new Response('{}', { status: 401 }))
    expect((await read()).status).toBe(403)
    expect(hydra).not.toHaveBeenCalled()
  })

  test('Hydra answering 500 is 503, never relayed (R80)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hydra.mockImplementation(async () => new Response('{"error":"boom"}', { status: 500 }))
    expect((await consent({ consentAction: 'accept', grantScope: [] })).status).toBe(503)
    expect((await handleConsentGet(new NextRequest('http://auth/api/oauth/consent?consent_challenge=c1'))).status).toBe(503)
    expect((await handleLoginAccept(post('/api/oauth/login/accept?login_challenge=a', {}))).status).toBe(503)
  })

  test('Hydra timing out is 503; Kratos unavailable is 503', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hydra.mockRejectedValue(new DOMException('t', 'TimeoutError'))
    expect((await consent({ consentAction: 'accept', grantScope: [] })).status).toBe(503)
    whoAmI.mockImplementation(async () => unavailable())
    expect((await consent({ consentAction: 'accept', grantScope: [] })).status).toBe(503)
  })
})

describe('first-party token (authorize)', () => {
  test('participant without mp_login gets not_enrolled before any Hydra call', async () => {
    whoAmI.mockImplementation(async () => session({ metadata_public: { roles: [] } }))
    const res = await authorizeForCurrentUser('sep', null)
    expect(res.status).toBe(403)
    expect((await res.json()).error.type).toBe('not_enrolled')
    expect(hydra).not.toHaveBeenCalled()
  })

  test('Hydra unreachable is 503, not 502', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    hydra.mockRejectedValue(new TypeError('fetch failed'))
    expect((await authorizeForCurrentUser('sep', null)).status).toBe(503)
  })
})
