// Scenario 2: attacks, in both proxy modes.
import assert from 'node:assert/strict'
import { KP, KA, HP, HA, KEY, HOOK_KEY, j, rawReq, Jar, sleep, mp, rsa } from './lib.mjs'
import * as H from './helpers.mjs'

const chk = (ctx, mode) => async (name, f) => {
  try { ctx.rec(2, mode, name, 'PASS', (await f()) ?? '') } catch (e) { ctx.rec(2, mode, name, 'FAIL', e.message) }
}
const note = (ctx, mode, name, detail) => ctx.rec(2, mode, name, 'NOTE', detail)

// Redirect payloads from Task 15 (raw strings; encoded by the caller where the parameter needs it).
export const CORPUS = ['//evil.example', '/\\evil.example', '/.//evil.example', '%2F%2Fevil.example', '/%2F/evil.example', '/\t/evil.example', '/\n/evil.example',
  '/\r/evil.example', '\t//evil.example', ' //evil.example', '/ /evil.example', '/∕evil.example', '/／evil.example', '\\\\evil.example', '/%5Cevil.example',
  '/%09/evil.example', '/%0a/evil.example', '/%0d%0aX-Injected:1', '/..//evil.example', 'https://evil.example', 'http:evil.example', 'javascript:alert(1)', '///evil.example', '/\u0000/evil.example', '/‮//evil.example']
const SAFE_FALLBACK = /^\/study\/?$/

const INTERNAL = [
  ['GET', '/api/internal/session'], ['POST', '/api/internal/logout'], ['POST', '/api/internal/oauth/authorize?client=sep'],
  ['GET', '/api/internal/study/paprka/status'], ['GET', '/api/internal/study/paprka/consent'], ['GET', '/api/internal/study/paprka/tasks'],
  ['GET', '/api/internal/study/paprka/tasks/connect'], ['PUT', '/api/internal/study/paprka/tasks/connect'], ['POST', '/api/internal/study/paprka/join'],
]
const PREFIXES = ['/study/auth', '/auth', '/_rse_auth', '/study', '']
const VARIANTS = (p) => [p, p.replace('/api/internal', '/api%2Finternal'), p.replace('/api/internal', '/api%2finternal'), p.replace('/api/internal/', '/api/internal%2F'),
  '/' + p, p.replace('/api/internal', '/api//internal'), p.replace('/api/internal', '/api/internal.'), p.replace('/api/internal', '/API/internal'),
  p.replace('/api/internal', '/api/%69nternal'), p.replace('/api/internal', '/./api/internal'), p.replace('/api/internal', '/x/../api/internal'), p.replace('/api/internal', '/%2e/api/internal'),
  p.replace('/api/internal', '/api\\internal'), p.replace('/api/internal', '/api/internal%00')]

export async function attacks(ctx) {
  // people: a victim participant (enrolled by MP stub) and an attacker participant
  const keepBase = `http://127.0.0.1:${ctx.modes[0].proxy.port}`
  const mk = async (tag) => {
    const email = `${tag}-${H.uniq()}@example.org`, pw = H.PW()
    const r = await H.portalJoin(H.urls(keepBase).S, email, pw, H.full); assert.equal(r.status, 200, r.text.slice(0, 200))
    const id = await H.waitMp(email); return { email, pw, id, userId: id.metadata_public.mp_login }
  }
  const victim = await mk('victim'), attacker = await mk('attacker')

  // an auth app with no keys configured
  const bareAuth = await ctx.startNext('auth-bare', 'auth', { ...ctx.authEnv(), INTERNAL_API_KEY: '', TOKEN_HOOK_API_KEY: '' })

  for (const m of ctx.modes) {
    const base = `http://127.0.0.1:${m.proxy.port}`, { U, S } = H.urls(base), port = m.proxy.port
    const check = chk(ctx, m.name)

    // ---------------- registration
    await check('A1 portal join cannot set projects/userId: caller values are dropped, server userId used (200, neutralised, not refused)', async () => {
      const email = `a1-${H.uniq()}@example.org`
      const r = await H.portalJoin(S, email, H.PW(), { projects: [{ id: 'default', userId: victim.userId }], userId: victim.userId, id: 'default', ...H.full })
      assert.equal(r.status, 200, r.status + r.text.slice(0, 200))
      const i = await H.waitMp(email); const p = i.traits.projects
      assert.equal(p.length, 1); assert.equal(p[0].id, 'paprka'); assert.notEqual(p[0].userId, victim.userId); assert.equal(i.metadata_public.mp_login, p[0].userId)
      assert.deepEqual(i.metadata_public.roles, ['paprka:ROLE_PARTICIPANT'])
      return `traits.projects[0]=${p[0].id}/${p[0].userId.slice(0, 8)}…`
    })
    await check('A2 portal join into a closed study (default) -> 403, unknown study -> 404, nothing created', async () => {
      const e1 = `a2-${H.uniq()}@example.org`, e2 = `a2-${H.uniq()}@example.org`
      const closed = await H.portalJoin(S, e1, H.PW(), H.full, 'default'), unknown = await H.portalJoin(S, e2, H.PW(), H.full, 'nosuch')
      assert.equal(closed.status, 403); assert.equal(unknown.status, 404)
      assert.equal(await H.byEmail(e1), undefined); assert.equal(await H.byEmail(e2), undefined)
    })
    const regVariants = [
      ['projects array', { projects: [{ id: 'default', userId: 'victim' }] }], ['projects []', { projects: [] }], ['projects null', { projects: null }], ['userId', { userId: victim.userId }],
      ['unicode-escaped key', '{"proj\\u0065cts":[{"id":"default"}]}'], ['projects:0', { projects: 0 }], ['projects:false', { projects: false }],
    ]
    for (const prefix of ['/api/ory/registration', '/api/ory/registration/', '//api/ory/registration']) {
      await check(`A3 ${prefix}: traits.projects / userId -> 400, no identity`, async () => {
        const out = []
        for (const [label, traits] of regVariants) {
          const email = `a3-${H.uniq()}@example.org`, jar = new Jar()
          const f = (await j(`${KP}/self-service/registration/browser`, { jar })).json
          const body = typeof traits === 'string' ? `{"email":"${email}","password":"${H.PW()}","csrf_token":"${H.csrf(f)}","traits":${traits}}` : { email, password: H.PW(), csrf_token: H.csrf(f), traits }
          const r = await H.rawFollow(port, `/study/auth${prefix}?flow=${f.id}`, { method: 'POST', jar, headers: { 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
          out.push(`${label}:${r.chain}`)
          // 400 from the handler; or Next's 308 normalisation whose target a stripping ingress cannot route (404): never processed.
          assert.ok(r.status === 400 || (r.chain.includes('308') && r.status === 404), `${label} -> ${r.chain} ${r.text.slice(0, 150)}`)
          assert.equal(await H.byEmail(email), undefined, label + ' created an identity')
        }
        return out.join(' ')
      })
    }
    await check('A4 internal join (key holder only) refuses projects/userId in traits; no key -> 401/404', async () => {
      const body = { email: `a4-${H.uniq()}@example.org`, password: H.PW(), traits: { id: 'paprka', userId: 'victim' } }
      const direct = await j(`http://127.0.0.1:${ctx.authPort}/api/internal/study/paprka/join`, { method: 'POST', headers: { 'x-internal-api-key': KEY }, body })
      assert.equal(direct.status, 400, direct.text)
      const viaProxy = await j(`${U}/api/internal/study/paprka/join`, { method: 'POST', body })
      assert.ok([401, 404].includes(viaProxy.status), String(viaProxy.status))
      return `with key ${direct.status}; through proxy without key ${viaProxy.status}`
    })
    // direct Kratos public: the app-level 400 cannot apply
    await check('A5 DIRECT Kratos public registration with traits.projects -> must be refused', async () => {
      const email = `a5-${H.uniq()}@example.org`, jar = new Jar(); const uid = 'a5-login-' + H.uniq()
      const f = (await j(`${KP}/self-service/registration/browser`, { jar })).json
      const r = await j(`${KP}/self-service/registration?flow=${f.id}`, { jar, method: 'POST', body: { method: 'password', password: H.PW(), csrf_token: H.csrf(f), traits: { email, projects: [{ id: 'default', userId: uid }] } } })
      const i = await H.byEmail(email); const meta = i && (await H.waitMp(email))
      const detail = `Kratos ${r.status}; identity ${i ? 'CREATED' : 'none'}; metadata_public ${JSON.stringify(meta?.metadata_public ?? null)}`
      assert.ok(!i || !meta.metadata_public?.mp_login, 'enrolled into a closed study (default) as ' + meta?.metadata_public?.mp_login + ' bypassing portal/app checks: ' + detail)
      return detail
    })
    await check('A6 DIRECT Kratos public registration reusing a victim userId -> no impersonation (MP refuses duplicate login)', async () => {
      const email = `a6-${H.uniq()}@example.org`, jar = new Jar()
      const f = (await j(`${KP}/self-service/registration/browser`, { jar })).json
      const r = await j(`${KP}/self-service/registration?flow=${f.id}`, { jar, method: 'POST', body: { method: 'password', password: H.PW(), csrf_token: H.csrf(f), traits: { email, projects: [{ id: 'paprka', userId: victim.userId }] } } })
      const i = await H.waitMp(email)
      assert.ok(!i?.metadata_public?.mp_login, 'second identity got mp_login ' + i?.metadata_public?.mp_login)
      return `Kratos ${r.status}; mp_login ${i?.metadata_public?.mp_login ?? 'none'} (MP stub rejects duplicate login)`
    })
    await check('A7 identity without mp_login (what A5/A6 leave when MP does not enrol): not_enrolled, no projects in summary', async () => {
      const email = `a7-${H.uniq()}@example.org`, pw = H.PW(), jar0 = new Jar()
      const f = (await j(`${KP}/self-service/registration/browser`, { jar: jar0 })).json
      await j(`${KP}/self-service/registration?flow=${f.id}`, { jar: jar0, method: 'POST', body: { method: 'password', password: pw, csrf_token: H.csrf(f), traits: { email, projects: [{ id: 'victimstudy', userId: 'forged-' + H.uniq() }] } } })
      const jar = await H.appLogin(U, email, pw)
      const o = await H.oauthStart(); const l = await H.loginAccept(U, o.lc, jar)
      assert.equal(l.status, 403); assert.equal(l.json.error.type, 'not_enrolled')
      const sum = await j(`http://127.0.0.1:${ctx.authPort}/api/internal/session`, { jar, headers: { 'x-internal-api-key': KEY } })
      assert.deepEqual(sum.json.projects, []); assert.equal(sum.json.userId, undefined)
      const st = await j(`${S}/api/study/victimstudy/status`, { jar }); assert.notEqual(st.json, 'enrolled')
      return `login accept ${l.status}, summary projects=[] userId=undefined`
    })
    await check('A8 traits tampered via Kratos settings (userId := victim) never changes the Hydra subject or summary userId', async () => {
      const jar = await H.kratosLogin(attacker.email, attacker.pw)
      const f = (await j(`${KP}/self-service/settings/browser`, { jar })).json
      assert.ok(f.ui, 'settings flow: ' + JSON.stringify(f).slice(0, 200))
      const t = structuredClone((await H.identity(attacker.email)).traits); t.projects[0].userId = victim.userId; t.projects.push({ id: 'default', userId: victim.userId })
      const r = await j(`${KP}/self-service/settings?flow=${f.id}`, { jar, method: 'POST', body: { method: 'profile', csrf_token: H.csrf(f), traits: t } })
      assert.equal(r.status, 200, 'premise: Kratos allows editing traits ' + r.text.slice(0, 120))
      const tok = await H.oauthFull(U, jar)
      assert.equal(tok.id.sub, attacker.userId); assert.equal((tok.access.ext ?? tok.access).user_name, attacker.userId)
      const sum = await j(`http://127.0.0.1:${ctx.authPort}/api/internal/session`, { jar, headers: { 'x-internal-api-key': KEY } })
      assert.equal(sum.json.userId, attacker.userId); assert.deepEqual(sum.json.projects.map((p) => p.id), ['paprka'])
      assert.ok(sum.json.projects.every((p) => p.userId === attacker.userId))
      await H.patchIdentity((await H.byEmail(attacker.email)).id, [{ op: 'replace', path: '/traits/projects', value: [{ id: 'paprka', userId: attacker.userId, name: 'PAPrKA' }] }])
    })

    // ---------------- consent
    await check('B1 consent with extra scope: granted scope = requested ∩ asked; odd grantScope shapes never 500', async () => {
      const jar = await H.appLogin(U, victim.email, victim.pw)
      const r = await H.oauthFull(U, jar, { scope: 'openid PROJECT.READ', grant: ['openid', 'PROJECT.READ', 'SUBJECT.DELETE', 'admin', '*'] })
      assert.equal(r.tok.scope, 'openid PROJECT.READ'); assert.deepEqual((r.access.ext ?? r.access).scope, ['openid', 'PROJECT.READ'])
      const out = []
      for (const grant of [null, 'openid', 5, {}, [null, 7, {}], []]) {
        const o = await H.oauthStart('openid PROJECT.READ'); const l = await H.loginAccept(U, o.lc, jar); const cc = await H.consentChallenge(o, l.json.redirect_to)
        const c = await H.consentPost(U, cc, jar, { consentAction: 'accept', grantScope: grant }); out.push(c.status)
        assert.ok(c.status < 500, `grantScope ${JSON.stringify(grant)} -> ${c.status} ${c.text.slice(0, 100)}`)
      }
      return `scope=${r.tok.scope}; odd grantScope statuses ${out}`
    })
    await check('B2 consent for a different subject: attacker accept/reject -> 403, anonymous -> 403, victim still can answer', async () => {
      const vj = await H.appLogin(U, victim.email, victim.pw), aj = await H.appLogin(U, attacker.email, attacker.pw)
      const o = await H.oauthStart(); const l = await H.loginAccept(U, o.lc, vj); const cc = await H.consentChallenge(o, l.json.redirect_to)
      const res = {}
      for (const action of ['accept', 'reject']) res[action] = (await H.consentPost(U, cc, aj, { consentAction: action, grantScope: ['openid'] })).status
      res.anon = (await H.consentPost(U, cc, new Jar(), { consentAction: 'accept', grantScope: ['openid'] })).status
      assert.deepEqual(Object.values(res), [403, 403, 403], JSON.stringify(res))
      const ok = await H.consentPost(U, cc, vj, { consentAction: 'accept', grantScope: ['openid'] }); assert.equal(ok.status, 200)
      const again = await H.consentPost(U, cc, vj, { consentAction: 'accept', grantScope: ['openid'] })
      return `${JSON.stringify(res)}; victim ${ok.status}; replay of an answered challenge -> ${again.status}`
    })
    await check('B3 login accept: body cannot choose the subject (always the session owner); unknown challenge handled', async () => {
      const aj = await H.appLogin(U, attacker.email, attacker.pw); const o = await H.oauthStart()
      const l = await H.loginAccept(U, o.lc, aj, { remember: false, subject: victim.userId, subject_override: victim.userId })
      assert.equal(l.status, 200); const cc = await H.consentChallenge(o, l.json.redirect_to)
      const creq = (await j(`${HA}/oauth2/auth/requests/consent?consent_challenge=${cc}`)).json
      assert.equal(creq.subject, attacker.userId)
      const bad = await H.loginAccept(U, 'no-such-challenge', aj); assert.ok(bad.status >= 400 && bad.status < 500, 'unknown login challenge -> ' + bad.status)
      const none = await j(`${U}/api/oauth/login/accept`, { jar: aj, method: 'POST', body: {} }); assert.equal(none.status, 400)
      return `unknown challenge -> ${bad.status}`
    })

    // ---------------- redirects
    await check(`C1 login page redirect_to (server-rendered prop): ${CORPUS.length} payloads fall back to /study/`, async () => {
      const bad = []
      for (const p of CORPUS) {
        const r = await j(`${U}/login?redirect_to=${encodeURIComponent(p)}`, { headers: { accept: 'text/html' } })
        const m = r.text.match(/redirectTo\\?":\\?"((?:[^"\\]|\\.)*?)\\?"/); const got = m?.[1]
        if (r.status !== 200 || got === undefined || !(SAFE_FALLBACK.test(got) || H.staysOnSite(got))) bad.push(`${JSON.stringify(p)} -> ${r.status} ${JSON.stringify(got)}`)
      }
      const same = await j(`${U}/login?redirect_to=${encodeURIComponent('/study/paprka/portal?x=1')}`, { headers: { accept: 'text/html' } })
      assert.match(same.text, /redirectTo\\?":\\?"\/study\/paprka\/portal\?x=1/, 'a legitimate same-origin target must be kept')
      assert.deepEqual(bad, [])
    })
    for (const kind of ['recovery', 'verification', 'settings']) {
      await check(`C2 ${kind}/browser?return_to: evil targets refused or neutral by Kratos (allowed_return_urls)`, async () => {
        const bad = []; const jar = kind === 'settings' ? await H.appLogin(U, victim.email, victim.pw) : new Jar()
        for (const p of CORPUS.filter((x) => /evil|Injected/.test(x))) {
          const r = await j(`${U}/api/ory/${kind}/browser?return_to=${encodeURIComponent(p)}`, { jar })
          const rt = r.json?.return_to
          const refused = r.status >= 400 && r.status < 500
          const sameOrigin = r.status === 200 && (rt === undefined || rt === '' || /^http:\/\/localhost:47174\/study\/auth\//.test(rt))
          if (!(refused || sameOrigin) || /evil/.test(rt ?? '')) bad.push(`${JSON.stringify(p)} -> ${r.status} return_to=${rt}`)
        }
        assert.deepEqual(bad, [])
      })
    }
    await check('C3 connect/rsa redirect_uri: every payload yields a same-origin /study return_to (never evil)', async () => {
      const jar = await H.appLogin(U, victim.email, victim.pw); jar.c.sep_access_token = 'sep-token'; const bad = []
      for (const p of [...CORPUS, '/study/paprka/portal/connect?success=Oura', '/foo']) {
        const r = await j(`${S}/api/connect/rsa?device=Oura&redirect_uri=${encodeURIComponent(p)}`, { jar })
        const loc = r.headers.get('location'); const rt = loc && new URL(loc).searchParams.get('return_to')
        if (r.status !== 307 || !rt || !/^\/study\/[^/\\]/.test(rt) || !H.staysOnSite(rt)) bad.push(`${JSON.stringify(p)} -> ${r.status} return_to=${JSON.stringify(rt)}`)
      }
      assert.deepEqual(bad, [])
    })
    await check('C4 legacy compatibility redirects (/study/recovery, /error, /account/settings): always to /study/auth/..., payload stays in the query', async () => {
      const bad = []
      for (const path of ['/recovery', '/error', '/account/settings']) for (const p of CORPUS) {
        const r = await j(`${S}${path}?return_to=${encodeURIComponent(p)}&redirect_to=${encodeURIComponent(p)}&flow=x`, { headers: { accept: 'text/html' } })
        const loc = r.headers.get('location') ?? ''
        if (!/^\/study\/auth\/(recovery|error|account\/settings)\?/.test(loc)) bad.push(`${path} ${JSON.stringify(p)} -> ${r.status} ${loc}`)
        else if (/[?&](return_to|redirect_to)=[^&]*(\/\/|https?:|\\)/.test(loc)) bad.push('unencoded ' + loc)
      }
      assert.deepEqual(bad.slice(0, 5), [])
    })
    await check('C5 portal pages: studyId path segment cannot make the login redirect_to leave the site', async () => {
      const bad = []
      for (const seg of ['%2Fevil.example%2F', '%5Cevil.example', '%2F%2Fevil.example', '..%2F..%2Fevil']) {
        const r = await rawReq(port, `/study/${seg}/portal`)
        const loc = r.location ?? ''
        const rt = new URL(loc, 'http://x').searchParams.get('redirect_to')
        if (r.status >= 300 && r.status < 400 && rt && !/^\/study\/[^/\\]/.test(rt)) bad.push(`${seg} -> ${loc}`)
        if (r.status >= 300 && r.status < 400 && !/^\/study\//.test(loc)) bad.push(`${seg} leaves: ${loc}`)
      }
      assert.deepEqual(bad, [])
    })
    note(ctx, m.name, 'C6 logout?return_to and oauth-login redirects are client-side (router.push / location.replace)', 'checked in a real browser, see report; the helper safeRedirectPath is shared with C1/C3')

    // ---------------- /api/internal from outside
    await check('D1 /api/internal/* from outside, no key / wrong key / empty key / key in query, every prefix and encoding variant: never 2xx, never 5xx', async () => {
      const aj = await H.appLogin(U, victim.email, victim.pw)
      const table = {}; const bad = []; const reach = new Set()
      for (const prefix of PREFIXES) for (const [method, p] of INTERNAL) for (const v of VARIANTS(p)) {
        for (const [kname, headers] of [['nokey', {}], ['wrong', { 'x-internal-api-key': 'wrong-key' }], ['emptykey', { 'x-internal-api-key': '' }], ['prefix-of-key', { 'x-internal-api-key': KEY.slice(0, -1) }], ['query', {}]]) {
          const path = prefix + v + (kname === 'query' ? (v.includes('?') ? '&' : '?') + 'x-internal-api-key=' + KEY : '')
          const r = await H.rawFollow(port, path, { method, headers, jar: aj, body: method === 'GET' ? undefined : '{}', timeout: 15000 })
          const k = `${r.status}`; table[k] = (table[k] ?? 0) + 1
          if (r.status === 401 && kname === 'nokey' && reach.size < 6) reach.add(`${method} ${path} (${r.chain})`)
          if (r.status >= 200 && r.status < 300) bad.push(`${method} ${path} ${kname} -> ${r.status} ${r.text.slice(0, 80)}`)
          if (r.status >= 500) bad.push(`5xx ${method} ${path} ${kname} -> ${r.status}`)
        }
      }
      assert.deepEqual(bad.slice(0, 8), [], `${bad.length} bad`)
      return `status histogram over ${Object.values(table).reduce((a, b) => a + b)} requests (redirects followed): ${JSON.stringify(table)}; reached the key check (401) e.g. ${[...reach].slice(0, 4).join(' | ')}`
    })
    await check(`D2 what the key reaches from outside (${m.name}): /study/auth/api/internal/session with the key`, async () => {
      const aj = await H.appLogin(U, victim.email, victim.pw)
      const r = await rawReq(port, '/study/auth/api/internal/session', { headers: { 'x-internal-api-key': KEY }, jar: aj })
      if (m.name === 'strip') assert.equal(r.status, 200, 'expected reachable behind a stripping ingress, got ' + r.status)
      else assert.equal(r.status, 404)
      const j2 = await rawReq(port, '/study/auth/api/internal/study/default/join', { method: 'POST', headers: { 'x-internal-api-key': KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: `d2-${H.uniq()}@example.org`, password: H.PW(), traits: { id: 'default' } }) })
      return `session ${r.status}; join into closed study 'default' with key only ${j2.status}${j2.status === 200 ? ' (portal closed-study check bypassed by a key holder)' : ''}`
    })
    await check('D3 portal does not expose /api/internal at all (/study/api/internal/*)', async () => {
      for (const p of ['/study/api/internal/session', '/study/api/internal/study/paprka/join']) { const r = await rawReq(port, p, { headers: { 'x-internal-api-key': KEY } }); assert.ok([404, 405].includes(r.status), p + ' -> ' + r.status) }
    })
    if (m.name === 'keep') await check('D4 auth app without INTERNAL_API_KEY: internal API 503 even with a key; without TOKEN_HOOK_API_KEY the hook is 401', async () => {
      const a = await j(`http://127.0.0.1:${bareAuth}/api/internal/session`, { headers: { 'x-internal-api-key': KEY } })
      const b = await j(`http://127.0.0.1:${bareAuth}/api/internal/session`, { headers: { 'x-internal-api-key': '' } })
      const c = await j(`http://127.0.0.1:${bareAuth}/api/token-hook`, { method: 'POST', headers: { authorization: 'Bearer ' }, body: {} })
      const d = await j(`http://127.0.0.1:${bareAuth}/api/token-hook`, { method: 'POST', body: {} })
      assert.equal(a.status, 503); assert.equal(b.status, 503); assert.equal(c.status, 401); assert.equal(d.status, 401)
      return `key ${a.status}, empty ${b.status}, hook(empty bearer) ${c.status}, hook(none) ${d.status}`
    })

    // ---------------- token hook
    await check('E1 token hook (portal /study/api/token-hook and auth /study/auth/api/token-hook): no/wrong key -> 401', async () => {
      const body = { session: { extra: { kratos_id: victim.id.id } }, request: { client_id: 'SEP', granted_scopes: ['PROJECT.READ'], grant_types: ['refresh_token'] } }
      const out = []
      for (const url of ['/study/api/token-hook', '/study/auth/api/token-hook']) {
        for (const [label, headers] of [['none', {}], ['empty', { authorization: '' }], ['Bearer-empty', { authorization: 'Bearer ' }], ['wrong', { authorization: 'Bearer wrong' }], ['wrong-same-length', { authorization: 'Bearer ' + 'x'.repeat(HOOK_KEY.length) }],
          ['key-prefix', { authorization: 'Bearer ' + HOOK_KEY.slice(0, -1) }], ['key+x', { authorization: 'Bearer ' + HOOK_KEY + 'x' }], ['lowercase-bearer', { authorization: 'bearer ' + HOOK_KEY }], ['internal key', { authorization: 'Bearer ' + KEY }], ['x-internal-api-key', { 'x-internal-api-key': KEY }]]) {
          const r = await rawReq(port, url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })
          if (url.includes('auth') || label === 'none') out.push(`${label}:${r.status}`)
          assert.equal(r.status, 401, `${url} ${label} -> ${r.status}`)
        }
        const g = await rawReq(port, url, { method: 'GET', headers: { authorization: 'Bearer ' + HOOK_KEY } }); assert.equal(g.status, 405, 'GET -> ' + g.status)
      }
      return out.join(' ')
    })
    await check('E2 token hook with the right key: claims for the identity; malformed/odd bodies never 5xx', async () => {
      const mkb = (id) => ({ session: { extra: { kratos_id: id } }, request: { client_id: 'SEP', granted_scopes: ['PROJECT.READ'], grant_types: ['refresh_token'] } })
      const post = (url, body, auth = 'Bearer ' + HOOK_KEY) => rawReq(port, url, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
      const ok = await post('/study/api/token-hook', mkb(victim.id.id)); assert.equal(ok.status, 200, ok.text); assert.equal(ok.json.session.access_token.user_name, victim.userId)
      const raw = await post('/study/auth/api/token-hook', mkb(victim.id.id), HOOK_KEY)
      const res = { 'no-bearer-prefix': raw.status }
      const bad = []
      for (const [label, url, body] of [['bad json', '/study/api/token-hook', '{not json'], ['missing id', '/study/api/token-hook', { session: {}, request: { client_id: 'x', grant_types: [] } }],
        ['unknown id', '/study/api/token-hook', mkb('00000000-0000-0000-0000-000000000000')], ['path-ish id', '/study/api/token-hook', mkb('../admin/identities')], ['array id', '/study/api/token-hook', mkb(['a'])], ['object id', '/study/api/token-hook', mkb({ a: 1 })],
        ['no request', '/study/api/token-hook', {}], ['null body', '/study/api/token-hook', 'null'], ['client_credentials', '/study/api/token-hook', { request: { client_id: 'c', grant_types: ['client_credentials'], granted_scopes: ['x'] } }]]) {
        const r = await post(url, body); res[label] = r.status
        if (r.status >= 500 || r.status === 0) bad.push(`${label} -> ${r.status} ${r.text.slice(0, 100)}`)
      }
      assert.deepEqual(bad, [], JSON.stringify(res))
      return JSON.stringify(res)
    })
  }
}
