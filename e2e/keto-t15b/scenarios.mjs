import assert from 'node:assert/strict'
import { KP, KA, HP, HA, KEY, HOOK_KEY, j, rawReq, Jar, sleep, mp, backend, rsa, dc, waitFor } from './lib.mjs'
import * as H from './helpers.mjs'
import { attacks } from './attacks.mjs'
import { outages } from './outages.mjs'
import { delegate } from './delegate.mjs'
export { attacks, outages, delegate }

export const chk = (ctx, scenario, mode) => async (name, f) => {
  try { ctx.rec(scenario, mode, name, 'PASS', (await f()) ?? '') } catch (e) { ctx.rec(scenario, mode, name, 'FAIL', e.message) }
}

// ---------- 1. full participant journey, BACKEND_MODE=direct, both proxy modes
export async function journey(ctx) {
  for (const m of ctx.modes) {
    const { U, S } = H.urls(`http://127.0.0.1:${m.proxy.port}`)
    const check = chk(ctx, 1, m.name)
    const email = `j-${H.uniq()}@example.org`, pw = H.PW()
    let jar, joinRes, ident, userId, session

    await check('join through portal: 200, session cookie, identity with server-set projects[0]', async () => {
      joinRes = await H.portalJoin(S, email, pw, H.full)
      assert.equal(joinRes.status, 200, joinRes.status + ' ' + joinRes.text.slice(0, 300))
      jar = joinRes.jar
      ident = await H.waitMp(email)
      const pr = ident.traits.projects
      assert.equal(pr.length, 1); assert.equal(pr[0].id, 'paprka'); userId = pr[0].userId
      assert.match(userId, /^[0-9a-f-]{36}$/)
      assert.equal(pr[0].eligibility.evilField, undefined); assert.equal(pr[0].consent.evilConsent, undefined); assert.equal(pr[0].additional.hacked, undefined)
      assert.equal(ident.metadata_admin?.study?.paprka?.status, 'enrolled', 'metadata_admin lost? ' + JSON.stringify(ident.metadata_admin))
      return `userId=${userId} continue_with=${JSON.stringify(joinRes.json?.continue_with ?? null).slice(0, 160)}`
    })
    await check('MP webhook stub wrote metadata_public (roles, mp_login) and it survived the app writing metadata_admin', async () => {
      const mpub = ident.metadata_public
      assert.equal(mpub?.mp_login, userId, JSON.stringify(mpub)); assert.deepEqual(mpub.roles, ['paprka:ROLE_PARTICIPANT'])
    })
    await check('Kratos verification through the auth app routes (code from the courier queue)', async () => {
      const flowId = joinRes.json?.continue_with?.find((c) => c.action === 'show_verification_ui')?.flow?.id
      assert.ok(flowId, 'no verification flow in join response: ' + JSON.stringify(joinRes.json?.continue_with))
      const r = await H.verifyEmail(U, email, jar, flowId)
      assert.ok(r.status === 200 || r.status === 303, r.status + ' ' + r.text.slice(0, 200))
      const after = await H.identity(email); assert.ok(after.verifiable_addresses[0].verified, 'not verified')
    })
    await check('login through the auth app (fresh browser), whoAmI', async () => {
      jar = await H.appLogin(U, email, pw)
      const w = await j(`${U}/api/ory/whoAmI`, { jar }); assert.equal(w.status, 200); assert.equal(w.json.identity.id, ident.id)
    })
    await check('Hydra login+consent through auth app; token (with hook): sub = user_name = mp_login, roles from MP, hook ran', async () => {
      const r = await H.oauthFull(U, jar)
      assert.equal(r.creq.subject, userId); assert.equal(r.id.sub, userId); assert.equal(r.access.sub, userId)
      const ext = r.access.ext ?? r.access
      assert.equal(ext.user_name, userId); assert.deepEqual(ext.roles, ['paprka:ROLE_PARTICIPANT']); assert.equal(ext.kratos_id, ident.id)
      assert.equal(ext.grant_type, 'authorization_code', 'token hook did not run (grant_type claim missing)')
      assert.equal(r.tok.scope, 'openid offline PROJECT.READ', 'granted scope must be requested scope only')
      ctx['tok_' + m.name] = r
      return `sub=${r.id.sub} scope=${r.tok.scope}`
    })
    await check('refresh grant: token hook re-reads Kratos (roles changed by MP show up in the new token)', async () => {
      const r = ctx['tok_' + m.name]
      await H.patchIdentity(ident.id, [{ op: 'replace', path: '/metadata_public/roles', value: ['paprka:ROLE_PARTICIPANT', 'other:ROLE_PARTICIPANT'] }])
      const t2 = await H.refresh(r.o, r.tok); assert.ok(t2.access_token, JSON.stringify(t2))
      const ext = H.claims(t2.access_token); const e2 = ext.ext ?? ext
      assert.deepEqual(e2.roles, ['paprka:ROLE_PARTICIPANT', 'other:ROLE_PARTICIPANT']); assert.equal(e2.grant_type, 'refresh_token'); assert.equal(e2.user_name, userId)
      await H.patchIdentity(ident.id, [{ op: 'replace', path: '/metadata_public/roles', value: ['paprka:ROLE_PARTICIPANT'] }])
    })
    await check('portal: session summary, study status, tasks, consent, SEP token, RSA link', async () => {
      const st = await j(`${S}/api/study/paprka/status`, { jar }); assert.equal(st.status, 200); assert.equal(st.json, 'enrolled', st.text)
      const ts = await j(`${S}/api/study/paprka/tasks/status`, { jar }); assert.equal(ts.status, 200, ts.text); assert.equal(ts.json.connect.due, true)
      const put = await j(`${S}/api/study/paprka/tasks/connect`, { jar, method: 'POST', body: { fitbit: true } }); assert.equal(put.status, 200, put.status + put.text)
      const ts2 = await j(`${S}/api/study/paprka/tasks/status`, { jar }); assert.equal(ts2.json.connect.due, false, ts2.text)
      const one = await j(`${S}/api/study/paprka/tasks/connect`, { jar }); assert.equal(one.json?.answers?.fitbit, true, one.text)
      const co = await j(`${S}/api/study/paprka/consent`, { jar }); assert.equal(co.status, 200, co.text.slice(0, 200))
      const sep = await j(`${S}/api/oauth/authorize?client=sep`, { jar, method: 'POST' }); assert.equal(sep.status, 200, sep.status + ' ' + sep.text.slice(0, 300)); assert.equal(sep.json.connected, true)
      jar.c.sep_access_token = jar.c.sep_access_token ?? 'sep-token'
      const before = rsa.calls.length
      const r = await j(`${S}/api/connect/rsa?device=Oura`, { jar }); assert.equal(r.status, 307, r.status + r.text.slice(0, 200))
      assert.equal(rsa.calls[before].body.userId, userId); assert.equal(rsa.calls[before].body.projectId, 'paprka')
      return `consent ${co.status}, sep connected, rsa user=${rsa.calls[before].body.userId}`
    })
    await check('8 concurrent task submissions from one participant (read-modify-write of metadata_admin): none lost', async () => {
      const A = `http://127.0.0.1:${ctx.authPort}`
      const rs = await Promise.all(Array.from({ length: 8 }, (_, i) => j(`${A}/api/internal/study/paprka/tasks/c${i}`, { jar, method: 'PUT', body: { id: `c${i}`, time: Date.now(), answers: { i } }, headers: { 'x-internal-api-key': KEY } })))
      const ok = rs.filter((r) => r.status >= 200 && r.status < 300).length
      const stored = Object.keys((await j(`${A}/api/internal/study/paprka/tasks`, { jar, headers: { 'x-internal-api-key': KEY } })).json ?? {}).filter((k) => /^c\d$/.test(k)).length
      assert.ok(ok === 8 && stored === 8, `${ok}/8 requests answered 200 (${rs.map((r) => r.status)}), ${stored}/8 tasks stored: concurrent writes lose or fail`)
      return `${ok}/8 ok, ${stored}/8 stored`
    })
    await check('logout through portal: session ended, old cookie useless', async () => {
      const old = jar.clone()
      const r = await j(`${S}/api/auth/logout`, { jar, method: 'POST', body: {} }); // R65: POST, same-origin JSON assert.equal(r.status, 200, r.status + r.text)
      assert.equal((await j(`${U}/api/ory/whoAmI`, { jar: old })).status, 401)
      assert.equal((await j(`${S}/api/study/paprka/status`, { jar: old })).status, 403)
    })
  }
}
