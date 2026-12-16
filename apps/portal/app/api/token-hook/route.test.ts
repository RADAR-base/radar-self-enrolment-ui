import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { POST } from './route'

const fetch = vi.fn()
beforeEach(() => {
  vi.stubEnv('AUTH_INTERNAL_URL', 'http://auth:3001')
  fetch.mockReset().mockImplementation(async () => Response.json({ session: {} }))
  vi.stubGlobal('fetch', fetch)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

const hook = (url = 'http://portal/api/token-hook', headers: Record<string, string> = { authorization: 'Bearer k' }) =>
  POST(new NextRequest(url, { method: 'POST', headers, body: '{"request":{}}' }))

test('forwards to the configured auth app only, keeping the Authorization header', async () => {
  await hook('http://portal/api/token-hook?target=http://evil.example', { authorization: 'Bearer k', host: 'evil.example', 'x-forwarded-host': 'evil.example' })
  expect(fetch).toHaveBeenCalledOnce()
  expect(String(fetch.mock.calls[0][0])).toBe('http://auth:3001/api/token-hook')
  expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer k')
  expect(fetch.mock.calls[0][1].body).toBe('{"request":{}}')
  expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal)
})

test('auth app unreachable or slow -> 503', async () => {
  fetch.mockRejectedValue(new DOMException('t', 'TimeoutError'))
  expect((await hook()).status).toBe(503)
})

test('not configured -> 503', async () => {
  vi.stubEnv('AUTH_INTERNAL_URL', '')
  expect((await hook()).status).toBe(503)
  expect(fetch).not.toHaveBeenCalled()
})
