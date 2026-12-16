import { expect, test } from 'vitest'
import { rejectUnlessSameOriginJson } from './sameOrigin'

const req = (headers: Record<string, string>) =>
  new Request('http://portal.example/study/api/study/paprka/join', { method: 'POST', headers, body: '{}' })
const json = { 'content-type': 'application/json' }

test.each([
  [{ ...json, 'sec-fetch-site': 'same-origin' }],
  [{ 'content-type': 'application/json; charset=utf-8', 'sec-fetch-site': 'same-origin' }],
  [{ ...json, origin: 'http://portal.example' }],
  [{ ...json, origin: 'https://radar.example', 'x-forwarded-host': 'radar.example' }],
  [{ ...json }], // no browser metadata at all: not a browser, so not a CSRF vector
])('same-origin JSON passes %j', (headers) => {
  expect(rejectUnlessSameOriginJson(req(headers))).toBeNull()
})

test.each([
  [{ ...json, 'sec-fetch-site': 'cross-site' }],
  [{ ...json, 'sec-fetch-site': 'same-site' }],
  [{ ...json, 'sec-fetch-site': 'none' }],
  [{ ...json, origin: 'https://evil.example' }],
  [{ ...json, origin: 'null' }],
])('cross-site requests are 403 %j', (headers) => {
  expect(rejectUnlessSameOriginJson(req(headers))?.status).toBe(403)
})

test.each([
  [{ 'content-type': 'text/plain', 'sec-fetch-site': 'same-origin' }],
  [{ 'content-type': 'application/x-www-form-urlencoded' }],
  [{ 'content-type': 'multipart/form-data; boundary=x' }],
  [{}],
])('non-JSON bodies (what a cross-site form can send) are 415 %j', (headers) => {
  expect(rejectUnlessSameOriginJson(req(headers))?.status).toBe(415)
})
