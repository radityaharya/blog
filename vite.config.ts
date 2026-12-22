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
    load: (id) => (id === ID ? 'export const env = new Proxy({}, { get() { throw new Error("cloudflare:workers is server-only") } }); export const waitUntil = () => {}' : undefined),
  }
}

/**
 * Server fn modules also export plain server helpers. Those are unused in the client build, but the libraries behind them
 * only drop out if the bundler knows importing them does nothing.
 */
function serverModulesArePure(): Plugin {
  return {
    name: 'server-modules-are-pure-in-client',
    applyToEnvironment: (env) => env.name === 'client',
    transform: {
      filter: { id: /\/src\/server\/|node_modules\/(zod|marked|pele)\// },
      handler: () => ({ moduleSideEffects: false }),
    },
  }
}

export default defineConfig({
  resolve: { tsconfigPaths: true, dedupe: ['react', 'react-dom', '@tanstack/react-query', '@tanstack/react-router'] },
  // Pre-bundle up front so parallel edits don't trigger mid-session re-optimization
  // (which can leave the SSR runner holding two React copies).
  optimizeDeps: {
    include: [
      '@base-ui/react/button', '@base-ui/react/dialog', '@base-ui/react/menu', '@base-ui/react/tabs',
      '@base-ui/react/tooltip', '@base-ui/react/switch', '@base-ui/react/select', '@base-ui/react/toast',
      '@base-ui/react/input', '@base-ui/react/field', '@base-ui/react/popover', '@base-ui/react/combobox',
      'lucide-react', 'clsx', 'tailwind-merge', 'class-variance-authority', 'zod',
      '@uiw/react-codemirror', '@codemirror/lang-markdown', '@codemirror/language', '@codemirror/language-data',
      '@codemirror/state', '@codemirror/view', '@lezer/highlight', '@tanstack/react-form', '@tanstack/react-pacer',
      'better-auth/client',
    ],
  },
  environments: {
    ssr: {
      optimizeDeps: {
        include: ['better-auth', 'better-auth/api', 'better-auth/cookies', 'better-auth/tanstack-start', 'better-auth/client'],
      },
    },
  },
  server: {
    host: '100.101.101.101',
    port: 3000,
    strictPort: true,
    allowedHosts: true,
  },
  plugins: [
    stubWorkersForClient(),
    serverModulesArePure(),
    cloudflare({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
})
