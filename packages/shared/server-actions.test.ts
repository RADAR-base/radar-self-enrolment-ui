// R63: every export of a "use server" module becomes a Server Action that anyone can POST to with the
// action id (the ids ship inside the built image). Only modules that a form really needs may carry it.
import { expect, test } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(__dirname, '..', '..')
const ALLOWED = ['apps/portal/app/_ui/cookies/actions.ts']

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === 'node_modules' || e.name === '.next' || e.name === 'public') return []
    const p = path.join(dir, e.name)
    return e.isDirectory() ? sources(p) : /\.(ts|tsx|js|mjs)$/.test(e.name) ? [p] : []
  })
}

test('"use server" appears only in the allowed action modules', () => {
  const found = ['apps', 'packages'].flatMap((d) => sources(path.join(root, d)))
    .filter((f) => /(^|\n)\s*['"]use server['"];?\s*(\n|$)/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(root, f))
  expect(found.sort()).toEqual(ALLOWED)
})
