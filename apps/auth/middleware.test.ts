import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { middleware } from './middleware'

beforeEach(() => { vi.stubEnv('BASEPATH', 'study'); vi.stubEnv('ASSET_PREFIX', '/_rse_auth') })
afterEach(() => vi.unstubAllEnvs())

const call = (path: string) => middleware(new NextRequest('http://sep.example' + path))

test.each([
  '/study/auth/api/internal', '/study/auth/api/internal/session', '/auth/api/internal/session',
  '/_rse_auth/api/internal/session', '/study/auth/api%2Finternal/session', '/study/auth/api%2finternal%2Fsession',
  '/study/auth//api/internal/session', '/study/auth/api//internal/session', '/study/auth/./api/internal/session',
  '/study/auth/api/internal./session', '/study/auth/api/internal%2E/session', '/study/auth/API/Internal/session',
  '/study/auth/api/internal/', '/study/auth/api/%69nternal/session', '/study/auth/api\\internal/session',
  '/study/auth/%2e/api/internal/session', '/study/auth/x/../api/internal/session',
])('public %s -> 404', async (path) => {
  expect((await call(path)).status).toBe(404)
})

test('public auth pages are rewritten; the internal API without a public prefix is left to the key check', async () => {
  const page = await call('/study/auth/login')
  expect(page.status).toBe(200)
  expect(page.headers.get('x-middleware-rewrite')).toBe('http://sep.example/login')
  expect((await call('/api/internal/session')).headers.get('x-middleware-next')).toBe('1')
  expect((await call('/study/auth/api/internals-are-not-this')).status).toBe(200)
})

test('middleware runs on prefetch requests too: they get the prefix rewrite, the CSP and the internal-API 404 (security M10)', async () => {
  const { config } = await import('./middleware')
  for (const m of config.matcher as any[]) expect(m.missing).toBeUndefined()
})
