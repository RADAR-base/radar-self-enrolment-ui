import { defineConfig } from 'vitest/config'
import path from 'node:path'

const r = (p: string) => path.resolve(__dirname, p)

// One project per workspace, with that workspace's tsconfig path aliases.
// Next.js aliases 'server-only' to an empty module on the server; tests run on the server side too.
const serverOnly = { find: /^server-only$/, replacement: r('node_modules/next/dist/compiled/server-only/empty.js') }
const app = (name: string, extra: { find: string | RegExp, replacement: string }[] = []) => ({
  resolve: { alias: [...extra, serverOnly, { find: '@radar/shared', replacement: r('packages/shared') }, { find: '@', replacement: r(`apps/${name}`) }] },
  test: { name, environment: 'node', include: [`apps/${name}/**/*.test.ts`] },
})

export default defineConfig({
  test: {
    projects: [
      app('auth'),
      app('portal', [{ find: '@/_ui', replacement: r('apps/portal/app/_ui') }]),
      { test: { name: 'shared', environment: 'node', include: ['packages/shared/**/*.test.ts'] } },
    ],
  },
})
