// Scenario 3: dependencies stopped or hung. Every request that needs the broken dependency must answer 503 within
// about 10 s; a 500, a hang, or an answer that hides the outage (403/404/200) is recorded.
import assert from 'node:assert/strict'
import { KP, KA, HP, HA, KEY, HOOK_KEY, j, Jar, sleep, dc, waitFor, stopStub, startBackendStub, startRsaStub, startMpStub, startBlackHole, startFaultServer, pool } from './lib.mjs'
import * as H from './helpers.mjs'

const LIMIT = 12500 // 10 s deadline plus scheduling slack

/** Every route a participant's browser or Hydra can reach, with the dependencies it needs. */
function probes(t) {
  const { U, S, A, sj, lj, kid } = t
  const get = (url, jar = sj, headers) => () => j(url, { jar, headers, timeout: 30000 })
  const post = (url, body, jar = sj, headers) => () => j(url, { jar, method: 'POST', body, headers, timeout: 30000 })
  const ik = { 'x-internal-api-key': KEY }
  const hook = { session: { extra: { kratos_id: kid } }, request: { client_id: 'SEP', granted_scopes: ['PROJECT.READ'], grant_types: ['refresh_token'] } }
  const hk = { authorization: 'Bearer ' + HOOK_KEY }
  const page = (url, jar = new Jar()) => () => j(url, { jar, headers: { accept: 'text/html' }, timeout: 30000 })
  const K = ['kratos'], KH = ['kratos', 'hydra']
  const PK = ['auth', 'kratos']
  return [
    // ---- auth app, public routes
    ['auth GET ory/login/browser', K, get(`${U}/api/ory/login/browser`, new Jar())],
    ['auth GET ory/registration/browser', K, get(`${U}/api/ory/registration/browser`, new Jar())],
    ['auth GET ory/whoAmI', K, get(`${U}/api/ory/whoAmI`)],
    ['auth GET ory/login/flows', K, get(`${U}/api/ory/login/flows?flow=x`, new Jar())],
    ['auth POST ory/login', K, post(`${U}/api/ory/login?flow=x`, { email: 'a@b.co', password: 'x', csrf_token: 'y' }, new Jar())],
    ['auth POST ory/registration', K, post(`${U}/api/ory/registration?flow=x`, { email: 'a@b.co', password: 'x', csrf_token: 'y', traits: {} }, new Jar())],
    ['auth GET ory/recovery/browser', K, get(`${U}/api/ory/recovery/browser`, new Jar())],
    ['auth GET ory/verification/browser', K, get(`${U}/api/ory/verification/browser`, new Jar())],
    ['auth GET ory/settings/browser', K, get(`${U}/api/ory/settings/browser`)],
    ['auth POST api/auth/logout', K, post(`${U}/api/auth/logout`, {}, lj)],
    ['auth POST oauth/login/accept', KH, post(`${U}/api/oauth/login/accept?login_challenge=x`, { remember: false })],
    ['auth POST oauth/consent', KH, post(`${U}/api/oauth/consent?consent_challenge=x`, { consentAction: 'accept', grantScope: ['openid'] })],
    // R66: reading a consent request needs the session it was issued to, so it needs Kratos too.
    ['auth GET oauth/consent', KH, get(`${U}/api/oauth/consent?consent_challenge=x`)],
    ['auth POST token-hook', K, post(`${U}/api/token-hook`, hook, new Jar(), hk)],
    ['auth GET api/health', [], get(`${U}/api/health`, new Jar())],
    // ---- auth app, internal API (called by the portal; direct on the auth app's own port)
    ['auth internal GET session', K, get(`${A}/api/internal/session`, sj, ik)],
    ['auth internal GET study/status', K, get(`${A}/api/internal/study/paprka/status`, sj, ik)],
    ['auth internal GET study/tasks', K, get(`${A}/api/internal/study/paprka/tasks`, sj, ik)],
    ['auth internal GET study/tasks/connect', K, get(`${A}/api/internal/study/paprka/tasks/connect`, sj, ik)],
    ['auth internal PUT study/tasks/connect', K, () => j(`${A}/api/internal/study/paprka/tasks/connect`, { jar: sj, method: 'PUT', body: { a: 1 }, headers: ik })],
    ['auth internal GET study/consent', K, get(`${A}/api/internal/study/paprka/consent`, sj, ik)],
    ['auth internal POST study/join', [...K, 'backend'], post(`${A}/api/internal/study/paprka/join`, { email: `o-${H.uniq()}@example.org`, password: H.PW(), traits: { id: 'paprka' } }, new Jar(), ik)],
    ['auth internal POST oauth/authorize', KH, post(`${A}/api/internal/oauth/authorize?client=sep`, undefined, sj, ik)],
    ['auth internal POST logout', K, post(`${A}/api/internal/logout`, undefined, lj, ik)],
    // ---- auth pages (server-rendered)
    ['auth page /login', [], page(`${U}/login`)],
    ['auth page /consent', [], page(`${U}/consent?consent_challenge=x`)],
    ['auth page /oauth-login', [], page(`${U}/oauth-login?login_challenge=x`)],
    // ---- portal
    ['portal GET study/status', PK, get(`${S}/api/study/paprka/status`)],
    ['portal GET study/tasks/status', PK, get(`${S}/api/study/paprka/tasks/status`)],
    ['portal GET study/tasks/connect', PK, get(`${S}/api/study/paprka/tasks/connect`)],
    ['portal POST study/tasks/connect', PK, post(`${S}/api/study/paprka/tasks/connect`, { a: 1 })],
    ['portal GET study/consent', PK, get(`${S}/api/study/paprka/consent`)],
    ['portal POST study/join', [...PK, 'backend'], post(`${S}/api/study/paprka/join`, { email: `o-${H.uniq()}@example.org`, password: H.PW(), traits: H.full }, new Jar())],
    ['portal POST oauth/authorize?client=sep', [...PK, 'hydra'], post(`${S}/api/oauth/authorize?client=sep`, undefined)],
    ['portal POST api/auth/logout', PK, post(`${S}/api/auth/logout`, {}, lj)],
    ['portal GET connect/rsa', [...PK, 'rsa'], () => { const c = sj.clone(); c.c.sep_access_token = 'sep-token'; return j(`${S}/api/connect/rsa?device=Oura`, { jar: c }) }],
    ['portal POST token-hook', PK, post(`${S}/api/token-hook`, hook, new Jar(), hk)],
    ['portal GET api/health', [], get(`${S}/api/health`, new Jar())],
    ['portal page /paprka/portal', PK, page(`${S}/paprka/portal`, sj)],
  ]
}

const classify = (r, affected) => {
  if (r.status === 0) return ['FAIL', `no answer in ${r.ms} ms`]
  if (affected) {
    if (r.status === 503 && r.ms <= LIMIT) return ['PASS', `503 in ${r.ms} ms`]
    if (r.status === 503) return ['FAIL', `503 but after ${r.ms} ms`]
    // A page cannot answer 503 from a layout; it must say so instead of rendering as if all were well (R80).
    if (r.status === 200 && /reach the sign-in service/.test(r.text) && r.ms <= LIMIT) return ['PASS', `200 outage page in ${r.ms} ms`]
    if (r.status >= 500) return ['FAIL', `${r.status} in ${r.ms} ms ${r.text.slice(0, 80)}`]
    return ['NOTE', `masked: ${r.status} in ${r.ms} ms ${r.text.slice(0, 70)}`]
  }
  return r.status >= 500 || r.ms > LIMIT ? ['FAIL', `unaffected route: ${r.status} in ${r.ms} ms`] : ['PASS', `${r.status} in ${r.ms} ms (not affected)`]
}

async function participant(base) {
  const { U, S } = H.urls(base)
  const email = `o-${H.uniq()}@example.org`, pw = H.PW()
  const r = await H.portalJoin(S, email, pw, H.full); assert.equal(r.status, 200, r.text.slice(0, 200))
  const id = await H.waitMp(email)
  const sj = await H.appLogin(U, email, pw), lj = await H.appLogin(U, email, pw)
  return { sj, lj, kid: id.id, email }
}

async function runProbes(ctx, label, mode, base, outage, authDirect, who) {
  const list = probes({ ...H.urls(base), A: `http://127.0.0.1:${authDirect}`, ...who })
  const res = await pool(list.map(([name, needs, fn]) => async () => ({ name, needs, r: await fn() })), 6)
  const tally = { PASS: 0, FAIL: 0, NOTE: 0 }
  for (const { name, needs, r } of res) {
    const [v, d] = classify(r, needs.some((n) => outage.includes(n)))
    tally[v]++
    if (v !== 'PASS') ctx.rec(3, mode, `${label}: ${name}`, v, d)
    else ctx.results.push({ scenario: 3, mode, name: `${label}: ${name}`, verdict: 'PASS', detail: d })
  }
  const aff = res.filter(({ needs }) => needs.some((n) => outage.includes(n)))
  ctx.rec(3, mode, `${label}: ${list.length} routes probed`, tally.FAIL ? 'FAIL' : 'PASS',
    `dependent routes answering 503 in time: ${aff.filter(({ r }) => r.status === 503 && r.ms <= LIMIT).length}/${aff.length}; ${tally.NOTE} masked, ${tally.FAIL} fail; slowest ${Math.max(...res.map((x) => x.r.ms))} ms`)
}

export async function outages(ctx) {
  const proxyPort = async (strip, authPort, portalPort) => (await ctx.startProxy({ strip, authPort, portalPort })).port

  // ---------- stopped platform-backend / rest-source-auth (connection refused)
  for (const [what, needs, stop, restart] of [
    ['platform-backend stopped', ['backend'], () => stopStub('backend'), () => startBackendStub(ctx.backendPort)],
    ['rest-source-auth stopped', ['rsa'], () => stopStub('rsa'), () => startRsaStub(ctx.rsaPort)],
  ]) for (const m of ctx.modes) {
    const base = `http://127.0.0.1:${m.proxy.port}`
    const who = await participant(base)
    stop(); await sleep(300)
    try {
      await runProbes(ctx, what, m.name, base, needs, ctx.authPort, who)
      if (needs[0] === 'backend') {
        const r = await j(`${H.urls(base).S}/api/study/paprka/join`, { method: 'POST', body: { email: `o-${H.uniq()}@example.org`, password: H.PW(), traits: H.full } })
        ctx.rec(3, m.name, `${what}: direct-mode portal join (asks platform-backend for the project status)`, r.status === 503 ? 'PASS' : 'NOTE', `status ${r.status} in ${r.ms} ms ${r.text.slice(0, 80)} (spec 8.3: a failed status lookup answers "No such project")`)
        const d = await j(`${H.urls(`http://127.0.0.1:${m.delegate.port}`).S}/api/study/paprka/status`, { jar: who.sj })
        ctx.rec(3, m.name, `${what}: delegate-mode portal /api/study/paprka/status`, d.status === 503 ? 'PASS' : 'NOTE', `status ${d.status} in ${d.ms} ms ${d.text.slice(0, 80)}`)
      }
    } finally { await restart(); await sleep(300) }
  }

  // ---------- MP stub stopped / hung: the apps never call MP; Kratos' registration webhook does
  for (const hang of [false, true]) for (const m of ctx.modes) {
    const base = `http://127.0.0.1:${m.proxy.port}`, { U, S } = H.urls(base)
    stopStub('mp'); await sleep(200)
    if (hang) await startBlackHole(47249, 'mp')
    try {
      const email = `mp-${H.uniq()}@example.org`, pw = H.PW()
      const r = await H.portalJoin(S, email, pw, H.full)
      await sleep(hang ? 12000 : 500)
      const i = await H.byEmail(email)
      const id = i && (await H.identity(email))
      let line = `join ${r.status} in ${r.ms} ms; identity ${i ? 'created' : 'absent'}; mp_login ${id?.metadata_public?.mp_login ?? 'none'}`
      let verdict = 'PASS'
      if (i && !id.metadata_public?.mp_login) {
        const jar = await H.appLogin(U, email, pw); const o = await H.oauthStart(); const l = await H.loginAccept(U, o.lc, jar)
        line += `; login accept ${l.status} ${l.json?.error?.type ?? ''}`
        if (l.status !== 403) verdict = 'FAIL'
      }
      if (r.status >= 500 && r.status !== 503) verdict = 'FAIL'
      if (r.ms > LIMIT + 3000) verdict = 'FAIL'
      if (hang && r.status === 503 && i) line += ' (ORPHAN: identity exists although the join answered 503)'
      ctx.rec(3, m.name, `MP stub ${hang ? 'hung' : 'stopped'}: the registration webhook cannot enrol; participant stays not_enrolled`, verdict, line)
    } finally { stopStub('mp'); await sleep(200); await startMpStub() }
  }

  // ---------- hung dependencies: dedicated app instances pointed at black holes
  const bh = {}
  for (const k of ['kratos', 'hydra', 'backend', 'rsa', 'auth']) bh[k] = `http://127.0.0.1:${await startBlackHole()}`
  const f500 = `http://127.0.0.1:${await startFaultServer(500)}`
  const hungAuth = (name, o) => ctx.startNext(name, 'auth', ctx.authEnv(o))
  const portalOf = (name, authPort, mode, o = {}) => ctx.startNext(name, 'portal', ctx.portalEnv(authPort, mode, o))
  const [aK, aH, aK5, aH5] = await Promise.all([hungAuth('auth-hung-kratos', { KRATOS_URL: bh.kratos, KRATOS_ADMIN_URL: bh.kratos }), hungAuth('auth-hung-hydra', { HYDRA_ADMIN_URL: bh.hydra, HYDRA_PUBLIC_URL: bh.hydra }),
    hungAuth('auth-500-kratos', { KRATOS_URL: f500, KRATOS_ADMIN_URL: f500 }), hungAuth('auth-500-hydra', { HYDRA_ADMIN_URL: f500, HYDRA_PUBLIC_URL: f500 })])
  const [pK, pH, pB, pBd, pR, pA, pK5, pH5] = await Promise.all([
    portalOf('portal-hung-kratos', aK, 'direct'), portalOf('portal-hung-hydra', aH, 'direct'),
    portalOf('portal-hung-backend', ctx.authPort, 'direct', { PLATFORM_BACKEND_URL: bh.backend }), portalOf('portal-hung-backend-delegate', ctx.authPort, 'delegate', { PLATFORM_BACKEND_URL: bh.backend }),
    portalOf('portal-hung-rsa', ctx.authPort, 'direct', { RSA_BACKEND_URL: bh.rsa }), portalOf('portal-hung-auth', ctx.authPort, 'direct', { AUTH_INTERNAL_URL: bh.auth }),
    portalOf('portal-500-kratos', aK5, 'direct'), portalOf('portal-500-hydra', aH5, 'direct'),
  ])
  for (const m of ctx.modes) {
    const strip = m.name === 'strip'
    const who = await participant(`http://127.0.0.1:${m.proxy.port}`)
    const run = async (label, outage, authP, portalP) => runProbes(ctx, label, m.name, `http://127.0.0.1:${await proxyPort(strip, authP, portalP)}`, outage, authP, who)
    await run('Kratos hung', ['kratos'], aK, pK)
    await run('Hydra hung', ['hydra'], aH, pH)
    await run('platform-backend hung (portal direct)', ['backend'], ctx.authPort, pB)
    await run('rest-source-auth hung', ['rsa'], ctx.authPort, pR)
    await run('auth app hung (portal to auth)', ['auth'], ctx.authPort, pA)
    await run('Kratos answers 500', ['kratos'], aK5, pK5)
    await run('Hydra answers 500', ['hydra'], aH5, pH5)
    const dj = await j(`${H.urls(`http://127.0.0.1:${await proxyPort(strip, ctx.authPort, pBd)}`).S}/api/study/paprka/status`, { jar: who.sj })
    ctx.rec(3, m.name, 'platform-backend hung: delegate-mode portal /api/study/paprka/status', dj.status === 503 && dj.ms <= LIMIT ? 'PASS' : 'FAIL', `status ${dj.status} in ${dj.ms} ms`)
    const jj = await j(`${H.urls(`http://127.0.0.1:${await proxyPort(strip, ctx.authPort, pB)}`).S}/api/study/paprka/join`, { method: 'POST', body: { email: `h-${H.uniq()}@example.org`, password: H.PW(), traits: H.full } })
    ctx.rec(3, m.name, 'platform-backend hung: direct-mode portal join (project status lookup)', jj.status === 503 ? 'PASS' : 'NOTE', `status ${jj.status} in ${jj.ms} ms ${jj.text.slice(0, 80)} (spec 8.3: failed lookup answers "No such project")`)
  }

  // ---------- Hydra and Kratos stopped (last: both are in-memory, a restart drops their data)
  for (const [what, svc, needs] of [['Hydra stopped', 'hydra', ['hydra']], ['Kratos stopped', 'kratos', ['kratos']]]) for (const m of ctx.modes) {
    const base = `http://127.0.0.1:${m.proxy.port}`
    const who = await participant(base)
    dc('stop', svc); await sleep(500)
    try { await runProbes(ctx, what, m.name, base, needs, ctx.authPort, who) } finally {
      dc('start', svc); await waitFor(svc === 'kratos' ? `${KP}/health/ready` : `${HA.replace('/admin', '')}/health/ready`); await sleep(1500)
      if (svc === 'hydra') await j(`${HA}/clients`, { method: 'POST', body: { client_id: 'SEP', client_secret: 'sep-secret-0123456789', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], redirect_uris: [ctx.SEP_REDIRECT], scope: 'openid offline SOURCETYPE.READ PROJECT.READ SUBJECT.READ SUBJECT.UPDATE SUBJECT.CREATE', audience: ['res_restAuthorizer'], token_endpoint_auth_method: 'client_secret_basic' } })
    }
  }
}
