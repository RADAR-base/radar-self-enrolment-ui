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
const session = (extra: any = {}) => new Response(JSON.stringify({ identity: identity(extra) }))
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
    hydra.mockResolvedValue(new Response('{"redirect_to":"http://hydra/x"}'))
    expect((await accept()).status).toBe(200)
    expect(String(hydra.mock.calls[0][0])).toContain('login_challenge=a%26b')
    expect(JSON.parse(hydra.mock.calls[0][1].body).subject).toBe('mp1')
    expect(hydra.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  })

  test('participant without mp_login is refused with not_enrolled and Hydra is not called', async () => {
    whoAmI.mockImplementation(async () => session({ metadata_public: { roles: [] } }))
    const res = await accept()
    expect(res.status).toBe(403)
    const body = await res.json()
    expect(body.error.type).toBe('not_enrolled')
    expect(body.error.content.message).toMatch(/not set up for this study yet/)
    expect(hydra).not.toHaveBeenCalled()
  })

  test('researcher subject is the identity id', async () => {
    whoAmI.mockResolvedValue(session({ schema_id: 'researcher' }))
    hydra.mockResolvedValue(new Response('{}'))
    await accept()
    expect(JSON.parse(hydra.mock.calls[0][1].body).subject).toBe('k1')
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
