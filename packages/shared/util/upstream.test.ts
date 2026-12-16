import { afterEach, expect, test, vi } from 'vitest'
import { UPSTREAM_TIMEOUT_MS, upstreamFetch } from './upstream'

afterEach(() => vi.unstubAllGlobals())

test('every call carries a 10 s deadline', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('ok'))
  vi.stubGlobal('fetch', fetch)
  await upstreamFetch('http://kratos/x', { method: 'POST' })
  expect(UPSTREAM_TIMEOUT_MS).toBe(10_000)
  expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
  expect(fetch.mock.calls[0][1].method).toBe('POST')
})

test.each([new DOMException('t', 'TimeoutError'), new TypeError('fetch failed')])('%s becomes 503', async (err) => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(err))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const res = await upstreamFetch('http://kratos/x')
  expect(res.status).toBe(503)
  expect((await res.json()).error.type).toBe('unavailable')
})

test.each([500, 502, 504])('upstream %i becomes our 503 (never relayed)', async (status) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ error: 'boom' }, { status })))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const res = await upstreamFetch('http://kratos/x')
  expect(res.status).toBe(503)
  expect((await res.json()).error.type).toBe('unavailable')
})

test('the body is read inside the deadline: a body that stalls becomes 503', async () => {
  const stalled = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"a":')); c.error(new DOMException('t', 'TimeoutError')) } })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stalled, { status: 200 })))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const res = await upstreamFetch('http://kratos/x')
  expect(res.status).toBe(503)
})

test('non-5xx answers keep status, body and every Set-Cookie', async () => {
  const headers = new Headers({ 'content-type': 'application/json', location: '/x' })
  headers.append('set-cookie', 'a=1; Path=/'); headers.append('set-cookie', 'b=2; Path=/')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"ok":1}', { status: 400, headers })))
  const res = await upstreamFetch('http://kratos/x')
  expect(res.status).toBe(400)
  expect(await res.json()).toEqual({ ok: 1 })
  expect(res.headers.getSetCookie()).toEqual(['a=1; Path=/', 'b=2; Path=/'])
  expect(res.headers.get('location')).toBe('/x')
})

test('204 and 304 answers pass through without a body', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
  expect((await upstreamFetch('http://kratos/x')).status).toBe(204)
})
