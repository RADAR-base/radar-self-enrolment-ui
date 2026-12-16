import { expect, test } from 'vitest'
import { safeRedirectPath } from './links'

test('same-origin relative paths are kept', () => {
  expect(safeRedirectPath('/study/portal', '/')).toBe('/study/portal')
  expect(safeRedirectPath('/a/b?x=1#h', '/')).toBe('/a/b?x=1#h')
})

test.each([
  'https://evil.example', '//evil.example', '/\\evil.example', 'javascript:alert(1)',
  '/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/%09/evil.example', '/%0a/evil.example',
  '/.//evil.example', '/a/..//evil.example', '/%2e//evil.example', '/..//evil.example', '/%2F%2Fevil.example',
  '/ok\x00', '/a b', 'evil', '', undefined, null,
])('%j falls back', (bad) => {
  expect(safeRedirectPath(bad, '/fallback')).toBe('/fallback')
})
