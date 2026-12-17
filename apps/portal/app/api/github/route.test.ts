import { afterEach, expect, test, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from './route'

afterEach(() => vi.unstubAllGlobals())
const get = (url: string) => GET(new NextRequest('http://portal/api/github?url=' + encodeURIComponent(url)))

test.each([
  'https://raw.githubusercontent.com/octocat/Hello-World/master/README',
  'https://raw.githubusercontent.com/RADAR-base/other-repo/main/x.pdf',
  'https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions-evil/main/x.pdf',
  'https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions/../../octocat/Hello-World/master/x',
  'https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions%2F..%2F..%2Foctocat/x',
])('only the configured content repository is proxied (R66): %s', async (url) => {
  const fetch = vi.fn(async () => new Response('pdf'))
  vi.stubGlobal('fetch', fetch)
  expect((await get(url)).status).toBe(403)
  expect(fetch).not.toHaveBeenCalled()
})

test('a file in the configured repository is proxied', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('pdf', { headers: { 'content-type': 'application/pdf' } })))
  expect((await get('https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions/main/paprka/pis.pdf')).status).toBe(200)
})

const OK_URL = 'https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions/main/paprka/pis.pdf'

test('the upstream call has a deadline', async () => {
  const fetch = vi.fn(async () => new Response('pdf'))
  vi.stubGlobal('fetch', fetch)
  await get(OK_URL)
  expect((fetch.mock.calls[0] as any)[1].signal).toBeInstanceOf(AbortSignal)
})

test('a timeout answers 502 instead of hanging', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('t', 'TimeoutError') }))
  expect((await get(OK_URL)).status).toBe(502)
})
