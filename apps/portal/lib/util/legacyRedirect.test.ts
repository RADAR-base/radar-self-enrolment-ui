import { expect, test, vi } from 'vitest'

const { redirect } = vi.hoisted(() => ({ redirect: vi.fn(() => { throw new Error('redirected') }) }))
vi.mock('next/navigation', () => ({ redirect }))

import { redirectToAuth } from './legacyRedirect'

test('Kratos UI URLs go to the auth app on our own origin, whatever the query holds', async () => {
  vi.stubEnv('BASEPATH', 'study')
  await expect(redirectToAuth('/recovery', Promise.resolve({ flow: 'f1', return_to: '//evil.example' }))).rejects.toThrow('redirected')
  expect(redirect).toHaveBeenCalledWith('/study/auth/recovery?flow=f1&return_to=%2F%2Fevil.example')
})
