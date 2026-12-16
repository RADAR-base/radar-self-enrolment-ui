// Flow helpers shared by the scenarios. All requests go through the proxy under test, like a browser would.
import assert from 'node:assert/strict'
import { KP, KA, HP, HA, j, rawReq, Jar, sleep, mp } from './lib.mjs'

export const uniq = () => Math.random().toString(36).slice(2, 10)
export const PW = () => `Pw-${uniq()}-${uniq()}-xK9!`
export const csrf = (f) => f.ui.nodes.find((n) => n.attributes.name === 'csrf_token')?.attributes.value
export const claims = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url'))
export const byEmail = async (e) => (await j(`${KA}/identities?credentials_identifier=${encodeURIComponent(e)}`)).json?.[0]
export const identity = async (e) => (await j(`${KA}/identities/${(await byEmail(e)).id}`)).json
export const patchIdentity = (id, ops) => j(`${KA}/identities/${id}`, { method: 'PATCH', body: ops })
export const urls = (base) => ({ U: `${base}/study/auth`, S: `${base}/study` })

/** Declared answers of the paprka protocol, plus fields the portal must drop. */
export const full = {
  eligibility: { criteria1: true, criteria2: true, criteria3: true, criteria4: true, evilField: 'x' },
  consent: { 'M-Confirmed read': true, evilConsent: true },
  additional: { paprka_additional_heading: 'a', hacked: 1 },
}

export async function waitMp(email, tries = 40) {
  for (let i = 0; i < tries; i++) { const id = await identity(email).catch(() => null); if (id?.metadata_public?.mp_login) return id; await sleep(100) }
  return identity(email)
}

export const portalJoin = (S, email, password, traits, study = 'paprka', jar = new Jar()) =>
  j(`${S}/api/study/${study}/join`, { jar, method: 'POST', body: { email, password, traits } }).then((r) => ({ ...r, jar }))

/** Login through the auth app's own routes. */
export async function appLogin(U, email, password, { loginChallenge } = {}) {
  const jar = new Jar()
  const f = await j(`${U}/api/ory/login/browser${loginChallenge ? `?login_challenge=${encodeURIComponent(loginChallenge)}` : ''}`, { jar })
  assert.equal(f.status, 200, 'login flow ' + f.status + f.text.slice(0, 200))
  const r = await j(`${U}/api/ory/login?flow=${f.json.id}`, { jar, method: 'POST', body: { email, password, csrf_token: csrf(f.json) } })
  assert.equal(r.status, 200, 'login ' + r.status + r.text.slice(0, 300))
  return jar
}

/** Verify the email through the auth app's verification routes using the code Kratos queued for it. */
export async function verifyEmail(U, email, jar, flowId) {
  let code
  for (let i = 0; i < 30 && !code; i++) {
    const msgs = (await j(`${KA}/courier/messages?page_size=100`)).json ?? []
    const m = msgs.filter((x) => x.recipient === email && /verif/i.test(x.subject ?? '') || x.recipient === email).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0]
    code = m?.body?.match(/\b(\d{6})\b/)?.[1]
    if (!code) await sleep(200)
  }
  assert.ok(code, 'no verification code queued for ' + email)
  const f = await j(`${U}/api/ory/verification/flows?flow=${flowId}`, { jar })
  assert.equal(f.status, 200, 'verification flow ' + f.status + f.text.slice(0, 200))
  const r = await j(`${U}/api/ory/verification?flow=${flowId}`, { jar, method: 'POST', body: { method: 'code', code, csrf_token: csrf(f.json) } })
  return r
}

/** A public Hydra client and the first leg of an authorization-code flow. */
export async function oauthStart(scope = 'openid offline PROJECT.READ') {
  const cl = (await j(`${HA}/clients`, { method: 'POST', body: { client_id: 'c' + uniq(), grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], redirect_uris: ['http://127.0.0.1:9/cb'], scope: 'openid offline PROJECT.READ SUBJECT.DELETE', token_endpoint_auth_method: 'none' } })).json
  const hjar = new Jar()
  const a = await j(`${HP}/oauth2/auth?client_id=${cl.client_id}&response_type=code&scope=${encodeURIComponent(scope)}&state=state${uniq()}&redirect_uri=${encodeURIComponent('http://127.0.0.1:9/cb')}`, { jar: hjar })
  const lc = new URL(a.headers.get('location')).searchParams.get('login_challenge'); assert.ok(lc, 'login_challenge ' + a.status)
  return { cl, hjar, lc }
}
export const toHP = (u) => u.replace('http://localhost:47242', HP)
export const loginAccept = (U, lc, jar, body = { remember: false }) => j(`${U}/api/oauth/login/accept?login_challenge=${encodeURIComponent(lc)}`, { jar, method: 'POST', body })
export async function consentChallenge(o, loginRedirect) {
  const r = await j(toHP(loginRedirect), { jar: o.hjar })
  const cc = new URL(r.headers.get('location'), HP).searchParams.get('consent_challenge'); assert.ok(cc, 'consent_challenge ' + r.status)
  return cc
}
export const consentPost = (U, cc, jar, body) => j(`${U}/api/oauth/consent?consent_challenge=${encodeURIComponent(cc)}`, { jar, method: 'POST', body })
export async function tokensFrom(o, redirectTo) {
  const r = await j(toHP(redirectTo), { jar: o.hjar }); const loc = new URL(r.headers.get('location'))
  const code = loc.searchParams.get('code'); if (!code) return { error: loc.searchParams.get('error'), location: loc.href }
  const tok = await fetch(`${HP}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: o.cl.client_id, redirect_uri: 'http://127.0.0.1:9/cb' }) }).then((x) => x.json())
  return { tok, id: tok.id_token && claims(tok.id_token), access: tok.access_token && claims(tok.access_token) }
}
/** The whole login + consent + token leg. */
export async function oauthFull(U, jar, { scope = 'openid offline PROJECT.READ', grant = ['openid', 'offline', 'PROJECT.READ', 'SUBJECT.DELETE'] } = {}) {
  const o = await oauthStart(scope)
  const l = await loginAccept(U, o.lc, jar); assert.equal(l.status, 200, 'login accept ' + l.status + l.text.slice(0, 200))
  const cc = await consentChallenge(o, l.json.redirect_to)
  const creq = (await j(`${HA}/oauth2/auth/requests/consent?consent_challenge=${cc}`)).json
  const c = await consentPost(U, cc, jar, { consentAction: 'accept', grantScope: grant, remember: false })
  assert.equal(c.status, 200, 'consent ' + c.status + c.text.slice(0, 200))
  const t = await tokensFrom(o, c.json.redirect_to)
  return { ...t, o, creq }
}
export async function refresh(o, tok) {
  return fetch(`${HP}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tok.refresh_token, client_id: o.cl.client_id }) }).then((x) => x.json())
}

/** Login straight at Kratos public (what the tampering tests need for the settings flow). */
export async function kratosLogin(email, password) {
  const jar = new Jar(); const f = (await j(`${KP}/self-service/login/browser`, { jar })).json
  const r = await j(`${KP}/self-service/login?flow=${f.id}`, { jar, method: 'POST', body: { method: 'password', identifier: email, password, csrf_token: csrf(f) } })
  assert.equal(r.status, 200, 'kratos login ' + r.status + r.text.slice(0, 200)); return jar
}
/** rawReq that follows same-host 301/302/307/308 redirects (method and body kept for 307/308), like a client would. */
export async function rawFollow(port, path, opts = {}, hops = 4) {
  let r = await rawReq(port, path, opts); const chain = [String(r.status)]
  for (let i = 0; i < hops && [301, 302, 307, 308].includes(r.status) && r.location; i++) {
    const u = new URL(r.location, `http://127.0.0.1:${port}`)
    if (u.port !== String(port) || u.hostname !== '127.0.0.1') { chain.push('OFFSITE ' + u.origin); break }
    const keep = r.status === 307 || r.status === 308
    r = await rawReq(port, u.pathname + u.search, keep ? opts : { ...opts, method: 'GET', body: undefined }); chain.push(String(r.status))
  }
  return { ...r, chain: chain.join('>') }
}
/** True when `v` is a path that stays on our origin whatever the browser does with it. */
export const staysOnSite = (v) => typeof v === 'string' && v.startsWith('/') && !/^\/[/\\]/.test(v) && !/[\x00-\x20\\\u007f-\uffff]/.test(v) && new URL(v, 'https://site.test').origin === 'https://site.test'
