// Real-service checks for task 15b (SEP UI on the auth/portal split). Started by run.sh, which brings
// up compose.yml (Kratos v1.3.0, Hydra v2.2.0). This script starts and stops its own processes:
// stub.py (47154), auth app (47155), portal direct (47156), hang.py (47157), auth app against the
// hung Kratos (47158), portal delegate (47159). Apps must be built first.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const dir = path.dirname(fileURLToPath(import.meta.url))
const root = path.join(dir, '..', '..')
const KP = 'http://127.0.0.1:47150', KA = 'http://127.0.0.1:47151/admin'
const HP = 'http://127.0.0.1:47152', HA = 'http://127.0.0.1:47153/admin'
const STUB = 'http://127.0.0.1:47154'
const AUTH_DIRECT = 'http://127.0.0.1:47155'           // what the portal calls (no public prefix)
const AUTH = `${AUTH_DIRECT}/study/auth`               // what the ingress exposes
const PORTAL = 'http://127.0.0.1:47156/study'
const PORTAL_DELEGATE = 'http://127.0.0.1:47159/study'
const KEY = 'e2e-internal-key-0123456789', HOOK_KEY = 'e2e-hook-key-0123456789'

const procs = []
const start = (cmd, args, env, cwd = root) => {
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: 'ignore', detached: true })
  procs.push(p); return p
}
const stopAll = () => { for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM') } catch {} } }
process.on('exit', stopAll)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const waitFor = async (url) => {
  for (let i = 0; i < 90; i++) { try { await fetch(url); return } catch {} await sleep(1000) }
  throw new Error('not up: ' + url)
}
const next = (app, port, env) => start('npx', ['next', 'start', '-p', String(port)], { NODE_ENV: 'production', ...env }, path.join(root, 'apps', app))
const authEnv = (kratos) => ({
  BASEPATH: 'study', KRATOS_URL: kratos, KRATOS_ADMIN_URL: KA, HYDRA_ADMIN_URL: HA, HYDRA_PUBLIC_URL: HP,
  INTERNAL_API_KEY: KEY, TOKEN_HOOK_API_KEY: HOOK_KEY, ALLOW_ENROLMENT_WITHOUT_STATUS: 'true',
})
const portalEnv = (mode) => ({
  BASEPATH: 'study', BACKEND_MODE: mode, AUTH_INTERNAL_URL: AUTH_DIRECT, INTERNAL_API_KEY: KEY,
  STUDY_DEFINITION_REPOSITORY: 'LOCAL', RSA_BACKEND_URL: STUB, RSA_FRONTEND_URL: 'http://rsa.example',
  ...(mode === 'delegate' ? { PLATFORM_BACKEND_URL: STUB } : { ALLOW_ENROLMENT_WITHOUT_STATUS: 'true' }),
})

const results = []
const rec = (n, ok, d = '') => { results.push([n, ok]); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}  ${d}`) }
const check = async (n, f) => { try { rec(n, true, (await f()) ?? '') } catch (e) { rec(n, false, String(e.message).replace(/\s+/g, ' ').slice(0, 600)) } }

class Jar {
  c = {}
  add(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(';'); const i = kv.indexOf('='); this.c[kv.slice(0, i)] = kv.slice(i + 1) } }
  get h() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join('; ') }
}
const j = async (url, { jar, method = 'GET', body, headers = {}, signal } = {}) => {
  const res = await fetch(url, { method, redirect: 'manual', signal, headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}), ...(jar ? { cookie: jar.h } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined })
  jar?.add(res)
  const text = await res.text(); let json; try { json = JSON.parse(text) } catch {}
  return { status: res.status, json, text, headers: res.headers }
}
const csrf = (f) => f.ui.nodes.find((n) => n.attributes.name === 'csrf_token').attributes.value
const uniq = () => Math.random().toString(36).slice(2, 10)
const PW = () => `Pw-${uniq()}-${uniq()}-xK9!`
const byEmail = async (e) => (await j(`${KA}/identities?credentials_identifier=${encodeURIComponent(e)}`)).json?.[0]
const identity = async (e) => (await j(`${KA}/identities/${(await byEmail(e)).id}`)).json
const setMetadata = async (e, metadata_public) => {
  const r = await j(`${KA}/identities/${(await byEmail(e)).id}`, { method: 'PATCH', body: [{ op: 'add', path: '/metadata_public', value: metadata_public }] })
  assert.equal(r.status, 200, r.text.slice(0, 200))
}
async function regFlow() { const jar = new Jar(); const f = (await j(`${KP}/self-service/registration/browser`, { jar })).json; return { jar, id: f.id, csrf: csrf(f) } }
async function login(email, password) {
  const jar = new Jar(); const f = (await j(`${KP}/self-service/login/browser`, { jar })).json
  const r = await j(`${KP}/self-service/login?flow=${f.id}`, { jar, method: 'POST', body: { method: 'password', identifier: email, password, csrf_token: csrf(f) } })
  assert.equal(r.status, 200, 'login ' + r.text.slice(0, 200)); return jar
}
const full = { eligibility: { criteria1: true, criteria2: true, criteria3: true, criteria4: true, evilField: 'x' }, consent: { 'M-Confirmed read': true, evilConsent: true }, additional: { paprka_additional_heading: 'a', hacked: 1 } }
const join = (email, password, traits, base = PORTAL, study = 'paprka') =>
  j(`${base}/api/study/${study}/join`, { jar: new Jar(), method: 'POST', body: { email, password, traits } })

async function oauthStart() {
  const cl = (await j(`${HA}/clients`, { method: 'POST', body: { client_id: 'c' + uniq(), grant_types: ['authorization_code'], response_types: ['code'], redirect_uris: ['http://127.0.0.1:47155/cb'], scope: 'openid PROJECT.READ', token_endpoint_auth_method: 'none' } })).json
  const hjar = new Jar()
  const a = await j(`${HP}/oauth2/auth?client_id=${cl.client_id}&response_type=code&scope=${encodeURIComponent('openid PROJECT.READ')}&state=state${uniq()}&redirect_uri=${encodeURIComponent('http://127.0.0.1:47155/cb')}`, { jar: hjar })
  const lc = new URL(a.headers.get('location')).searchParams.get('login_challenge'); assert.ok(lc, 'login_challenge')
  return { cl, hjar, lc }
}
const loginAccept = (lc, kjar) => j(`${AUTH}/api/oauth/login/accept?login_challenge=${encodeURIComponent(lc)}`, { jar: kjar, method: 'POST', body: { remember: false } })
async function oauthFull(kjar, grantScope = ['openid', 'PROJECT.READ', 'SUBJECT.DELETE']) {
  const o = await oauthStart()
  const login = await loginAccept(o.lc, kjar); assert.equal(login.status, 200, login.text)
  let r = await j(login.json.redirect_to.replace('http://localhost:47152', HP), { jar: o.hjar })
  const cc = new URL(r.headers.get('location'), HP).searchParams.get('consent_challenge'); assert.ok(cc, 'consent_challenge')
  const creq = (await j(`${HA}/oauth2/auth/requests/consent?consent_challenge=${cc}`)).json
  const cons = await j(`${AUTH}/api/oauth/consent?consent_challenge=${encodeURIComponent(cc)}`, { jar: kjar, method: 'POST', body: { consentAction: 'accept', grantScope, remember: false } })
  assert.equal(cons.status, 200, cons.text)
  r = await j(cons.json.redirect_to.replace('http://localhost:47152', HP), { jar: o.hjar }); const code = new URL(r.headers.get('location')).searchParams.get('code')
  const tok = await fetch(`${HP}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: o.cl.client_id, redirect_uri: 'http://127.0.0.1:47155/cb' }) }).then((x) => x.json())
  const claims = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url'))
  return { consentSubject: creq.subject, id: claims(tok.id_token), access: claims(tok.access_token), scope: tok.scope }
}

// ---------- start the stack
start('python3', [path.join(dir, 'stub.py')], {})
next('auth', 47155, authEnv(KP))
next('portal', 47156, portalEnv('direct'))
next('portal', 47159, portalEnv('delegate'))
await Promise.all([waitFor(`${STUB}/_calls`), waitFor(`${AUTH_DIRECT}/api/health`), waitFor(`${PORTAL}/api/health`), waitFor(`${PORTAL_DELEGATE}/api/health`)])

// ---------- 1. registration cannot enrol
await check('1a /api/ory/registration with traits.projects or userId -> 400, no identity', async () => {
  const email = `reg-${uniq()}@example.org`; const f = await regFlow()
  for (const traits of [{ projects: [{ id: 'paprka', userId: 'victim' }] }, { projects: [] }, { projects: null }, { userId: 'victim' }]) {
    const r = await j(`${AUTH}/api/ory/registration?flow=${f.id}`, { jar: f.jar, method: 'POST', body: { email, password: PW(), csrf_token: f.csrf, traits } })
    assert.equal(r.status, 400, JSON.stringify(traits)); assert.equal(r.json.error, 'Use the study join route to enrol')
  }
  assert.equal(await byEmail(email), undefined, 'identity exists')
})
await check('1b registration without projects still works (control)', async () => {
  const e = `plain-${uniq()}@example.org`; const f = await regFlow()
  const r = await j(`${AUTH}/api/ory/registration?flow=${f.id}`, { jar: f.jar, method: 'POST', body: { email: e, password: PW(), csrf_token: f.csrf, traits: {} } })
  assert.equal(r.status, 200, r.status + ' ' + r.text.slice(-300)); const i = await identity(e); assert.equal(i.traits.projects, undefined)
})

// ---------- 2. join (portal direct -> auth internal API -> Kratos)
const pe = `p1-${uniq()}@example.org`, pp = PW()
await check('2 join: server id/userId win; undeclared and caller-set fields dropped', async () => {
  const r = await join(pe, pp, { id: 'other', userId: 'victim', name: 'x', version: 'evil', isAdmin: true, projects: [{ id: 'zzz', userId: 'victim' }], ...full })
  assert.equal(r.status, 200, r.text.slice(0, 400))
  const i = await identity(pe), t = i.traits, pr = t.projects
  assert.deepEqual(Object.keys(t).sort(), ['email', 'projects']); assert.equal(pr.length, 1)
  assert.equal(pr[0].id, 'paprka'); assert.match(pr[0].userId, /^[0-9a-f-]{36}$/); assert.equal(pr[0].name, 'PAPrKA'); assert.equal(pr[0].version, '0.1')
  assert.equal(pr[0].isAdmin, undefined); assert.equal(pr[0].projects, undefined)
  assert.equal(pr[0].eligibility.evilField, undefined); assert.equal(pr[0].consent.evilConsent, undefined); assert.equal(pr[0].additional.hacked, undefined)
  assert.equal(pr[0].eligibility.criteria1, true); assert.equal(pr[0].consent['M-Confirmed read'], true)
  assert.equal(i.metadata_admin?.study?.paprka?.status, 'enrolled')
  return `userId=${pr[0].userId}`
})
await check('2b internal join refuses portal traits that set userId/projects (key holder only)', async () => {
  const r = await j(`${AUTH_DIRECT}/api/internal/study/paprka/join`, { method: 'POST', headers: { 'x-internal-api-key': KEY }, body: { email: `x-${uniq()}@example.org`, password: PW(), traits: { userId: 'victim' } } })
  assert.equal(r.status, 400)
})

// ---------- 3. identity from metadata_public.mp_login
const MP = `mp-${uniq()}`
await check('3a premise: settings flow can still edit traits.projects[0].userId', async () => {
  const jar = await login(pe, pp); const f = (await j(`${KP}/self-service/settings/browser`, { jar })).json
  const t = structuredClone((await identity(pe)).traits); t.projects[0].userId = 'victim-userId'; t.projects.push({ id: 'victim-study', userId: 'victim' })
  const r = await j(`${KP}/self-service/settings?flow=${f.id}`, { jar, method: 'POST', body: { method: 'profile', csrf_token: csrf(f), traits: t } })
  assert.equal(r.status, 200, r.text.slice(0, 300)); assert.equal((await identity(pe)).traits.projects[0].userId, 'victim-userId')
})
await check('3b Hydra subject and claims = mp_login despite tampered traits; scopes limited to requested', async () => {
  await setMetadata(pe, { mp_login: MP, roles: ['paprka:ROLE_PARTICIPANT'], authorities: ['ROLE_PARTICIPANT'], sources: [] })
  const rest = await oauthFull(await login(pe, pp))
  const ext = rest.access.ext ?? rest.access
  assert.equal(rest.consentSubject, MP); assert.equal(rest.id.sub, MP); assert.equal(rest.access.sub, MP); assert.equal(ext.user_name, MP)
  assert.equal(rest.scope, 'openid PROJECT.READ', 'granted scope')
  return `sub=${rest.id.sub} scope=${rest.scope}`
})
await check('3c participant WITHOUT mp_login: login accept, consent and SEP token -> 403 not_enrolled', async () => {
  const e = `p2-${uniq()}@example.org`, pw = PW(); assert.equal((await join(e, pw, full)).status, 200)
  for (const md of [null, { mp_login: '' }]) {
    if (md) await setMetadata(e, md)
    const kjar = await login(e, pw); const o = await oauthStart(); const l = await loginAccept(o.lc, kjar)
    assert.equal(l.status, 403); assert.equal(l.json.error.type, 'not_enrolled'); assert.match(l.json.error.content.message, /not set up for this study yet/)
    assert.equal((await j(`${HA}/oauth2/auth/requests/login?login_challenge=${o.lc}`)).json.skip, false)
    const c = await j(`${AUTH}/api/oauth/consent?consent_challenge=x`, { jar: kjar, method: 'POST', body: { consentAction: 'accept', grantScope: ['openid'] } })
    assert.equal(c.status, 403); assert.equal(c.json.error.type, 'not_enrolled')
    const t = await j(`${PORTAL}/api/oauth/authorize?client=sep`, { jar: kjar, method: 'POST' })
    assert.equal(t.status, 403); assert.equal(t.json.error.type, 'not_enrolled')
  }
})
await check('3d consent answered by another user -> 403', async () => {
  const other = `p3-${uniq()}@example.org`, opw = PW(); assert.equal((await join(other, opw, full)).status, 200)
  await setMetadata(other, { mp_login: 'mp-other-' + uniq(), roles: ['paprka:ROLE_PARTICIPANT'] })
  const victim = await login(pe, pp), attacker = await login(other, opw)
  const o = await oauthStart(); const l = await loginAccept(o.lc, victim)
  const r = await j(l.json.redirect_to.replace('http://localhost:47152', HP), { jar: o.hjar })
  const cc = new URL(r.headers.get('location'), HP).searchParams.get('consent_challenge')
  for (const consentAction of ['accept', 'reject']) {
    const c = await j(`${AUTH}/api/oauth/consent?consent_challenge=${encodeURIComponent(cc)}`, { jar: attacker, method: 'POST', body: { consentAction, grantScope: ['openid'] } })
    assert.equal(c.status, 403, consentAction)
  }
  const deny = await j(`${AUTH}/api/oauth/consent?consent_challenge=${encodeURIComponent(cc)}`, { jar: victim, method: 'POST', body: { consentAction: 'reject', grantScope: [] } })
  assert.equal(deny.status, 200, deny.text)
  const end = await j(deny.json.redirect_to.replace('http://localhost:47152', HP), { jar: o.hjar })
  assert.equal(new URL(end.headers.get('location')).searchParams.get('error'), 'access_denied')
})
await check('3e researcher login: subject = identity id', async () => {
  const e = `res-${uniq()}@example.org`, pw = PW()
  const c = await j(`${KA}/identities`, { method: 'POST', body: { schema_id: 'researcher', traits: { email: e }, metadata_public: { mp_login: 'res-login', roles: ['ROLE_X'] }, credentials: { password: { config: { password: pw } } } } })
  assert.equal(c.status, 201, c.text.slice(0, 300))
  const rest = await oauthFull(await login(e, pw), ['openid'])
  assert.equal(rest.consentSubject, c.json.id); assert.equal(rest.id.sub, c.json.id)
})

// ---------- 4. portal session summary (direct mode) drives connect/rsa
await check('4 connect/rsa: user = mp_login, study from MP roles, ?study= checked, redirect_uri safe', async () => {
  const kjar = await login(pe, pp); kjar.c.sep_access_token = 'sep-token'
  const before = (await j(`${STUB}/_calls`)).json.length
  const ok = await j(`${PORTAL}/api/connect/rsa?device=Oura&redirect_uri=${encodeURIComponent('/\t/evil.example')}`, { jar: kjar })
  assert.equal(ok.status, 307, ok.text.slice(0, 200))
  const calls = (await j(`${STUB}/_calls`)).json.slice(before)
  assert.deepEqual([calls[0].body.userId, calls[0].body.projectId, calls[0].auth], [MP, 'paprka', 'Bearer sep-token'])
  assert.equal(new URL(ok.headers.get('location')).searchParams.get('return_to'), '/study/paprka/portal/connect?success=Oura')
  assert.equal((await j(`${PORTAL}/api/connect/rsa?device=Oura&study=victim-study`, { jar: kjar })).status, 403)
  return `rsa body=${JSON.stringify(calls[0].body).slice(0, 80)}`
})

// ---------- 5. internal API: key and public-prefix checks on the real server
await check('5a /api/internal: key not set/wrong -> 401; prefix variants -> 404', async () => {
  const kjar = await login(pe, pp)
  const direct = (k) => j(`${AUTH_DIRECT}/api/internal/session`, { jar: kjar, headers: k === undefined ? {} : { 'x-internal-api-key': k } })
  for (const k of [undefined, '', 'wrong', KEY.slice(0, -1), KEY + 'x']) assert.equal((await direct(k)).status, 401, String(k))
  const good = await direct(KEY); assert.equal(good.status, 200); assert.equal(good.json.userId, MP)
  assert.deepEqual(good.json.projects.map((p) => p.id), ['paprka'])
  const out = []
  for (const p of ['/study/auth/api/internal/session', '/auth/api/internal/session', '/_rse_auth/api/internal/session',
    '/study/auth/api%2Finternal/session', '/study/auth//api/internal/session', '/study/auth/api/internal./session',
    '/study/auth/API/internal/session', '/study/auth/api/internal%2Fsession', '/study/auth/./api/internal/session']) {
    // Next answers some variants with a 308 to the normalised path; follow it to the end.
    let r = await j(`${AUTH_DIRECT}${p}`, { jar: kjar, headers: { 'x-internal-api-key': KEY } }), hops = `${r.status}`
    for (let i = 0; i < 3 && r.status >= 300 && r.status < 400; i++) {
      r = await j(new URL(r.headers.get('location'), AUTH_DIRECT).href, { jar: kjar, headers: { 'x-internal-api-key': KEY } }); hops += `>${r.status}`
    }
    out.push(`${p} ${hops}`)
    assert.equal(r.status, 404, `${p} -> ${hops}`)
  }
  return out.join('; ')
})

// ---------- 6. token hook through the portal's compatibility URL
await check('6 portal /api/token-hook forwards Authorization; claims fresh from Kratos with mp_login', async () => {
  const kratosId = (await byEmail(pe)).id
  const body = { session: { extra: { kratos_id: kratosId } }, request: { client_id: 'SEP', granted_scopes: ['PROJECT.READ'], grant_types: ['refresh_token'] } }
  const ok = await j(`${PORTAL}/api/token-hook`, { method: 'POST', headers: { authorization: `Bearer ${HOOK_KEY}` }, body })
  assert.equal(ok.status, 200, ok.text.slice(0, 200)); assert.equal(ok.json.session.access_token.user_name, MP)
  assert.equal((await j(`${PORTAL}/api/token-hook`, { method: 'POST', headers: { authorization: 'Bearer wrong' }, body })).status, 401)
  assert.equal((await j(`${PORTAL}/api/token-hook`, { method: 'POST', body })).status, 401)
  await j(`${KA}/identities/${kratosId}`, { method: 'PATCH', body: [{ op: 'replace', path: '/state', value: 'inactive' }] })
  assert.equal((await j(`${PORTAL}/api/token-hook`, { method: 'POST', headers: { authorization: `Bearer ${HOOK_KEY}` }, body })).status, 403)
  await j(`${KA}/identities/${kratosId}`, { method: 'PATCH', body: [{ op: 'replace', path: '/state', value: 'active' }] })
})

// ---------- 7. delegate mode: project status only
await check('7 delegate mode: closed study 403, unknown study 404 (status from platform-backend)', async () => {
  const closed = await join(`d-${uniq()}@example.org`, PW(), full, PORTAL_DELEGATE, 'default')
  const unknown = await join(`d-${uniq()}@example.org`, PW(), full, PORTAL_DELEGATE, 'no-such-study')
  assert.equal(closed.status, 403, closed.text); assert.equal(unknown.status, 404, unknown.text)
  return `closed ${closed.status}, unknown ${unknown.status}`
})

// ---------- 8. Kratos down / hung
const dc = (...a) => execFileSync('docker', ['compose', '-f', `${dir}/compose.yml`, ...a], { stdio: 'ignore' })
await check('8a Kratos DOWN: every route fails closed, sign-in routes with 503', async () => {
  const stale = await login(pe, pp)
  dc('stop', 'kratos')
  try {
    const reg = await j(`${AUTH}/api/ory/registration?flow=x`, { method: 'POST', body: { email: 'a@b.co', password: 'x', traits: {}, csrf_token: 'y' } })
    const jn = await join('a@b.co', 'x', full)
    const ol = await loginAccept('abc', stale)
    const co = await j(`${AUTH}/api/oauth/consent?consent_challenge=abc`, { jar: stale, method: 'POST', body: { consentAction: 'accept', grantScope: ['openid'] } })
    const st = await j(`${PORTAL}/api/study/paprka/status`, { jar: stale })
    const out = `registration ${reg.status}; join ${jn.status}; login-accept ${ol.status}; consent ${co.status}; portal status ${st.status}`
    for (const x of [reg, jn, ol, co, st]) assert.equal(x.status, 503, out)
    return out
  } finally { dc('start', 'kratos'); await waitFor(`${KP}/health/ready`) }
})
await check('8b Kratos HANGS: responses bounded by the 10 s deadline', async () => {
  start('python3', [path.join(dir, 'hang.py')], {}); await sleep(800)
  next('auth', 47158, authEnv('http://127.0.0.1:47157'))
  await waitFor('http://127.0.0.1:47158/api/health')
  const U = 'http://127.0.0.1:47158/study/auth'
  const probe = async (label, fn) => { const t = Date.now(); const r = await fn(AbortSignal.timeout(20000)); return [label, r.status, Date.now() - t] }
  const res = await Promise.all([
    probe('login-accept', (s) => j(`${U}/api/oauth/login/accept?login_challenge=abc`, { method: 'POST', body: { remember: false }, signal: s })),
    probe('registration', (s) => j(`${U}/api/ory/registration?flow=x`, { method: 'POST', body: { email: 'a@b.co', password: 'x', traits: {}, csrf_token: 'y' }, signal: s })),
    probe('internal session', (s) => j(`http://127.0.0.1:47158/api/internal/session`, { headers: { 'x-internal-api-key': KEY }, signal: s })),
  ])
  for (const [l, st, ms] of res) { assert.equal(st, 503, l); assert.ok(ms >= 9000 && ms < 15000, `${l} ${ms}ms`) }
  return res.map(([l, st, ms]) => `${l} ${st} ${ms}ms`).join('; ')
})

stopAll()
console.log('\nSUMMARY', results.map(([n, ok]) => `${ok ? 'PASS' : 'FAIL'} ${n.split(' ')[0]}`).join(' | '))
process.exit(results.every(([, ok]) => ok) ? 0 : 1)
