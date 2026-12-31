// Run with `npm test` (Node's built-in test runner; Node >= 22.18 runs .ts directly).
import { test } from "node:test"
import assert from "node:assert/strict"
import { definitionsResourceUrl } from "./allowed-resource.ts"

const ok = (url: string) => definitionsResourceUrl(url, "RADAR-base", "radar-self-enrolment-definitions") !== null
const base = "https://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions"

test("allows files in the definitions repository, on any branch", () => {
  assert.ok(ok(`${base}/refs/heads/main/projects/paprka/resources/knee.png`))
  assert.ok(ok(`${base}/refs/heads/dev/projects/TwinsUK/logo.svg`))
  assert.ok(ok(`${base}/main/projects/paprka/resources/paprka_pis.pdf`))
  assert.ok(ok("https://raw.githubusercontent.com/radar-base/RADAR-Self-Enrolment-Definitions/main/a.json"))
})

test("refuses other repositories, hosts and tricks", () => {
  assert.ok(!ok("https://raw.githubusercontent.com/someone/else/main/evil.html"))
  assert.ok(!ok("https://raw.githubusercontent.com/RADAR-base/other-repo/main/a.png"))
  assert.ok(!ok(`${base}/../../someone/else/main/evil.html`))
  assert.ok(!ok(`${base}/main/%2e%2e/%2e%2e/%2e%2e/someone/else/main/x`))
  assert.ok(!ok(`http://raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions/main/a.png`))
  assert.ok(!ok("https://example.com/RADAR-base/radar-self-enrolment-definitions/main/a.png"))
  assert.ok(!ok("https://user:pw@raw.githubusercontent.com/RADAR-base/radar-self-enrolment-definitions/main/a.png"))
  assert.ok(!ok(`${base}/main`))
  assert.ok(!ok(`${base}/main/`))
  assert.ok(!ok("not a url"))
})
