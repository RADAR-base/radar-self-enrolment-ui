import { expect, test } from 'vitest'
import { afterVerification } from './verification'

test('returns to the same-origin page that sent the user to verify', () => {
  expect(afterVerification('/auth/oauth-login?login_challenge=abc')).toBe('/auth/oauth-login?login_challenge=abc')
})

test('goes home when there is no return_to', () => {
  expect(afterVerification(undefined)).toBe('/')
})

test('refuses a return_to that leaves the site', () => {
  expect(afterVerification('//evil.example/x')).toBe('/')
  expect(afterVerification('https://evil.example/x')).toBe('/')
})
