import { beforeEach, expect, test, vi } from 'vitest'

vi.hoisted(() => { process.env.KRATOS_URL = 'http://kratos' })
vi.mock('./cookies', () => ({ getCookieString: async () => 'ory_session=s', setCookiesFromResponse: async () => {} }))

import { updateRegistrationFlow, whoAmI } from './kratos'

const fetch = vi.fn()
beforeEach(() => { fetch.mockReset(); vi.stubGlobal('fetch', fetch); vi.spyOn(console, 'error').mockImplementation(() => {}) })

test('Kratos calls carry a deadline', async () => {
  fetch.mockResolvedValue(new Response('{}'))
  await whoAmI()
  await updateRegistrationFlow('f', { csrf_token: 't', method: 'password', password: 'p', traits: {} })
  for (const call of fetch.mock.calls) expect(call[1].signal).toBeInstanceOf(AbortSignal)
})

test.each([new DOMException('t', 'TimeoutError'), new TypeError('fetch failed')])('Kratos %s -> 503 response', async (err) => {
  fetch.mockRejectedValue(err)
  expect((await whoAmI()).status).toBe(503)
})
