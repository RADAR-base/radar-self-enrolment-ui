import { defineConfig } from 'vitest/config'
import path from 'node:path'

const r = (p: string) => path.resolve(__dirname, p)

// One project per workspace, with that workspace's tsconfig path aliases.
const app = (name: string, extra: { find: string, replacement: string }[] = []) => ({
  resolve: { alias: [...extra, { find: '@radar/shared', replacement: r('packages/shared') }, { find: '@', replacement: r(`apps/${name}`) }] },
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
