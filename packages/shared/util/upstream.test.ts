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
