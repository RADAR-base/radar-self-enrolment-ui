// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hasSubject, waitForSubject, type SubjectIdentity } from './subjectSetup.ts'

const identity: SubjectIdentity = { id: 'k-1' }
const withLogin = { ...identity, metadata_public: { mp_login: 'u-1' } }

/** Kratos returns `reads` in turn (the last one repeats). */
function fakes(reads: (SubjectIdentity | null)[]) {
  const calls = { reads: 0, sleeps: 0 }
  return {
    calls,
    deps: {
      getIdentity: async () => reads[Math.min(calls.reads++, reads.length - 1)],
      sleep: async () => { calls.sleeps++ },
      attempts: 3,
    },
  }
}

test('ready as soon as Management Portal has written the login', async () => {
  const { deps, calls } = fakes([identity, withLogin])
  assert.equal(await waitForSubject('k-1', deps), true)
  assert.equal(calls.reads, 2)
})

test('not ready when the login never appears, after a bounded wait', async () => {
  const { deps, calls } = fakes([identity])
  assert.equal(await waitForSubject('k-1', deps), false)
  assert.equal(calls.reads, 3)
  assert.equal(calls.sleeps, 2)
})

test('a failed read counts as not ready yet', async () => {
  const { deps } = fakes([null, withLogin])
  assert.equal(await waitForSubject('k-1', deps), true)
})

test('an empty login is no login', () => {
  assert.equal(hasSubject({ id: 'x', metadata_public: { mp_login: '' } }), false)
  assert.equal(hasSubject(undefined), false)
})
