// Task 15b real-service tester: the whole Task 15 open-redirect corpus against the helper that the
// client-side redirects (logout return_to, post-login redirect_to) use. Whatever comes out must stay on our origin.
import { expect, test } from 'vitest'
import { safeRedirectPath } from './links'

const CORPUS = ['//evil.example', '/\\evil.example', '/.//evil.example', '%2F%2Fevil.example', '/%2F/evil.example', '/\t/evil.example', '/\n/evil.example',
  '/\r/evil.example', '\t//evil.example', ' //evil.example', '/ /evil.example', '/∕evil.example', '/／evil.example', '\\\\evil.example', '/%5Cevil.example',
  '/%09/evil.example', '/%0a/evil.example', '/%0d%0aX-Injected:1', '/..//evil.example', 'https://evil.example', 'http:evil.example', 'javascript:alert(1)',
  '///evil.example', '/\u0000/evil.example', '/‮//evil.example', '/%E2%88%95evil.example', '/study/%2e%2e//evil.example', '/study/..%2f/evil.example']

test.each(CORPUS)('%j never leaves our origin', (payload) => {
  const out = safeRedirectPath(payload, '/study/')
  expect(out.startsWith('/')).toBe(true)
  expect(out).not.toMatch(/^\/[/\\]/)
  expect(out).not.toMatch(/[\u0000- \\\u007f-￿]/) // raw whitespace, control, backslash or non-ASCII would be re-interpreted by a browser
  // The browser resolves it against the page; the host must not change.
  expect(new URL(out, 'https://site.test').origin).toBe('https://site.test')
})
