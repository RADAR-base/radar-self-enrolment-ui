// Scenario 4: BACKEND_MODE=delegate against a platform-backend that, like upstream today (R55), only implements
// GET /projects/{name}/status. Everything else the portal asks of it gets a 404 from the stub.
import fs from 'node:fs'
import path from 'node:path'
import { j, backend, LOGS, HOOK_KEY } from './lib.mjs'
import * as H from './helpers.mjs'

export async function delegate(ctx) {
  const keep = `http://127.0.0.1:${ctx.modes[0].proxy.port}`
  const email = `dg-${H.uniq()}@example.org`, pw = H.PW()
  const jr = await H.portalJoin(H.urls(keep).S, email, pw, H.full); if (jr.status !== 200) throw new Error('setup join ' + jr.status)
  const id = await H.waitMp(email)

  for (const m of ctx.modes) {
    const { S, U } = H.urls(`http://127.0.0.1:${m.delegate.port}`)
    const sj = await H.appLogin(U, email, pw)
    const logBefore = fs.readFileSync(path.join(LOGS, 'portal-delegate.log'), 'utf8').length
    backend.calls.length = 0
    const hook = { session: { extra: { kratos_id: id.id } }, request: { client_id: 'SEP', granted_scopes: ['PROJECT.READ'], grant_types: ['refresh_token'] } }
    const join = (study) => () => j(`${S}/api/study/${study}/join`, { method: 'POST', body: { email: `dg-${H.uniq()}@example.org`, password: H.PW(), traits: H.full } })
    const list = [
      ['GET  /api/study/paprka/status (needs backend /session)', () => j(`${S}/api/study/paprka/status`, { jar: sj })],
      ['POST /api/study/paprka/join, open study (status ok, then backend join)', join('paprka')],
      ['POST /api/study/default/join, closed study (status from backend)', join('default')],
      ['POST /api/study/nosuch/join, unknown study (status from backend)', join('nosuch')],
      ['GET  /api/study/paprka/tasks/status', () => j(`${S}/api/study/paprka/tasks/status`, { jar: sj })],
      ['GET  /api/study/paprka/tasks/connect', () => j(`${S}/api/study/paprka/tasks/connect`, { jar: sj })],
      ['POST /api/study/paprka/tasks/connect', () => j(`${S}/api/study/paprka/tasks/connect`, { jar: sj, method: 'POST', body: { a: 1 } })],
      ['GET  /api/study/paprka/consent', () => j(`${S}/api/study/paprka/consent`, { jar: sj })],
      ['POST /api/oauth/authorize?client=sep', () => j(`${S}/api/oauth/authorize?client=sep`, { jar: sj, method: 'POST' })],
      ['POST /api/oauth/authorize?client=armt', () => j(`${S}/api/oauth/authorize?client=armt`, { jar: sj, method: 'POST' })],
      ['POST /api/auth/logout', () => j(`${S}/api/auth/logout`, { jar: sj.clone(), method: 'POST', body: {} })],
      ['GET  /api/connect/rsa?device=Oura', () => { const c = sj.clone(); c.c.sep_access_token = 'x'; return j(`${S}/api/connect/rsa?device=Oura`, { jar: c }) }],
      ['POST /api/token-hook (forwarded to the auth app)', () => j(`${S}/api/token-hook`, { method: 'POST', body: hook, headers: { authorization: 'Bearer ' + HOOK_KEY } })],
      ['GET  /paprka/portal (page)', () => j(`${S}/paprka/portal`, { jar: sj, headers: { accept: 'text/html' } })],
      ['GET  /paprka/enrol (page)', () => j(`${S}/paprka/enrol`, { jar: sj, headers: { accept: 'text/html' } })],
      ['GET  /api/health', () => j(`${S}/api/health`)],
    ]
    for (const [name, fn] of list) {
      const r = await fn()
      const body = (r.text ?? '').replace(/\s+/g, ' ').slice(0, 110)
      const crash = r.status === 0 || (r.status >= 500 && r.status !== 503) || /at .*\(.*:\d+:\d+\)|TypeError|ReferenceError|Unexpected token/.test(r.text ?? '')
      const works = r.status >= 200 && r.status < 300
      ctx.rec(4, m.name, name, crash ? 'FAIL' : 'PASS', `${r.status} ${works ? 'WORKS' : crash ? 'CRASH' : 'clean error'} in ${r.ms} ms: ${body}`)
    }
    const pg = await j(`${S}/paprka/portal`, { jar: sj, headers: { accept: 'text/html' } })
    ctx.rec(4, m.name, 'logged-in participant opening /paprka/portal (session lookup fails): where does it go', 'NOTE', `${pg.status} -> ${pg.headers.get('location')} (the auth login page redirects a logged-in user straight back: possible loop in a browser)`)
    const lo = await j(`${S}/api/auth/logout`, { jar: sj.clone(), method: 'POST', body: {} })
    const replay = await j(`${U}/api/ory/whoAmI`, { jar: sj })
    ctx.rec(4, m.name, 'delegate logout: Kratos session revoked server-side', replay.status === 401 ? 'PASS' : 'FAIL', `logout answered ${lo.status}; replaying the old session cookie against whoAmI -> ${replay.status} (backend /auth/logout does not exist, so only the browser cookie is dropped)`)
    const log = fs.readFileSync(path.join(LOGS, 'portal-delegate.log'), 'utf8').slice(logBefore)
    const errs = log.split('\n').filter((l) => /error|exception|unhandled|TypeError|ECONNREFUSED|digest/i.test(l))
    ctx.rec(4, m.name, 'portal-delegate server log during these requests', errs.length ? 'NOTE' : 'PASS', `${errs.length} error lines; first: ${(errs[0] ?? '').slice(0, 200)}; backend saw: ${[...new Set(backend.calls)].join(', ')}`)
  }
}
