export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { validateBackendConfig } = await import('./lib/mode')
    validateBackendConfig()
  }
}
