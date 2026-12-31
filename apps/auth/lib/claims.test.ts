// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildClaims, clientCredentialsClaims } from './claims.ts'

const fixturesDir = join(import.meta.dirname, '..', '..', '..', 'claims-fixtures')
const fixtures = readdirSync(fixturesDir).filter((f) => f.endsWith('.json'))

test('claims fixtures exist', () => {
  assert.ok(fixtures.length > 0, `no fixtures found in ${fixturesDir}`)
})

for (const file of fixtures) {
  const fixture = JSON.parse(readFileSync(join(fixturesDir, file), 'utf8'))

  test(`${file}: ${fixture.description}`, () => {
    const run = () => fixture.kind === 'client_credentials'
      ? clientCredentialsClaims(fixture.input.request)
      : buildClaims(fixture.input.identity, fixture.input.grant)

    if (fixture.expectedError) {
      assert.throws(run, (err: Error) => err.constructor.name === fixture.expectedError)
      return
    }
    // Round-trip through JSON so the comparison matches what Hydra receives
    // (undefined fields are dropped, as they are on the wire).
    assert.deepEqual(JSON.parse(JSON.stringify(run())), fixture.expected)
  })
}
