import { defineConfig, type Plugin } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { cloudflare } from '@cloudflare/vite-plugin'

/**
 * Server fn modules import `cloudflare:workers` at top level. The Start compiler
 * strips handler bodies from the client build, but the import itself can still be
 * resolved during dev analysis. Give the client environment an empty stub.
 */
function stubWorkersForClient(): Plugin {
  const ID = '\0cf-workers-client-stub'
  return {
    name: 'stub-cloudflare-workers-client',
    enforce: 'pre',
    applyToEnvironment: (env) => env.name === 'client',
    resolveId: (id) => (id === 'cloudflare:workers' ? ID : undefined),
    load: (id) => (id === ID ? 'export const env = new Proxy({}, { get() { throw new Error("cloudflare:workers is server-only") } })' : undefined),
  }
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    host: '100.101.101.101',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
  },
  plugins: [
    stubWorkersForClient(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
