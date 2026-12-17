// Shared infrastructure for the task 15b real-service tests: process control, HTTP helpers, the MP stub,
// backend/RSA stubs, black holes and the ingress-mimicking reverse proxy. Everything here is started by
// run.mjs and stopped by it; nothing touches processes or containers it did not start.
import http from 'node:http'
import net from 'node:net'
import { spawn, execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

export const dir = path.dirname(fileURLToPath(import.meta.url))
export const root = path.join(dir, '..', '..')
export const LOGS = process.env.T15B_LOGS ?? path.join(dir, 'logs')
fs.mkdirSync(LOGS, { recursive: true })

export const KP = 'http://127.0.0.1:47240', KA = 'http://127.0.0.1:47241/admin'
export const HP = 'http://127.0.0.1:47242', HA = 'http://127.0.0.1:47243/admin'
export const KEY = 'e2e-internal-key-0123456789', HOOK_KEY = 'e2e-hook-key-0123456789'
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---------- processes (only ones started here)
const procs = []
export function start(name, cmd, args, env, cwd = root) {
  const out = fs.openSync(path.join(LOGS, `${name}.log`), 'w')
  const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', out, out], detached: true })
  procs.push(p); return p
}
export function stopAll() { for (const p of procs) { try { process.kill(-p.pid, 'SIGTERM') } catch {} } }
export const servers = []
export function closeAllServers() { for (const s of servers) { try { s.close(); s.closeAllConnections?.() } catch {} } }
export const dc = (...a) => execFileSync('docker', ['compose', '-f', path.join(dir, 'compose.yml'), ...a], { stdio: 'ignore' })

export const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)) }) })
export async function waitFor(url, tries = 90) {
  for (let i = 0; i < tries; i++) { try { await fetch(url, { signal: AbortSignal.timeout(2000) }); return } catch {} await sleep(1000) }
  throw new Error('not up: ' + url)
}
export async function startNext(name, app, env) {
  const port = await freePort()
  start(name, 'npx', ['next', 'start', '-p', String(port)], { NODE_ENV: 'production', ...env }, path.join(root, 'apps', app))
  await waitFor(`http://127.0.0.1:${port}/api/health`)
  return port
}

// ---------- HTTP helpers
export class Jar {
  c = {}
  add(res) { for (const s of res.headers.getSetCookie()) { const [kv] = s.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (v === '' || /max-age=0|expires=thu, 01 jan 1970/i.test(s)) delete this.c[k]; else this.c[k] = v } }
  get h() { return Object.entries(this.c).map(([k, v]) => `${k}=${v}`).join('; ') }
  clone() { const j = new Jar(); j.c = { ...this.c }; return j }
}
/** fetch that never throws: status 0 = no answer within `timeout` ms (hang) or network error. */
export async function j(url, { jar, method = 'GET', body, headers = {}, timeout = 30000 } = {}) {
  const t = Date.now()
  try {
    const res = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(timeout),
      headers: { accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(jar?.h ? { cookie: jar.h } : {}), ...headers },
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined })
    jar?.add(res)
    const text = await res.text(); let json; try { json = JSON.parse(text) } catch {}
    return { status: res.status, json, text, headers: res.headers, ms: Date.now() - t }
  } catch (e) { return { status: 0, text: String(e.name), ms: Date.now() - t, headers: new Headers() } }
}
/** Raw request line, so dot segments, %2F and double slashes reach the server unnormalised. */
export function rawReq(port, p, { method = 'GET', headers = {}, body, jar, timeout = 30000 } = {}) {
  return new Promise((resolve) => {
    const t = Date.now()
    const h = { host: `127.0.0.1:${port}`, ...(jar?.h ? { cookie: jar.h } : {}), ...headers }
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: h, timeout }, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => { let json; try { json = JSON.parse(d) } catch {} resolve({ status: res.statusCode, text: d, json, location: res.headers.location, ms: Date.now() - t }) })
    })
    r.on('timeout', () => { r.destroy(); resolve({ status: 0, text: 'timeout', ms: Date.now() - t }) })
    r.on('error', (e) => resolve({ status: 0, text: String(e.code), ms: Date.now() - t }))
    if (body) r.write(body)
    r.end()
  })
}

// ---------- stubs
export const stubs = {}
export const stopStub = (name) => { try { stubs[name].close(); stubs[name].closeAllConnections?.() } catch {} }
const listen = (srv, port = 0) => new Promise((res) => { servers.push(srv); srv.listen(port, '0.0.0.0', () => res(srv.address().port)) })
const readBody = (req) => new Promise((res) => { let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => res(d)) })

/**
 * Stand-in for ManagementPortal's Kratos registration webhook (WebhookResource.createSubject): it trusts
 * traits.projects[0] of the new identity, creates the subject (login = project userId; refused when the project
 * is unknown or the login is taken) and pushes metadata_public the way KratosUserService.buildMetadata does:
 * roles ["<project>:ROLE_PARTICIPANT"], authorities, sources, scope, mp_login.
 */
export const mp = { projects: new Set(['paprka', 'default']), logins: new Set(), calls: [], delayMs: 0, async: false }
export async function startMpStub() {
  const srv = http.createServer(async (req, res) => {
    const raw = await readBody(req)
    let b; try { b = JSON.parse(raw) } catch { return res.writeHead(400).end('{}') }
    const id = b?.identity?.id, p = b?.identity?.traits?.projects?.[0]
    mp.calls.push({ id, project: p?.id, userId: p?.userId })
    if (!id || b.identity.schema_id !== 'subject' || !p?.id || !p?.userId || !mp.projects.has(p.id) || mp.logins.has(p.userId)) return res.writeHead(200).end('{}')
    mp.logins.add(p.userId)
    // Like MP, the metadata push happens inside the webhook, before Kratos' registration call returns.
    const push = async () => {
      for (let i = 0; i < 20; i++) {
        const r = await fetch(`${KA}/identities/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify([{ op: 'add', path: '/metadata_public', value: {
          aud: [], sources: [], roles: [`${p.id}:ROLE_PARTICIPANT`], authorities: ['ROLE_PARTICIPANT'], scope: ['PROJECT.READ', 'SUBJECT.READ'], mp_login: p.userId } }]) }).catch(() => ({ status: 0 }))
        if (r.status === 200) return
        await sleep(100)
      }
    }
    if (mp.async) { res.writeHead(200).end('{}'); await sleep(mp.delayMs); await push() } else { await push(); res.writeHead(200).end('{}') }
  })
  stubs.mp = srv
  return listen(srv, 47249)
}

/** platform-backend stand-in that, like upstream today (R55), only has /projects/{name}/status. */
export const backend = { calls: [], status: { paprka: true, default: false } }
export async function startBackendStub(port = 0) {
  const srv = http.createServer(async (req, res) => {
    backend.calls.push(`${req.method} ${req.url}`); await readBody(req)
    const m = req.url.match(/^\/projects\/([^/]+)\/status$/)
    const reply = (c, b) => res.writeHead(c, { 'content-type': 'application/json' }).end(JSON.stringify(b))
    if (req.method === 'GET' && m && decodeURIComponent(m[1]) in backend.status) return reply(200, { projectName: m[1], acceptingEnrolment: backend.status[m[1]], tags: [] })
    reply(404, { error: 'not found' })
  })
  stubs.backend = srv
  return listen(srv, port)
}
/** rest-source-auth stand-in. */
export const rsa = { calls: [] }
export async function startRsaStub(port = 0) {
  const srv = http.createServer(async (req, res) => {
    const body = await readBody(req); rsa.calls.push({ path: req.url, auth: req.headers.authorization, body: body ? JSON.parse(body) : null })
    const reply = (c, b) => res.writeHead(c, { 'content-type': 'application/json' }).end(JSON.stringify(b))
    if (req.url === '/users') return reply(201, { id: 'rsa-user-1' })
    if (req.url === '/registrations') return reply(201, { token: 't', secret: 's' })
    reply(404, {})
  })
  stubs.rsa = srv
  return listen(srv, port)
}
/** Accepts connections and never answers. */
export async function startBlackHole(port = 0, name) {
  const socks = []
  const srv = net.createServer((s) => { socks.push(s); s.on('error', () => {}) })
  servers.push(srv); srv.closeAllConnections = () => socks.forEach((s) => s.destroy())
  if (name) stubs[name] = srv
  return new Promise((res) => srv.listen(port, '0.0.0.0', () => res(srv.address().port)))
}

/**
 * Reverse proxy mimicking the chart ingress. /study/auth/* -> auth app, other /study/* -> portal, rest 404.
 * strip=false keeps the prefix (auth sees /study/auth/x); strip=true removes /study/auth (auth sees /x).
 * Path and query are passed on byte for byte (raw request line).
 */
export async function startProxy({ strip, authPort, portalPort, port = 0 }) {
  const srv = http.createServer((req, res) => {
    const u = req.url
    const isAuth = u === '/study/auth' || u.startsWith('/study/auth/') || u.startsWith('/study/auth?')
    const isAssets = u === '/_rse_auth' || u.startsWith('/_rse_auth/') // the chart routes the auth app's asset prefix too
    const isPortal = u === '/study' || u.startsWith('/study/') || u.startsWith('/study?')
    if (!isAuth && !isAssets && !isPortal) return res.writeHead(404).end('no route')
    const target = isAuth || isAssets ? authPort : portalPort
    const p = isAuth && strip ? (u.slice('/study/auth'.length) || '/') : u
    const up = http.request({ host: '127.0.0.1', port: target, path: p, method: req.method, headers: { ...req.headers, host: req.headers.host, 'x-forwarded-prefix': isAuth && strip ? '/study/auth' : '' } }, (r) => {
      res.writeHead(r.statusCode, r.headers); r.pipe(res)
    })
    up.on('error', () => res.writeHead(502).end('bad gateway'))
    req.pipe(up)
  })
  const p = await listen(srv, port)
  return { port: p, strip }
}

/** An upstream that is up but broken: every request gets `status`. */
export async function startFaultServer(status = 500) {
  const srv = http.createServer((req, res) => { req.resume(); res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'injected fault' } })) })
  return listen(srv)
}
/** Runs the async thunks with at most `n` in flight (the real Kratos/Hydra are fine; the apps under test are not a load test). */
export async function pool(thunks, n = 6) {
  const out = new Array(thunks.length); let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < thunks.length) { const k = i++; out[k] = await thunks[k]() } }))
  return out
}
