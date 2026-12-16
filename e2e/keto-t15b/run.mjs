// Task 15b real-service tests: both built apps (next start) against real Kratos v1.3.0 and Hydra v2.2.0,
// an MP webhook stub, backend/RSA stubs and an ingress-mimicking proxy, in two proxy modes (keep prefix / strip
// /study/auth). Writes results.json next to this file; exit code 1 when a hard FAIL was recorded.
// Run via run.sh (compose up, node run.mjs, compose down). Apps must be built first.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {
  dir, KP, KA, HP, HA, KEY, HOOK_KEY, sleep, j, rawReq, Jar, start, startNext, stopAll, closeAllServers, dc, waitFor, freePort,
  startMpStub, mp, stubs, stopStub, startBackendStub, backend, startRsaStub, rsa, startBlackHole, startProxy, LOGS,
} from './lib.mjs'
import { journey, attacks, outages, delegate } from './scenarios.mjs'

const only = process.argv[2] // e.g. "1", "2", "3", "4"
const results = []
const ctx = { results, only }
ctx.rec = (scenario, mode, name, verdict, detail = '') => {
  results.push({ scenario, mode, name, verdict, detail: String(detail).replace(/\s+/g, ' ').slice(0, 700) })
  console.log(`${verdict.padEnd(4)} S${scenario} [${mode}] ${name}  ${String(detail).replace(/\s+/g, ' ').slice(0, 300)}`)
}
process.on('exit', () => { stopAll(); closeAllServers() })
process.on('SIGINT', () => process.exit(130))

// ---------- stack
const mpPort = await startMpStub()
const backendPort = await startBackendStub(await freePort())
const rsaPort = await startRsaStub(await freePort())
const BACKEND = `http://127.0.0.1:${backendPort}`, RSA = `http://127.0.0.1:${rsaPort}`
const SEP_REDIRECT = 'http://localhost:47244/study/cb'
Object.assign(ctx, { mpPort, backendPort, rsaPort, SEP_REDIRECT, BACKEND, RSA })

const authEnv = (o = {}) => ({
  BASEPATH: 'study', KRATOS_URL: KP, KRATOS_ADMIN_URL: KA, HYDRA_ADMIN_URL: HA, HYDRA_PUBLIC_URL: HP,
  NEXT_PUBLIC_HYDRA_PUBLIC_URL: 'http://localhost:47242', INTERNAL_API_KEY: KEY, TOKEN_HOOK_API_KEY: HOOK_KEY,
  PLATFORM_BACKEND_URL: BACKEND, SEP_CLIENT_ID: 'SEP', SEP_CLIENT_SECRET: 'sep-secret-0123456789', NEXT_PUBLIC_SEP_REDIRECT_URI: SEP_REDIRECT, ...o,
})
const portalEnv = (authPort, mode, o = {}) => ({
  BASEPATH: 'study', BACKEND_MODE: mode, AUTH_INTERNAL_URL: `http://127.0.0.1:${authPort}`, INTERNAL_API_KEY: KEY,
  STUDY_DEFINITION_REPOSITORY: 'LOCAL', RSA_BACKEND_URL: RSA, RSA_FRONTEND_URL: 'http://rsa.example', PLATFORM_BACKEND_URL: BACKEND, ...o,
})
ctx.authEnv = authEnv; ctx.portalEnv = portalEnv

// SEP client for the portal's token step
await j(`${HA}/clients`, { method: 'POST', body: { client_id: 'SEP', client_secret: 'sep-secret-0123456789', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'],
  redirect_uris: [SEP_REDIRECT], scope: 'openid offline SOURCETYPE.READ PROJECT.READ SUBJECT.READ SUBJECT.UPDATE SUBJECT.CREATE', audience: ['res_restAuthorizer'], token_endpoint_auth_method: 'client_secret_basic' } })

const authPort = await startNext('auth', 'auth', authEnv())
const portalPort = await startNext('portal-direct', 'portal', portalEnv(authPort, 'direct'))
const portalDelegatePort = await startNext('portal-delegate', 'portal', portalEnv(authPort, 'delegate'))
Object.assign(ctx, { authPort, portalPort, portalDelegatePort, startNext, startBlackHole, waitFor, freePort, startProxy })

// The ingress, in the two modes. The "keep" proxy on 47244 is where Hydra and Kratos are configured to send browsers.
const keep = await startProxy({ strip: false, authPort, portalPort, port: 47244 })
const strip = await startProxy({ strip: true, authPort, portalPort })
const keepD = await startProxy({ strip: false, authPort, portalPort: portalDelegatePort })
const stripD = await startProxy({ strip: true, authPort, portalPort: portalDelegatePort })
ctx.modes = [
  { name: 'keep', proxy: keep, delegate: keepD },
  { name: 'strip', proxy: strip, delegate: stripD },
]

if (only === 'serve') { // bring the stack up and wait, for manual/browser checks
  const { journey: _j } = await import('./scenarios.mjs'); console.log(`SERVE keep=${keep.port} strip=${strip.port}`)
  const H = await import('./helpers.mjs'); const email = 'browser-user@example.org', pw = 'Browser-pw-12345-xK9!'
  await H.portalJoin(H.urls(`http://127.0.0.1:${keep.port}`).S, email, pw, H.full); await H.waitMp(email)
  console.log('SERVE-READY'); await sleep(900000); process.exit(0)
}
if (only === 'smoke') { // fix-round smoke: the journey behind the keep proxy, plus R82 behind the stripping proxy
  await journey({ ...ctx, only: '1', modes: ctx.modes.filter((x) => x.name === 'keep') })
  for (const [method, p] of [['GET', '/study/auth/api/internal/session'], ['POST', '/study/auth/api/internal/study/default/join'], ['GET', '/api/internal/session']]) {
    const r = await rawReq(strip.port, p, { method, headers: { 'x-internal-api-key': KEY, 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined })
    ctx.rec('R82', 'strip', `${method} ${p} with the key through the stripping proxy -> 404`, r.status === 404 ? 'PASS' : 'FAIL', `${r.status}`)
  }
  const direct = await j(`http://127.0.0.1:${authPort}/api/internal/session`, { headers: { 'x-internal-api-key': KEY } })
  ctx.rec('R82', '-', 'direct call (no proxy headers) still reaches the internal API (401/403 without a session, not 404)', [401, 403].includes(direct.status) ? 'PASS' : 'FAIL', `${direct.status}`)
  fs.writeFileSync(path.join(dir, 'results-smoke.json'), JSON.stringify(results, null, 1))
  const fails = results.filter((r) => r.verdict === 'FAIL')
  console.log(`\nSUMMARY ${results.length} checks, ${fails.length} FAIL`)
  process.exit(fails.length ? 1 : 0)
}
const run = async (n, f) => { if (!only || only === String(n)) { try { await f(ctx) } catch (e) { ctx.rec(n, '-', 'scenario crashed', 'FAIL', e.stack ?? e) } } }
await run(1, journey)
await run(2, attacks)
await run(4, delegate)
await run(3, outages) // last: stops and restarts containers

// PII in the server logs of every app instance started here (emails, passwords, tokens, keys)
if (!only) for (const f of fs.readdirSync(LOGS).filter((x) => x.endsWith('.log'))) {
  const txt = fs.readFileSync(path.join(LOGS, f), 'utf8')
  const hits = { emails: (txt.match(/[\w.+-]+@example\.org/g) ?? []).length, passwords: (txt.match(/Pw-[a-z0-9]+-[a-z0-9]+-xK9!/g) ?? []).length, jwts: (txt.match(/eyJ[\w-]{10,}\.[\w-]{10,}\./g) ?? []).length, keys: (txt.match(new RegExp(`${KEY}|${HOOK_KEY}`, 'g')) ?? []).length }
  ctx.rec('L', '-', `server log ${f}: no emails, passwords, JWTs or API keys`, Object.values(hits).some(Boolean) ? 'FAIL' : 'PASS', `${txt.split('\n').length} lines; ${JSON.stringify(hits)}`)
}
fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 1))
const fails = results.filter((r) => r.verdict === 'FAIL')
console.log(`\nSUMMARY ${results.length} checks, ${fails.length} FAIL, ${results.filter((r) => r.verdict === 'NOTE').length} NOTE`)
for (const f of fails) console.log(`  FAIL S${f.scenario} [${f.mode}] ${f.name}: ${f.detail.slice(0, 200)}`)
process.exit(fails.length ? 1 : 0)
